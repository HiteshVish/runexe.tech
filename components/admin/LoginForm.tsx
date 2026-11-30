"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export default function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        return;
      }
      const from = search.get("from") || "/admin";
      router.push(from);
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="adm-card adm-login-card" onSubmit={(e) => void onSubmit(e)}>
      <p className="adm-login-kicker">
        RunExe <span>Admin</span>
      </p>
      <h1 className="adm-title adm-login-title">Sign in</h1>
      <p className="adm-lead">Manage blog posts, AI drafts, and publishing.</p>
      {error ? <div className="adm-err">{error}</div> : null}
      <div className="adm-field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="adm-field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <button type="submit" className="adm-btn adm-btn--primary" disabled={loading} style={{ width: "100%" }}>
        {loading ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}