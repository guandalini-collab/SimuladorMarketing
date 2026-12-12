import "dotenv/config";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { ensureMidiaCatalog } from "./ensureMidiaCatalog";
import { ensureResultsUniqueIndex } from "./ensureResultsUniqueIndex";
import { ensureBcgQuadrantPt } from "./ensureBcgQuadrantPt";
import { ensureGrupoBUniqueIndexes } from "./ensureGrupoBUniqueIndexes";
import { ensureGrupoFUniqueIndexes } from "./ensureGrupoFUniqueIndexes";
import { ensureRoundsUniqueIndex } from "./ensureRoundsUniqueIndex";
import { ensureRoundsActiveUniqueIndex } from "./ensureRoundsActiveUniqueIndex";
import { ensureMarketEventTypePt } from "./ensureMarketEventTypePt";
import { ensureMarketSegmentationTable } from "./ensureMarketSegmentationTable";
import { ensureMarketBulletinTable } from "./ensureMarketBulletinTable";
import { ensureTeamRoundStepsTable } from "./ensureTeamRoundStepsTable";
import { ensureAnnualReflectionsTable } from "./ensureAnnualReflectionsTable";
import { ensureClassContextTable } from "./ensureClassContextTable";
import { ensureClassMarketDefaults } from "./ensureClassMarketDefaults";
import { ensureMarketEventSentiment } from "./ensureMarketEventSentiment";
import { ensureOnboardingColumns } from "./ensureOnboardingColumns";
import { ensureRoundsWeeklyColumns } from "./ensureRoundsWeeklyColumns";
import { ensureProductCatalog } from "./ensureProductCatalog";
import { ensureMarketStateTable } from "./ensureMarketStateTable";
import { ensureAnalisesTurmaTable } from "./ensureAnalisesTurmaTable";
import { ensureSuperAdminAccount } from "./ensureSuperAdminAccount";
import { ensureAdminTemporaryPassword } from "./ensureAdminTemporaryPassword";

const app = express();

app.set("trust proxy", 1);

declare module 'http' {
  interface IncomingMessage {
    rawBody: unknown
  }
}
// Dez/2026: o envio de e-mail às equipes aceita um anexo PDF de até 10 MB
// (em base64, ~13,4 MB). Limite maior SÓ nesta rota; as demais seguem o
// padrão do Express (o parser global abaixo ignora corpo já lido).
app.use("/api/classes/:classId/send-email", express.json({
  limit: "15mb",
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: false }));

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
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await ensureMidiaCatalog();
  await ensureResultsUniqueIndex();
  await ensureBcgQuadrantPt();
  await ensureGrupoBUniqueIndexes();
  await ensureGrupoFUniqueIndexes();
  await ensureRoundsUniqueIndex();
  await ensureRoundsActiveUniqueIndex();
  await ensureRoundsWeeklyColumns();
  await ensureMarketEventTypePt();
  await ensureMarketSegmentationTable();
  await ensureMarketBulletinTable();
  await ensureTeamRoundStepsTable();
  await (await import("./services/funcoesEquipe")).ensureFuncoesEquipeTable();
  await (await import("./services/avaliacaoAprendizagem")).ensureAvaliacaoTable();
  await (await import("./services/emailsDeAtencao")).ensureEmailsAtencaoTable();
  await ensureAnnualReflectionsTable();
  await ensureClassContextTable();
  await ensureClassMarketDefaults();
  await ensureProductCatalog();
  await ensureMarketStateTable();
  await ensureAnalisesTurmaTable();
  await ensureMarketEventSentiment();
  await ensureOnboardingColumns();
  await ensureSuperAdminAccount();
  await ensureAdminTemporaryPassword();

  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
  });
})();
