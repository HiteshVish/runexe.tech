"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export default function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      router.push(from.startsWith("/admin") ? from : "/admin");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="adm-login-shell">
      <aside className="adm-login-aside" aria-hidden="true">
        <div className="adm-login-aside-inner">
          <p className="adm-login-brand">
            RunExe <span>Admin</span>
          </p>
          <h2>Blog control panel</h2>
          <p>Write, research, preview and publish RunExe articles from one secure workspace.</p>
          <ul>
            <li>AI researched drafts</li>
            <li>Live-style preview before publish</li>
            <li>Drafts stay private until you go live</li>
          </ul>
        </div>
      </aside>

      <div className="adm-login-main">
        <form className="adm-login-card" onSubmit={(e) => void onSubmit(e)} noValidate>
          <div className="adm-login-card-head">
            <Link href="/" className="adm-login-mark">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/runexe-logo.png" alt="" width={36} height={36} />
              <span>
                RunExe <em>Admin</em>
              </span>
            </Link>
            <h1>Sign in</h1>
            <p>Use your admin account to manage the blog.</p>
          </div>

          {error ? (
            <div className="adm-err" role="alert">
              {error}
            </div>
          ) : null}

          <div className="adm-field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="you@runexe.tech"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="adm-field">
            <div className="adm-field-label-row">
              <label htmlFor="password">Password</label>
              <button
                type="button"
                className="adm-login-eye"
                onClick={() => setShowPassword((v) => !v)}
                disabled={loading}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <button type="submit" className="adm-btn adm-btn--primary adm-btn--lg adm-login-submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in to dashboard"}
          </button>

          <p className="adm-login-foot">
            <Link href="/">← Back to site</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
