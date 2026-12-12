/**
 * npm run seed            → fills an EMPTY database with demo accounts, requests and notifications
 * npm run seed -- --reset → first erases WUfix data (users, requests, sessions …), then seeds
 * Refuses to run when NODE_ENV=production unless --force is also given.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import mongoose from "mongoose";
import { connectDb, disconnectDb } from "../config/db.js";
import { env } from "../config/env.js";
import { Counter, Notification, Request, User } from "../models/index.js";
import { hashPassword } from "../services/passwords.js";
import { demoNotifications, demoRequests, demoUsers } from "../seed/demoData.js";
import { gradientPng } from "../seed/png.js";

const args = new Set(process.argv.slice(2));
if (env.isProduction && !args.has("--force")) {
  console.error("Refusing to seed demo data when NODE_ENV=production (add --force if you really mean it).");
  process.exit(1);
}

await connectDb();
try {
  if (args.has("--reset")) {
    for (const name of ["users", "requests", "notifications", "feedbacks", "drafts", "directoryentries", "counters", "sessions"]) {
      await mongoose.connection.collection(name).deleteMany({});
    }
    await fs.rm(env.uploadDir, { recursive: true, force: true });
    console.log("Existing WUfix data erased.");
  }
  if (await User.estimatedDocumentCount()) {
    console.error("The database already has users. Run  npm run seed -- --reset  to erase it and seed again.");
    process.exitCode = 1;
  } else {
    await fs.mkdir(env.uploadDir, { recursive: true });
    const storePhoto = async ([label, from, to]) => {
      const file = `${crypto.randomUUID()}.png`;
      const buffer = gradientPng(640, 420, from, to);
      await fs.writeFile(`${env.uploadDir}/${file}`, buffer);
      return { file, name: `${label}.png`, type: "image/png", size: buffer.length };
    };

    for (const { password, ...user } of demoUsers) {
      await User.create({ ...user, password_hash: await hashPassword(password) });
    }
    for (const { photos = [], proof, ...request } of demoRequests) {
      await Request.collection.insertOne({
        ...request,
        latitude: null, longitude: null,
        images: await Promise.all(photos.map(storePhoto)),
        ...(proof ? { resolution_proof: await storePhoto(proof) } : {}),
      });
    }
    await Notification.collection.insertMany(demoNotifications);

    // Next ids continue after the demo records.
    await Counter.insertMany([
      { _id: "user", seq: 6 }, { _id: "request", seq: 104 }, { _id: `request-ref-${new Date().getFullYear()}`, seq: 104 }, { _id: "notification", seq: 5 },
    ]);
    console.log("Demo data created. Sign in with the accounts listed in README.md (for example abebe@gmail.com / Admin@2026#).");
  }
} finally {
  await disconnectDb();
}
