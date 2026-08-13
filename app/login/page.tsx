"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness, ClipboardCheck, Eye, EyeOff, Globe2, LockKeyhole, Mail, MessageCircle, ShieldCheck, Star, UserRound, UsersRound } from "lucide-react";
import "./login.css";

const features = [
  ["01", "Client Management", "Relationships, notes and deliverables in one place."],
  ["02", "Project Tracking", "Clear ownership and progress from brief to launch."],
  ["03", "Team Collaboration", "A focused workspace for every department."],
];

const statistics = [
  ["250+", "Projects Completed"],
  ["98%", "Client Satisfaction"],
  ["24/7", "Team Collaboration"],
];

const featureIcons = [UserRound, ClipboardCheck, MessageCircle];
const statisticIcons = [BriefcaseBusiness, Star, UsersRound];

export default function LoginPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const initialFrame = window.requestAnimationFrame(() => setNow(new Date()));
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.clearInterval(timer);
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const normalizedEmail = String(data.get("email") ?? "").trim().toLowerCase();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password: data.get("password"),
          remember: data.get("remember") === "on",
        }),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => ({})) as { error?: string; mustChangePassword?: boolean };
      if (!response.ok) throw new Error(result.error ?? "Unable to sign in.");

      // Confirm that the browser committed the HttpOnly cookie before leaving
      // the login document. This avoids a race seen in mobile Safari/Chrome
      // where a client-side navigation reached the dashboard too early.
      const sessionResponse = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (!sessionResponse.ok) {
        throw new Error("Sign-in succeeded, but this browser did not retain the session. Please allow cookies and try again.");
      }
      window.location.replace(result.mustChangePassword ? "/profile#change-password" : "/");
    } catch (submissionError) {
      setError(
        submissionError instanceof DOMException && submissionError.name === "AbortError"
          ? "The sign-in request timed out. Please try again."
          : submissionError instanceof Error
            ? submissionError.message
            : "Unable to sign in. Please try again.",
      );
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  };

  return <main className="login-page login-premium login-dark" data-theme="dark">
    <div className="login-ambient" aria-hidden="true">
      <i className="ambient-one"/><i className="ambient-two"/><i className="ambient-three"/>
      {Array.from({ length: 14 }, (_, index) => <span key={index} style={{ "--particle": index, left: `${(index * 73) % 97}%`, top: `${(index * 41) % 89}%` } as React.CSSProperties}/>)}
    </div>

    <section className="login-hero" aria-labelledby="login-hero-title">
      <div className="login-hero-inner">
      <div className="login-logo login-logo-light"><span>A</span><div><strong>AMANA DIGITAL <em>CRM</em></strong><small>Visibility. Trust. Growth.</small></div></div>
      <div className="login-hero-copy">
        <span className="login-eyebrow">THE AGENCY OPERATING SYSTEM</span>
        <h1 id="login-hero-title">Welcome to<br/><em>Amana Digital CRM</em></h1>
        <p>Manage projects, clients, media production and your team from one professional workspace.</p>
      </div>
      <div className="login-features">
        {features.map(([, title, description], index) => {
          const Icon = featureIcons[index];
          return <article key={title}><span><Icon/></span><div><h2>{title}</h2><p>{description}</p></div></article>;
        })}
      </div>
      <div className="login-stats">
        {statistics.map(([value, label], index) => {
          const Icon = statisticIcons[index];
          return <div key={label}><i><Icon/></i><p><strong>{value}</strong><span>{label}</span></p></div>;
        })}
      </div>
      <footer className="login-hero-footer"><span>© 2026 Amana Digital.<br/>All rights reserved.</span><nav aria-label="Amana Digital links"><a href="https://amanadigital.ma" aria-label="Amana Digital website"><Globe2 /></a><a href="mailto:contact@amanadigital.ma" aria-label="Email Amana Digital"><MessageCircle /></a><a href="https://linkedin.com" aria-label="Amana Digital professional network"><BriefcaseBusiness /></a></nav></footer>
      </div>
    </section>

    <section className="login-panel">
      <form className="login-card" onSubmit={submit}>
        <div className="login-card-head">
          <div className="login-logo"><span>A</span><div><strong>AMANA DIGITAL <em>CRM</em></strong><small>Visibility. Trust. Growth.</small></div></div>
          <div className="login-clock" aria-live="polite">
            <span>{now?.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }) ?? "—"}</span>
            <strong>{now?.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) ?? "—"}</strong>
          </div>
        </div>

        <div className="login-card-body">
        <div className="login-intro">
          <span className="login-eyebrow"><LockKeyhole/> SECURE WORKSPACE</span>
          <h2>Welcome Back</h2>
          <p>Sign in to continue to your workspace.</p>
        </div>

        {error && <div className="login-error" role="alert"><span>!</span>{error}</div>}

        <label className="login-field">
          <span>Email address</span>
          <div><i aria-hidden="true"><Mail /></i><input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="admin@amanadigital.ma" aria-label="Email address" onBlur={event => { event.currentTarget.value = event.currentTarget.value.trim().toLowerCase(); }} required /></div>
        </label>
        <label className="login-field">
          <span>Password</span>
          <div><i aria-hidden="true"><LockKeyhole/></i><input name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" aria-label="Password" required minLength={8}/><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff/> : <Eye/>}</button></div>
        </label>

        <div className="login-options">
          <label><input name="remember" type="checkbox"/><span>Remember me</span></label>
          <a href="mailto:admin@amanadigital.ma?subject=Password reset">Forgot password?</a>
        </div>

        <button className="primary login-submit" disabled={loading}>
          {loading ? <><span className="login-spinner" aria-hidden="true"/>Signing in…</> : <>Sign in securely <span>→</span></>}
        </button>
        <a className="login-contact" href="mailto:admin@amanadigital.ma?subject=CRM access request"><span>Contact Administrator</span><ArrowRight /></a>
        </div>

        <footer className="login-meta-footer"><span>CRM v1.0</span><span><ShieldCheck/> Secure access</span><span className="system-status">All systems operational</span></footer>
      </form>
    </section>
  </main>;
}
