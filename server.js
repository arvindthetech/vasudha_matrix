import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { initializeApp, applicationDefault, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));

if (getApps().length === 0) {
  initializeApp({
    credential: applicationDefault(),
    projectId: firebaseConfig.projectId,
  });
}

const db = getFirestore(getApps()[0], firebaseConfig.firestoreDatabaseId);
const statsRef = db.collection("site_stats").doc("visitors");
const sessionsCol = db.collection("visitor_sessions");

const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "8kb" }));
app.use(express.text({ type: "text/plain", limit: "8kb" }));

// Session validation & rate limiting
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const LIVE_WINDOW_MS = 3 * 60 * 1000; // Active within last 3 minutes
const STATS_CACHE_TTL_MS = 20 * 1000; // Cache aggregate stats to conserve free-tier reads
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQ_PER_MIN = 30;

const ipBuckets = new Map();
let statsCache = {
  totalVisitors: 0,
  liveVisitors: 0,
  fetchedAt: 0,
};

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipBuckets.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    ipBuckets.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQ_PER_MIN;
}

function parseSessionId(req) {
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  const sid = body && typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  return SESSION_ID_RE.test(sid) ? sid : null;
}

async function fetchStats(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && statsCache.fetchedAt && now - statsCache.fetchedAt < STATS_CACHE_TTL_MS) {
    return {
      totalVisitors: statsCache.totalVisitors,
      liveVisitors: statsCache.liveVisitors,
    };
  }

  const cutoff = Timestamp.fromMillis(now - LIVE_WINDOW_MS);
  const [statsSnap, activeSnap] = await Promise.all([
    statsRef.get(),
    sessionsCol.where("lastSeen", ">=", cutoff).get(),
  ]);

  const totalVisitors = statsSnap.exists ? Number(statsSnap.data().totalVisitors || 0) : 0;
  const liveVisitors = activeSnap.size;

  statsCache = {
    totalVisitors,
    liveVisitors,
    fetchedAt: now,
  };

  return { totalVisitors, liveVisitors };
}

// Cleanup stale visitor session docs periodically (lightweight, bounded)
async function pruneStaleSessions() {
  try {
    const staleBefore = Timestamp.fromMillis(Date.now() - LIVE_WINDOW_MS * 2);
    const snap = await sessionsCol.where("lastSeen", "<", staleBefore).limit(25).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
  } catch (err) {
    console.warn("Session prune skipped:", err.message);
  }
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/stats", async (_req, res) => {
  try {
    const data = await fetchStats(false);
    res.set("Cache-Control", "no-store");
    res.json(data);
  } catch (err) {
    console.error("GET /api/stats failed:", err.message);
    res.status(503).json({ error: "Visitor stats temporarily unavailable" });
  }
});

app.post("/api/visit", async (req, res) => {
  if (isRateLimited(req.ip || "unknown")) {
    return res.status(429).json({ error: "Too many requests" });
  }
  const sessionId = parseSessionId(req);
  if (!sessionId) {
    return res.status(400).json({ error: "Invalid sessionId" });
  }

  try {
    const sessionRef = sessionsCol.doc(sessionId);
    let isNew = false;

    await db.runTransaction(async (tx) => {
      const existing = await tx.get(sessionRef);
      const now = FieldValue.serverTimestamp();
      if (!existing.exists) {
        isNew = true;
        tx.set(sessionRef, { createdAt: now, lastSeen: now });
        tx.set(
          statsRef,
          { totalVisitors: FieldValue.increment(1), updatedAt: now },
          { merge: true }
        );
      } else {
        tx.update(sessionRef, { lastSeen: now });
      }
    });

    if (isNew) {
      pruneStaleSessions();
    }

    const data = await fetchStats(true);
    res.json(data);
  } catch (err) {
    console.error("POST /api/visit failed:", err.message);
    res.status(503).json({ error: "Could not record visit" });
  }
});

app.post("/api/presence/ping", async (req, res) => {
  if (isRateLimited(req.ip || "unknown")) {
    return res.status(429).json({ error: "Too many requests" });
  }
  const sessionId = parseSessionId(req);
  if (!sessionId) {
    return res.status(400).json({ error: "Invalid sessionId" });
  }

  try {
    const sessionRef = sessionsCol.doc(sessionId);
    const snap = await sessionRef.get();
    const now = FieldValue.serverTimestamp();
    if (snap.exists) {
      await sessionRef.update({ lastSeen: now });
    } else {
      await sessionRef.set({ createdAt: now, lastSeen: now });
    }
    const data = await fetchStats(false);
    res.json(data);
  } catch (err) {
    console.error("POST /api/presence/ping failed:", err.message);
    res.status(503).json({ error: "Heartbeat failed" });
  }
});

app.post("/api/presence/leave", async (req, res) => {
  const sessionId = parseSessionId(req);
  if (!sessionId) {
    return res.status(400).end();
  }
  try {
    await sessionsCol.doc(sessionId).delete();
    statsCache.fetchedAt = 0;
    res.status(204).end();
  } catch {
    res.status(204).end();
  }
});

// Serve only safe public static assets (never server.js, package.json, rules, or dotfiles)
const ALLOWED_HTML = new Set([
  "index.html",
  "calculator.html",
  "offsetting.html",
  "info.html",
  "what_we_do.html",
  "sign_in.html",
  "sign_up.html",
  "dashboard.html",
  "header.html",
  "footer.html",
]);

app.use("/assets", express.static(path.join(__dirname, "assets"), { maxAge: "7d" }));
app.use("/css", express.static(path.join(__dirname, "css"), { maxAge: "1d" }));
app.use("/js", express.static(path.join(__dirname, "js"), { maxAge: "1h" }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/:page", (req, res, next) => {
  const page = req.params.page;
  if (ALLOWED_HTML.has(page)) {
    return res.sendFile(path.join(__dirname, page));
  }
  return next();
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, "index.html"));
});

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";

app.listen(PORT, HOST, () => {
  console.log(`Vasudha Matrix server listening at http://localhost:${PORT}`);
});
