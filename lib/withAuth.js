import { getIronSession } from "iron-session";
import { sessionOptions } from "@/lib/session";

/**
 * Wraps an API route handler so it requires a logged-in session.
 * Prevents anonymous callers from spending OpenAI/Gemini credits
 * or reading the Airtable intervention library.
 */
export const withApiAuth = (handler) => async (req, res) => {
  const session = await getIronSession(req, res, sessionOptions);
  if (!session?.user?.id) {
    return res.status(401).json({ error: "Authentication required." });
  }
  req.session = session;
  return handler(req, res);
};
