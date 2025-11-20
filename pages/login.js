import { useState } from "react";
import { useRouter } from "next/router";
import { withSessionSsr } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, password }),
      });
      if (res.ok) {
        router.replace("/");
      } else {
        const data = await res.json().catch(() => ({}));
        setStatus(data.error || "Login failed.");
      }
    } catch (error) {
      console.error("Login failed:", error);
      setStatus("Unable to reach the server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded shadow p-6 space-y-4 text-gray-900">
        <div>
          <h1 className="text-2xl font-semibold text-center text-gray-900">Playful Environment Designer</h1>
          <p className="text-sm text-gray-700 text-center mt-1">
            Enter the access ID and passcode provided to you.
          </p>
        </div>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="block text-sm font-semibold mb-1 text-gray-800">Access ID</label>
            <input
              className="border rounded w-full p-2 text-gray-900"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="e.g., ADMIN_USER"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1 text-gray-800">Passcode</label>
            <input
              className="border rounded w-full p-2 text-gray-900"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full rounded bg-teal-600 text-white py-2 disabled:opacity-60"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        {status && <p className="text-sm text-red-600 text-center">{status}</p>}
      </div>
    </div>
  );
}

export const getServerSideProps = withSessionSsr(async ({ req }) => {
  if (req.session.user) {
    return {
      redirect: {
        destination: "/",
        permanent: false,
      },
    };
  }
  return { props: {} };
});
