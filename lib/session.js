import { getIronSession } from "iron-session";

const sessionPassword = process.env.SESSION_SECRET;

if (!sessionPassword) {
  console.warn("SESSION_SECRET is not set. Authentication will fail.");
}

export const sessionOptions = {
  cookieName: "playful_env_session",
  password: sessionPassword || "insecure-development-secret",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
  },
};

export const withSessionRoute = (handler) => async (req, res) => {
  req.session = await getIronSession(req, res, sessionOptions);
  return handler(req, res);
};

export const withSessionSsr = (handler) => async (context) => {
  context.req.session = await getIronSession(
    context.req,
    context.res,
    sessionOptions
  );
  return handler(context);
};
