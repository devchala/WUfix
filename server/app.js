import compression from "compression";
import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import mongoose from "mongoose";
import { SESSION_COOKIE } from "./config/constants.js";
import { env } from "./config/env.js";
import { loadUser, requirePasswordChange } from "./middleware/auth.js";
import { csrfGuard } from "./middleware/csrf.js";
import { errorHandler, notFoundApi } from "./middleware/errors.js";
import authRoutes from "./routes/auth.js";
import directoryRoutes from "./routes/directory.js";
import draftRoutes from "./routes/drafts.js";
import feedbackRoutes from "./routes/feedback.js";
import notificationRoutes from "./routes/notifications.js";
import referenceRoutes from "./routes/reference.js";
import requestRoutes from "./routes/requests.js";
import userRoutes from "./routes/users.js";

/** Builds the Express application. Call it AFTER the database connection is open (sessions are stored in MongoDB). */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxy);

  app.use(compression()); // gzip/deflate for HTML, CSS, JS and JSON: pages download several times faster

  const https = env.cookieSecure === true;
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"], // a few templates use style="…" attributes
          imgSrc: ["'self'", "data:", "blob:"],      // blob: = photo previews and the live camera
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          mediaSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(https ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      hsts: https,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.get("/api/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ ok: up, database: up ? "connected" : "unavailable" });
  });

  /* ---- API ---------------------------------------------------------------- */
  const api = express.Router();
  api.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); }); // never cache API answers
  api.use(express.json({ limit: "2mb" }));
  api.use(
    session({
      name: SESSION_COOKIE,
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true, // active people stay signed in; idle sessions end after SESSION_IDLE_MINUTES (and every session after SESSION_HOURS)
      store: MongoStore.create({
        client: mongoose.connection.getClient(),
        collectionName: "sessions",
        ttl: env.sessionIdleMinutes * 60,
        stringify: false, // keeps session.userId queryable so suspending an account can end its sessions
        touchAfter: 60,
      }),
      cookie: { httpOnly: true, sameSite: "lax", secure: env.cookieSecure, maxAge: env.sessionIdleMinutes * 60 * 1000 },
    }),
  );
  api.use(loadUser);
  api.use(requirePasswordChange);
  api.use(csrfGuard);

  api.use("/auth", authRoutes);
  api.use("/users", userRoutes);
  api.use("/requests", requestRoutes);
  api.use("/feedback", feedbackRoutes);
  api.use("/notifications", notificationRoutes);
  api.use("/drafts", draftRoutes);
  api.use("/directory", directoryRoutes);
  api.use("/reference", referenceRoutes);
  api.use(notFoundApi);
  app.use("/api", api);

  /* ---- The website (public/ only: uploads, .env and server code are never served) --- */
  // Libraries, fonts and images rarely change: browsers may keep them for a week. Pages, CSS and JS are always re-checked (cheap ETag).
  const longCache = env.isProduction ? "7d" : 0;
  app.use("/vendor", express.static(`${env.publicDir}/vendor`, { maxAge: longCache, immutable: env.isProduction }));
  app.use("/assets", express.static(`${env.publicDir}/assets`, { maxAge: longCache }));
  app.use(express.static(env.publicDir, { maxAge: 0, etag: true })); // always re-check html/css/js so updates show immediately
  app.use((_req, res) => res.status(404).type("text/plain").send("Not found"));

  app.use(errorHandler);
  return app;
}
