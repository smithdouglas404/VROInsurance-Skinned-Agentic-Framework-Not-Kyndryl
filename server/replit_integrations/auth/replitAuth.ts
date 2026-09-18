import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";
import connectPg from "connect-pg-simple";
import type { Express, Request, RequestHandler } from "express";
import session from "express-session";
import passport from "passport";
import { authStorage } from "./storage";

const SESSION_COOKIE_NAME = "replit.sid";
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const OIDC_CONFIG_TTL = 60 * 60 * 1000;

type AuthenticatedUser = {
  claims?: Record<string, unknown>;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
};

type ValidatedAuthentication = {
  user: AuthenticatedUser;
  subject: string;
  expiresAt: number;
};

let cachedOidcConfig:
  | {
      config: client.Configuration;
      expiresAt: number;
    }
  | undefined;
let oidcConfigPromise: Promise<client.Configuration> | undefined;

function requiredEnvironmentVariable(name: "DATABASE_URL" | "SESSION_SECRET" | "REPL_ID") {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required for Replit authentication`);
  }
  return value;
}

async function getOidcConfig(): Promise<client.Configuration> {
  if (cachedOidcConfig && cachedOidcConfig.expiresAt > Date.now()) {
    return cachedOidcConfig.config;
  }

  if (!oidcConfigPromise) {
    oidcConfigPromise = client
      .discovery(
        new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
        requiredEnvironmentVariable("REPL_ID"),
      )
      .then((config) => {
        cachedOidcConfig = {
          config,
          expiresAt: Date.now() + OIDC_CONFIG_TTL,
        };
        return config;
      })
      .finally(() => {
        // A transient discovery failure must not be cached for an hour.
        oidcConfigPromise = undefined;
      });
  }

  return oidcConfigPromise;
}

export function getSession() {
  const PgSessionStore = connectPg(session);
  const sessionStore = new PgSessionStore({
    conString: requiredEnvironmentVariable("DATABASE_URL"),
    createTableIfMissing: false,
    ttl: SESSION_TTL / 1000,
    tableName: "sessions",
  });

  return session({
    name: SESSION_COOKIE_NAME,
    secret: requiredEnvironmentVariable("SESSION_SECRET"),
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: SESSION_TTL,
    },
  });
}

function tokenClaims(
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
): Record<string, unknown> | undefined {
  return tokens.claims() as Record<string, unknown> | undefined;
}

function validateClaims(claims: Record<string, unknown> | undefined): asserts claims is Record<string, unknown> & {
  sub: string;
  exp: number;
} {
  if (
    !claims ||
    typeof claims.sub !== "string" ||
    !isAllowedSubject(claims.sub) ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp)
  ) {
    throw new Error("OIDC response did not contain valid subject and expiry claims");
  }
}

function isAllowedSubject(subject: string): boolean {
  const normalized = subject.trim().toLowerCase();
  return normalized.length > 0 && normalized !== "anonymous" && !normalized.startsWith("anon_");
}

function updateUserSession(
  user: AuthenticatedUser,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
  expectedSubject?: string,
) {
  const claims = tokenClaims(tokens);
  validateClaims(claims);
  if (expectedSubject && claims.sub !== expectedSubject) {
    throw new Error("OIDC refresh response changed the authenticated subject");
  }

  user.claims = claims;
  user.access_token = tokens.access_token;
  // Some providers rotate refresh tokens and some omit it on refresh.
  user.refresh_token = tokens.refresh_token ?? user.refresh_token;
  user.expires_at = claims.exp;
}

async function upsertUser(claims: Record<string, unknown> & { sub: string }) {
  await authStorage.upsertUser({
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    firstName: typeof claims.first_name === "string" ? claims.first_name : null,
    lastName: typeof claims.last_name === "string" ? claims.last_name : null,
    profileImageUrl:
      typeof claims.profile_image_url === "string" ? claims.profile_image_url : null,
  });
}

function requestHostname(req: Request): string {
  const hostname = req.hostname.toLowerCase();
  if (
    hostname.length > 253 ||
    !/^(?:localhost|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/.test(
      hostname,
    )
  ) {
    throw new Error("Invalid request hostname");
  }
  return hostname;
}

function destroyAuthenticationSession(req: Request, res: Parameters<RequestHandler>[1]): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof req.logout !== "function" || !req.session?.destroy) {
      res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
      });
      resolve();
      return;
    }

    req.logout((logoutError) => {
      if (logoutError) {
        reject(logoutError);
        return;
      }
      req.session.destroy((destroyError) => {
        res.clearCookie(SESSION_COOKIE_NAME, {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
        });
        if (destroyError) {
          reject(destroyError);
          return;
        }
        resolve();
      });
    });
  });
}

function validatedAuthentication(req: Request): ValidatedAuthentication | null {
  if (typeof req.isAuthenticated !== "function" || !req.isAuthenticated()) {
    return null;
  }

  const user = req.user as AuthenticatedUser | undefined;
  const claims = user?.claims;
  if (
    !user ||
    typeof claims?.sub !== "string" ||
    !isAllowedSubject(claims.sub) ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp) ||
    typeof user.expires_at !== "number" ||
    user.expires_at !== claims.exp
  ) {
    return null;
  }

  return { user, subject: claims.sub, expiresAt: user.expires_at };
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!req.session?.save) {
      reject(new Error("Authentication session is unavailable"));
      return;
    }
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

/**
 * Validate and, when needed, refresh the Passport identity already populated
 * from the signed server-side session. This never constructs identity from
 * request headers, body data, or ad-hoc session fields.
 */
async function refreshRequestAuthentication(req: Request): Promise<boolean> {
  const authentication = validatedAuthentication(req);
  if (!authentication) {
    return false;
  }

  if (Math.floor(Date.now() / 1000) < authentication.expiresAt) {
    return true;
  }
  if (!authentication.user.refresh_token) {
    return false;
  }

  try {
    const config = await getOidcConfig();
    const tokenResponse = await client.refreshTokenGrant(
      config,
      authentication.user.refresh_token,
    );
    updateUserSession(authentication.user, tokenResponse, authentication.subject);
    await saveSession(req);
    return true;
  } catch {
    console.error("Unable to refresh authentication token");
    return false;
  }
}

/**
 * Optional auth population for public routes. It refreshes a renewable signed
 * session before capability/write policy runs, but never blocks anonymous demo
 * reads when no valid session is available.
 */
export const populateAuthentication: RequestHandler = async (req, res, next) => {
  if (typeof req.isAuthenticated !== "function" || !req.isAuthenticated()) {
    next();
    return;
  }

  if (await refreshRequestAuthentication(req)) {
    next();
    return;
  }

  try {
    await destroyAuthenticationSession(req, res);
  } catch {
    console.error("Unable to clear invalid authentication session");
  }
  next();
};

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());
  app.use(populateAuthentication);

  const verify: VerifyFunction = async (tokens, verified) => {
    try {
      const user: AuthenticatedUser = {};
      updateUserSession(user, tokens);
      await upsertUser(user.claims as Record<string, unknown> & { sub: string });
      verified(null, user);
    } catch (error) {
      verified(error as Error);
    }
  };

  const registeredStrategies = new Set<string>();
  const ensureStrategy = async (req: Request) => {
    const hostname = requestHostname(req);
    const strategyName = `replitauth:${hostname}`;
    if (!registeredStrategies.has(strategyName)) {
      const config = await getOidcConfig();
      passport.use(
        new Strategy(
          {
            name: strategyName,
            config,
            scope: "openid email profile offline_access",
            callbackURL: `https://${hostname}/api/callback`,
          },
          verify,
        ),
      );
      registeredStrategies.add(strategyName);
    }
    return strategyName;
  };

  passport.serializeUser((user: Express.User, callback) => callback(null, user));
  passport.deserializeUser((user: Express.User, callback) => callback(null, user));

  app.get("/api/login", async (req, res, next) => {
    try {
      const strategyName = await ensureStrategy(req);
      passport.authenticate(strategyName, {
        prompt: "login consent",
        scope: ["openid", "email", "profile", "offline_access"],
      })(req, res, next);
    } catch {
      console.error("Unable to start Replit authentication");
      res.status(503).json({ message: "Authentication service is temporarily unavailable" });
    }
  });

  app.get("/api/callback", async (req, res, next) => {
    try {
      const strategyName = await ensureStrategy(req);
      passport.authenticate(strategyName, {
        successReturnToOrRedirect: "/",
        failureRedirect: "/api/login",
      })(req, res, next);
    } catch {
      console.error("Unable to complete Replit authentication");
      res.status(503).json({ message: "Authentication service is temporarily unavailable" });
    }
  });

  app.get("/api/logout", async (req, res) => {
    let redirectUrl = "/";
    try {
      // Replit Auth callbacks are HTTPS. Do not reflect an unvalidated Host header
      // into either the local redirect or the provider's post-logout redirect.
      const postLogoutRedirectUri = `https://${requestHostname(req)}`;
      redirectUrl = postLogoutRedirectUri;
      const config = await getOidcConfig();
      redirectUrl = client.buildEndSessionUrl(config, {
        client_id: requiredEnvironmentVariable("REPL_ID"),
        post_logout_redirect_uri: postLogoutRedirectUri,
      }).href;
    } catch {
      // Local logout must still succeed if the issuer is temporarily unavailable.
      console.error("Unable to build Replit end-session URL");
    }

    try {
      await destroyAuthenticationSession(req, res);
      res.redirect(redirectUrl);
    } catch {
      console.error("Unable to destroy authentication session");
      res.status(500).json({ message: "Failed to log out" });
    }
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  if (await refreshRequestAuthentication(req)) {
    next();
    return;
  }

  if (typeof req.isAuthenticated === "function" && req.isAuthenticated()) {
    try {
      await destroyAuthenticationSession(req, res);
    } catch {
      console.error("Unable to destroy invalid authentication session");
    }
  }
  res.status(401).json({ message: "Unauthorized" });
};
