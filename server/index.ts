import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { startSyncScheduler } from "./syncScheduler";
import { storage, warmCurrencyCache, bootstrapStorage } from "./storage";
import { setupWebSocket } from "./websocket";
import { log } from "./log";
import { seedAllData } from "./seedData";
import { startDocumentAnalysisWorker } from "./documentAnalysisJobs";

const app = express();
const httpServer = createServer(app);

setupWebSocket(httpServer);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    limit: '50mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: '50mb' }));

export { log };

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        // Truncate response bodies: dumping full JSON payloads grew the
        // workflow log by ~40 MB/min and broke deployment layer pushes.
        let body = JSON.stringify(capturedJsonResponse);
        if (body.length > 120) body = body.slice(0, 119) + "…";
        logLine += ` :: ${body}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);
  startDocumentAnalysisWorker().catch((e: any) => {
    log(`Document analysis worker failed to start: ${e.message}`);
  });

  await warmCurrencyCache();

  // Storage seeds (idempotent, self-skipping). Fire-and-forget to match
  // the prior import-time semantics — see bootstrapStorage() in storage.ts.
  bootstrapStorage().catch((e: any) => {
    log(`Storage bootstrap skipped: ${e.message}`);
  });

  try {
    await seedAllData();
  } catch (e: any) {
    log(`Data seeding skipped: ${e.message}`);
  }

  // Apply the owner-authorized Allianz demo result retrofit once.
  try {
    const { reconcileAllianzDemoResults } = await import("./allianzDemoResults");
    const results = await reconcileAllianzDemoResults();
    if (!results.skipped) log(`Allianz operating results applied: ${JSON.stringify(results)}`);
    const { reconcileAllianzBusinessCases } = await import("./allianzBusinessCaseCompletion");
    const cases = await reconcileAllianzBusinessCases();
    if (cases.businessCasesCompleted) log(`Allianz business cases completed: ${cases.businessCasesCompleted}`);
  } catch (e: any) {
    log(`Allianz operating results could not be applied: ${e.message}`);
  }

  // Backfill orphan strategic themes with portfolio linkage
  try {
    const backfillCount = await storage.backfillStrategicThemesPortfolioId();
    if (backfillCount > 0) {
      log(`Backfilled ${backfillCount} strategic themes with portfolio linkage`);
    }
  } catch (e: any) {
    log(`Strategic themes backfill skipped: ${e.message}`);
  }

  // Normalize legacy `division_okrs.key_results` rows to the canonical
  // JSON object-array shape (task #46). Idempotent: rows already in canonical
  // shape are skipped, so this is safe to run on every boot.
  try {
    const { normalizeAllOkrKeyResults } = await import("./keyResults");
    const { scanned, normalized } = await normalizeAllOkrKeyResults();
    if (normalized > 0) {
      log(`Normalized ${normalized}/${scanned} division_okrs.key_results rows to canonical shape`);
    }
  } catch (e: any) {
    log(`OKR key_results normalization skipped: ${e.message}`);
  }

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);

      // Log-volume watchdog: two publish failures were caused by workflow
      // logs growing to ~15 GB (deployment layer push fails past the image
      // size cap). Warn loudly at boot + hourly if the workflow-log dir is
      // growing past a safe threshold, so a logger regression is caught
      // days before it breaks publishing.
      import("./logVolumeWatchdog").then(({ startLogVolumeWatchdog }) => {
        startLogVolumeWatchdog();
      }).catch(err => {
        console.error("Failed to start log volume watchdog:", err);
      });
      
      // Start MCP sync scheduler for cron-based sync jobs
      startSyncScheduler().catch(err => {
        console.error("Failed to start sync scheduler:", err);
      });

      // Start research job queue processor
      import("./researchJobProcessor").then(({ startJobProcessor }) => {
        startJobProcessor();
      }).catch(err => {
        console.error("Failed to start research job processor:", err);
      });

      // Boot-time WTW overnight auto-resume:
      // If `.local/.wtw-overnight-flag` exists, auto-trigger the LLM seed and
      // retrofit jobs. Both are idempotent (seed skips by projectExists,
      // retrofit skips by hasDeps+hasRes+hasInt) so re-running on restart
      // simply resumes where it left off.
      import("fs").then(({ existsSync }) => {
        if (!existsSync(".local/.wtw-overnight-flag")) return;
        console.log("[wtw-overnight] flag present — auto-resuming seed + retrofit");
        import("./wtwLlmSeeder").then(({ runWtwLlmSeed, getSeedJobState }) => {
          if (getSeedJobState().status === 'running') return;
          runWtwLlmSeed({ batchSize: 3 }).catch((e) => console.error("[wtw-overnight] seed error:", e?.message ?? e));
        });
        import("./wtwRetrofitRunner").then(({ runWtwRetrofit, getRetrofitJobState }) => {
          if (getRetrofitJobState().status === 'running') return;
          // Stagger retrofit by 30s so seed gets a head start (avoids API contention)
          setTimeout(() => {
            runWtwRetrofit({ batchSize: 3 }).catch((e) => console.error("[wtw-overnight] retrofit error:", e?.message ?? e));
          }, 30_000);
        });
      });
    },
  );
})();
