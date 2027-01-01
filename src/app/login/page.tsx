"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function resetForm() {
    setEmail("");
    setPassword("");
    setError("");
    setSubmitting(false);
  }

  useEffect(() => {
    resetForm();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      const body = await response.json();
      setError(body.error || "Login failed");
      setSubmitting(false);
      return;
    }
    setEmail("");
    setPassword("");
    setSubmitting(false);

    const sessionResponse = await fetch("/api/auth/me", {
      credentials: "include",
      cache: "no-store",
    });
    if (!sessionResponse.ok) {
      setError("Login succeeded, but the session could not be verified.");
      setSubmitting(false);
      return;
    }

    window.location.replace("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Sign in</h1>
        </div>
        {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600"
            required
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Password
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600"
            required
            minLength={8}
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-lg bg-cyan-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "Signing in..." : "Sign in"}
        </button>
        <p className="mt-5 text-center text-sm text-slate-600">
          No account?{" "}
          <a href="/signup" className="font-semibold text-cyan-700 hover:text-cyan-800">
            Create Front Office account
          </a>
        </p>
      </form>
    </main>
  );
}
