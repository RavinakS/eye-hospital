"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, confirmPassword }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Signup failed");
      router.replace("/front-office");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Signup failed");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Create Front Office account</h1>
        <p className="mt-2 text-sm text-slate-500">
          Public accounts are assigned the Front Office role. Clinical roles require an administrator.
        </p>
        {error && <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <label className="mt-6 block text-sm font-medium text-slate-700">
          Full name
          <input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600" />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Email
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600" />
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={72} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600" />
          <span className="mt-1 block text-xs text-slate-500">At least 8 characters, including one letter and one number.</span>
        </label>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Confirm password
          <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} maxLength={72} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-cyan-600" />
        </label>
        <button type="submit" disabled={submitting} className="mt-6 w-full rounded-lg bg-cyan-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {submitting ? "Creating account..." : "Create account"}
        </button>
        <p className="mt-5 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <a href="/login" className="font-semibold text-cyan-700">Sign in</a>
        </p>
      </form>
    </main>
  );
}
