import { withSessionRoute } from "@/lib/session";

async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  req.session.destroy();
  return res.status(200).json({ ok: true });
}

export default withSessionRoute(handler);
