import { withSessionRoute } from "@/lib/session";

const credentialMap = {
  ADMIN_USER: process.env.ADMIN_USER,
  ADMIN_TA: process.env.ADMIN_TA,
  ADMIN_KISUMU: process.env.ADMIN_KISUMU,
  ADMIN_MADAG: process.env.ADMIN_MADAG,
};

const normalizeId = (id = "") => id.trim().toUpperCase();

/**
 * Basic brute-force protection: max 10 failed attempts per IP per
 * 15 minutes. In-memory, so it resets on redeploy and is per-server
 * instance on serverless hosting — a speed bump, not a fortress.
 * Good enough for shared workshop credentials; see docs for the
 * longer-term recommendation.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map();

const getClientKey = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string"
    ? forwarded.split(",")[0].trim()
    : req.socket?.remoteAddress || "unknown";
  return ip;
};

const isRateLimited = (key) => {
  const entry = attempts.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
};

const recordFailure = (key) => {
  const entry = attempts.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    attempts.set(key, { first: Date.now(), count: 1 });
    return;
  }
  entry.count += 1;
};

async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const clientKey = getClientKey(req);
  if (isRateLimited(clientKey)) {
    return res
      .status(429)
      .json({ error: "Too many attempts. Please try again in 15 minutes." });
  }

  const { id, password } = req.body || {};
  const normalizedId = normalizeId(id);
  const expectedPassword = credentialMap[normalizedId];

  if (!normalizedId || !expectedPassword || password !== expectedPassword) {
    recordFailure(clientKey);
    return res.status(401).json({ error: "Invalid credentials" });
  }

  attempts.delete(clientKey);
  req.session.user = {
    id: normalizedId,
  };
  await req.session.save();

  return res.status(200).json({ ok: true });
}

export default withSessionRoute(handler);
