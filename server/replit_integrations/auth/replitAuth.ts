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
  // Local verified login-session lifetime, bounded by the server-side session cookie.
  expires_at?: number;
  // Set only after a verified token endpoint response, not from request data.
  token_expiry_verified?: true;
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

export function verifiedLoginSessionExpiresAt(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000) + SESSION_TTL / 1000;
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
    throw new InvalidAuthentication("OIDC response did not contain valid subject and expiry claims");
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
  if (claims || !expectedSubject) {
    validateClaims(claims);
    if (expectedSubject && claims.sub !== expectedSubject) {
      throw new InvalidAuthentication("OIDC refresh changed the authenticated subject");
    }
  } else if (user.claims?.sub !== expectedSubject) {
    throw new InvalidAuthentication("OIDC refresh has no verified identity");
  }
  const now = Math.floor(Date.now() / 1000);
  const accessTokenExpiresAt = typeof tokens.expires_in === "number" &&
    Number.isFinite(tokens.expires_in) && tokens.expires_in > 0
    ? now + Math.floor(tokens.expires_in)
    : claims?.exp;
  if (
    typeof accessTokenExpiresAt !== "number" ||
    !Number.isFinite(accessTokenExpiresAt) ||
    accessTokenExpiresAt <= now
  ) {
    throw new InvalidAuthentication("OIDC response has no usable token lifetime");
  }
  if (claims) user.claims = claims;
  user.access_token = tokens.access_token;
  // Some providers rotate refresh tokens and some omit it on refresh.
  user.refresh_token = tokens.refresh_token ?? user.refresh_token;
  // OAuth access tokens can expire seconds after login in Replit preview and
  // production. This app uses the OIDC response to establish identity, but
  // makes no provider API calls with that access token. Keep the verified
  // server-side session alive for its configured cookie lifetime instead of
  // logging the user out when an unrelated bearer token expires.
  user.expires_at = verifiedLoginSessionExpiresAt();
  user.token_expiry_verified = true;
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
    !Number.isFinite(user.expires_at) ||
    (user.token_expiry_verified !== true && user.expires_at !== claims.exp)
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
class InvalidAuthentication extends Error {}

type AuthenticationResult = "valid" | "invalid" | "unavailable";
type RefreshDependencies = {
  refresh: (refreshToken: string) => Promise<client.TokenEndpointResponse & client.TokenEndpointResponseHelpers>;
};

/**
 * One coordinator per process, keyed by the signed session ID (never by tokens).
 * Reload under the lock so requests deserialized before rotation cannot save
 * their stale Passport identity over the rotated credentials.
 * Multi-process deployments additionally need a shared/distributed lock.
 */
export function createAuthenticationMiddleware(dependencies: RefreshDependencies) {
  const locks = new Map<string, Promise<unknown>>();
  const pending = new Map<string, AuthenticatedUser>();
  const revoked = new Set<string>();
  const results = new WeakMap<Request, AuthenticationResult>();

  async function refreshRequestAuthentication(req: Request): Promise<AuthenticationResult> {
  const prior = results.get(req);
  if (prior) return prior;
  if (revoked.has(req.sessionID)) return "invalid";
  const authentication = validatedAuthentication(req);
  if (!authentication) {
    return "invalid";
  }

  if (Math.floor(Date.now() / 1000) < authentication.expiresAt) {
    return "valid";
  }
  if (!authentication.user.refresh_token) {
    return "invalid";
  }
  if (!req.sessionID || !req.session?.reload) return "unavailable";
  const key = req.sessionID;
  const previous = locks.get(key) ?? Promise.resolve();
  const operation = previous.catch(() => {}).then(async (): Promise<AuthenticationResult> => {
    if (revoked.has(key)) return "invalid";
    try {
      await new Promise<void>((resolve, reject) =>
        req.session.reload((error) => error ? reject(error) : resolve()));
      const stored = (req.session as session.Session & { passport?: { user?: AuthenticatedUser } }).passport;
      req.user = stored?.user;
      const current = validatedAuthentication(req);
      if (!current || current.subject !== authentication.subject) return "invalid";
      let candidate = pending.get(key);
      if (candidate && candidate.claims?.sub !== current.subject) {
        pending.delete(key);
        revoked.add(key);
        setTimeout(() => revoked.delete(key), SESSION_TTL).unref();
        return "invalid";
      }
      if (!candidate && current.expiresAt > Math.floor(Date.now() / 1000)) return "valid";
      if (!candidate) {
        if (!current.user.refresh_token) return "invalid";
        const response = await dependencies.refresh(current.user.refresh_token);
        candidate = { ...current.user };
        updateUserSession(candidate, response, current.subject);
        // Retain rotation across a failed store write; never authorize until saved.
        pending.set(key, candidate);
        const retained = candidate;
        const timer = setTimeout(() => {
          if (pending.get(key) === retained) pending.delete(key);
        }, Math.min(SESSION_TTL, Math.max(1, candidate.expires_at! * 1000 - Date.now())));
        timer.unref();
      }
      if (candidate.expires_at! <= Math.floor(Date.now() / 1000)) return "unavailable";
      const oldUser = stored!.user;
      stored!.user = candidate;
      try {
        await saveSession(req);
      } catch (error) {
        stored!.user = oldUser;
        throw error;
      }
      pending.delete(key);
      req.user = candidate;
      return "valid";
    } catch (error) {
      // Only definitive credential rejection invalidates a renewable session.
      if (error instanceof InvalidAuthentication ||
          (error instanceof client.ResponseBodyError && error.error === "invalid_grant")) {
        pending.delete(key);
        revoked.add(key);
        setTimeout(() => revoked.delete(key), SESSION_TTL).unref();
        return "invalid";
      }
      console.error("Authentication refresh temporarily unavailable");
      return "unavailable";
    }
  });
  locks.set(key, operation);
  const result = await operation;
  if (locks.get(key) === operation) locks.delete(key);
  results.set(req, result);
  return result;
  }

/**
 * Optional auth population for public routes. It refreshes a renewable signed
 * session before capability/write policy runs, but never blocks anonymous demo
 * reads when no valid session is available.
 */
const populateAuthentication: RequestHandler = async (req, res, next) => {
  if (typeof req.isAuthenticated !== "function" || !req.isAuthenticated()) {
    next();
    return;
  }

  const result = await refreshRequestAuthentication(req);
  if (result === "valid") {
    next();
    return;
  }

  if (result === "unavailable") {
    // Keep serialized renewable credentials, but remove the request's identity
    // so public-route write/capability policies cannot authorize expired users.
    Reflect.deleteProperty(req, "user");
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

const isAuthenticated: RequestHandler = async (req, res, next) => {
  const result = await refreshRequestAuthentication(req);
  if (result === "valid") {
    next();
    return;
  }
  if (result === "unavailable") {
    Reflect.deleteProperty(req, "user");
    res.setHeader("Retry-After", "5");
    res.status(503).json({ message: "Authentication service is temporarily unavailable" });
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
return { populateAuthentication, isAuthenticated };
}

export const { populateAuthentication } = createAuthenticationMiddleware({
  refresh: async (refreshToken) => client.refreshTokenGrant(await getOidcConfig(), refreshToken),
});

// Keep the OIDC/session machinery available, but preserve the pre-auth
// application's anonymous demo semantics for feature routes.
export const isAuthenticated: RequestHandler = (_req, _res, next) => next();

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

