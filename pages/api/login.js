import { withSessionRoute } from "@/lib/session";

const credentialMap = {
  ADMIN_USER: process.env.ADMIN_USER,
  ADMIN_TA: process.env.ADMIN_TA,
  ADMIN_KISUMU: process.env.ADMIN_KISUMU,
  ADMIN_MADAG: process.env.ADMIN_MADAG,
};

const normalizeId = (id = "") => id.trim().toUpperCase();

async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { id, password } = req.body || {};
  const normalizedId = normalizeId(id);
  const expectedPassword = credentialMap[normalizedId];

  if (!normalizedId || !expectedPassword || password !== expectedPassword) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  req.session.user = {
    id: normalizedId,
  };
  await req.session.save();

  return res.status(200).json({ ok: true });
}

export default withSessionRoute(handler);
