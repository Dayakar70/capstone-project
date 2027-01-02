import { useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  User,
  UserCircle2,
  Users,
} from "lucide-react";
import { api, setAuthToken } from "../api";
import type { AuthUser } from "../types";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  onAuthenticated: (user: AuthUser) => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
}

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@smartsupport.ai", pass: "Admin123!", desc: "Full access", tone: "indigo" },
  { label: "Support Lead", email: "lead@smartsupport.ai", pass: "Lead123!", desc: "Team, SLA & Export", tone: "cyan" },
  { label: "Agent", email: "agent@smartsupport.ai", pass: "Agent123!", desc: "Queue & Ask AI", tone: "emerald" },
  { label: "Customer", email: "customer@acme.com", pass: "Customer123!", desc: "Existing account", tone: "amber" },
];

export function AuthScreen({ onAuthenticated, theme = "light", onToggleTheme }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateEmail, setDuplicateEmail] = useState(false);

  function switchMode(next: "login" | "register") {
    setMode(next);
    setError(null);
    setDuplicateEmail(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDuplicateEmail(false);
    setSubmitting(true);
    try {
      const resp =
        mode === "login"
          ? await api.login({ email: email.trim(), password })
          : await api.register({ name: name.trim(), email: email.trim(), password });
      setAuthToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(msg);
      if (mode === "register" && msg.toLowerCase().includes("already exists")) {
        setDuplicateEmail(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(demoEmail: string, demoPass: string) {
    setError(null);
    setDuplicateEmail(false);
    setSubmitting(true);
    try {
      const resp = await api.login({ email: demoEmail, password: demoPass });
      setAuthToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="auth-hero-top">
          <div className="brand" style={{ padding: 0 }}>
            <div className="brand-mark">AI</div>
            <div>
              <h1>SmartSupport AI</h1>
              <span>Enterprise Helpdesk Platform</span>
            </div>
          </div>
          <span className="auth-live-pill">
            <span className="auth-live-dot" /> Live Workspace
          </span>
        </div>

        <div className="auth-hero-copy">
          <h2>Support operations &amp; customer help, unified in one workspace.</h2>
          <p>
            Give admins, leads, and agents a fast command center — and give customers a clean self-service portal to submit, track, and reply on tickets in real time.
          </p>
        </div>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <ShieldCheck size={18} />
            <div>
              <strong>Role-Based Workspaces</strong>
              <span>Tailored permissions for Admin, Lead, Agent &amp; Customer</span>
            </div>
          </div>
          <div className="auth-feature-item">
            <Sparkles size={18} />
            <div>
              <strong>Ask AI Assistant</strong>
              <span>Instant runbook answers, live queue summaries &amp; SLA alerts</span>
            </div>
          </div>
          <div className="auth-feature-item">
            <MessageSquare size={18} />
            <div>
              <strong>Two-Way Ticket Conversations</strong>
              <span>Public customer replies alongside private internal team notes</span>
            </div>
          </div>
        </div>

        <div className="auth-hero-stats">
          <div>
            <strong>1h</strong>
            <span>Critical SLA</span>
          </div>
          <div>
            <strong>4</strong>
            <span>Access Roles</span>
          </div>
          <div>
            <strong>24/7</strong>
            <span>Self-Service Portal</span>
          </div>
        </div>
      </section>

      <section className="auth-card-wrap">
        {onToggleTheme && (
          <div className="auth-theme-corner">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        )}
        <div className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create Account
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <h3>{mode === "login" ? "Sign in to your workspace" : "Create customer account"}</h3>
            <p className="auth-sub">
              {mode === "login"
                ? "Enter your email and password — works for both Staff and existing Customer accounts."
                : "New customers only need to sign up once. Next time, use Sign In."}
            </p>

            {error && (
              <div className="error-banner auth-error-box">
                <span>{error}</span>
                {duplicateEmail && (
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => switchMode("login")}
                  >
                    Sign in instead →
                  </button>
                )}
              </div>
            )}

            {mode === "register" && (
              <label className="field-label">
                <span>Full Name</span>
                <div className="auth-input-wrap">
                  <User size={15} className="auth-input-icon" />
                  <input
                    className="input auth-input"
                    placeholder="e.g. Ravi Kumar"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                  />
                </div>
              </label>
            )}

            <label className="field-label">
              <span>Email Address</span>
              <div className="auth-input-wrap">
                <Mail size={15} className="auth-input-icon" />
                <input
                  className="input auth-input"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </label>

            <label className="field-label">
              <span>Password</span>
              <div className="auth-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  className="input auth-input auth-input-pw"
                  type={showPassword ? "text" : "password"}
                  placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === "register" ? 6 : 1}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
              {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
              <ArrowRight size={15} />
            </button>

            <div className="auth-switch-note">
              {mode === "login" ? (
                <>
                  New customer?{" "}
                  <button type="button" className="auth-inline-link" onClick={() => switchMode("register")}>
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button type="button" className="auth-inline-link" onClick={() => switchMode("login")}>
                    Sign in
                  </button>
                </>
              )}
            </div>
          </form>

          <div className="demo-roles-box">
            <div className="demo-roles-head">
              <Users size={13} /> One-Click Existing Accounts
            </div>
            <div className="demo-roles-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className={`demo-role-btn ${acc.tone}`}
                  disabled={submitting}
                  onClick={() => void handleDemoLogin(acc.email, acc.pass)}
                >
                  <UserCircle2 size={15} />
                  <div>
                    <strong>{acc.label}</strong>
                    <span>{acc.desc}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
