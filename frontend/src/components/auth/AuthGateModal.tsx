"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Eye, EyeOff, X } from "lucide-react";
import { GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import type { UserDTO } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

type AuthMode = "login" | "register" | "verify_otp" | "forgot" | "reset_confirm";

interface OAuthConfig {
  google_enabled: boolean;
  google_client_id: string;
  facebook_enabled: boolean;
  facebook_app_id: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
    FB?: {
      init: (cfg: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
      login: (
        cb: (resp: { authResponse?: { accessToken?: string } }) => void,
        opts: { scope: string }
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

function extractAuthError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const obj = data as Record<string, unknown>;
  if (typeof obj.detail === "string" && obj.detail) return obj.detail;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v) && v.length > 0) {
      parts.push(`${k}: ${String(v[0])}`);
    } else if (typeof v === "string" && v) {
      parts.push(v);
    }
  }
  return parts.length ? parts.join(" • ") : fallback;
}

export function AuthGateModal() {
  const pathname = usePathname() || "";
  const dispatch = useAppDispatch();
  const open = useAppSelector((s) => s.auth.authModalOpen);
  const blogTheme = useAppSelector((s) => s.theme.blog);
  const lmsTheme = useAppSelector((s) => s.theme.lms);
  const adminTheme = useAppSelector((s) => s.theme.admin);

  const host = typeof window !== "undefined" ? window.location.hostname.toLowerCase() : "";
  const isBlogPortal = pathname.startsWith("/blog") || host.startsWith("blog.");
  const isLmsPortal = pathname.startsWith("/lms") || pathname.startsWith("/profile") || host.startsWith("lms.");
  const isAdminPortal = pathname.startsWith("/crm") || host.startsWith("admin.");
  const modalTheme = isBlogPortal ? blogTheme : isLmsPortal ? lmsTheme : isAdminPortal ? adminTheme : "dark";

  const [mode, setMode] = useState<AuthMode>("login");
  const [blogReaderName, setBlogReaderName] = useState("");
  const [blogReaderEmail, setBlogReaderEmail] = useState("");

  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [oauthConfig, setOauthConfig] = useState<OAuthConfig | null>(null);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setErrorMsg("");
    setStatusMsg("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword("");
    dispatch(setAuthModalOpen(false));
  }, [dispatch]);

  const switchMode = (nextMode: AuthMode) => {
    setErrorMsg("");
    setStatusMsg("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword("");
    setMode(nextMode);
  };

  const exchangeOAuthToken = useCallback(
    async (provider: "google" | "facebook", token: string) => {
      setBusy(true);
      setErrorMsg("");
      const res = await apiRequest<{ user?: UserDTO; detail?: string }>("/api/v1/auth/oauth/exchange/", {
        method: "POST",
        body: JSON.stringify({ provider, token }),
      });
      setBusy(false);
      if (res.ok && res.data.user) {
        dispatch(setUser(res.data.user));
        close();
      } else {
        setErrorMsg(res.data.detail || `Unable to complete ${provider} sign in.`);
      }
    },
    [close, dispatch]
  );

  useEffect(() => {
    if (!open || oauthConfig !== null) return;
    let cancelled = false;
    apiRequest<OAuthConfig>("/api/v1/auth/oauth/config/").then((res) => {
      if (!cancelled && res.ok) {
        setOauthConfig(res.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, oauthConfig]);

  useEffect(() => {
    if (!open || isBlogPortal || !oauthConfig?.google_enabled || !oauthConfig.google_client_id) return;
    if (mode !== "login" && mode !== "register") return;

    const initGoogleButton = () => {
      if (!window.google?.accounts?.id || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: oauthConfig.google_client_id,
        callback: (resp) => {
          if (resp.credential) {
            void exchangeOAuthToken("google", resp.credential);
          } else {
            setErrorMsg("Google did not return a credential token.");
          }
        },
      });
      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: mode === "register" ? "signup_with" : "signin_with",
        width: 170,
      });
    };

    if (window.google?.accounts?.id) {
      initGoogleButton();
      return;
    }

    const existing = document.getElementById("google-gsi-script") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", initGoogleButton);
      return () => existing.removeEventListener("load", initGoogleButton);
    }

    const script = document.createElement("script");
    script.id = "google-gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogleButton;
    document.head.appendChild(script);
  }, [open, isBlogPortal, mode, oauthConfig, exchangeOAuthToken]);

  const handleFacebookSignIn = () => {
    if (!oauthConfig?.facebook_enabled || !oauthConfig.facebook_app_id) return;
    setErrorMsg("");

    const launchLogin = () => {
      if (!window.FB) {
        setErrorMsg("Facebook SDK is still loading. Please try again.");
        return;
      }
      window.FB.login(
        (resp) => {
          const accessToken = resp?.authResponse?.accessToken;
          if (accessToken) {
            void exchangeOAuthToken("facebook", accessToken);
          } else {
            setErrorMsg("Facebook sign in was cancelled.");
          }
        },
        { scope: "public_profile,email" }
      );
    };

    if (window.FB) {
      launchLogin();
      return;
    }

    window.fbAsyncInit = () => {
      window.FB?.init({
        appId: oauthConfig.facebook_app_id,
        cookie: true,
        xfbml: false,
        version: "v20.0",
      });
      launchLogin();
    };

    if (!document.getElementById("facebook-jssdk")) {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  };

  const handleBlogReaderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ user?: UserDTO; detail?: string }>(
      "/api/v1/auth/blog-reader/",
      {
        method: "POST",
        body: JSON.stringify({
          name: blogReaderName,
          email: blogReaderEmail,
        }),
      }
    );
    setBusy(false);
    if (res.ok && res.data.user) {
      dispatch(setUser(res.data.user));
      close();
    } else {
      setErrorMsg(extractAuthError(res.data, "Unable to sign in to My Blog."));
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ user?: UserDTO; detail?: string }>("/api/v1/auth/login/", {
      method: "POST",
      body: JSON.stringify({
        identifier,
        password,
        portal: isBlogPortal ? "blog" : "lms",
      }),
    });
    setBusy(false);
    if (res.ok && res.data.user) {
      dispatch(setUser(res.data.user));
      close();
    } else {
      setErrorMsg(extractAuthError(res.data, "Invalid credentials."));
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (password !== confirmPassword) {
      setErrorMsg("Password and confirmation password do not match.");
      return;
    }
    setBusy(true);
    const res = await apiRequest<{ verification_token?: string; detail?: string }>(
      "/api/v1/auth/register/",
      {
        method: "POST",
        body: JSON.stringify({
          username,
          email,
          password,
          confirm_password: confirmPassword,
          full_name: fullName,
          portal: "lms",
        }),
      }
    );
    setBusy(false);
    if (res.ok && res.data.verification_token) {
      setVerificationToken(res.data.verification_token);
      setStatusMsg(`A 6-digit OTP was sent to ${email}.`);
      setMode("verify_otp");
    } else {
      setErrorMsg(extractAuthError(res.data, "Unable to register. Check email/password."));
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ user?: UserDTO; detail?: string }>("/api/v1/auth/verify-otp/", {
      method: "POST",
      body: JSON.stringify({ verification_token: verificationToken, otp }),
    });
    setBusy(false);
    if (res.ok && res.data.user) {
      dispatch(setUser(res.data.user));
      close();
    } else {
      setErrorMsg(extractAuthError(res.data, "Invalid or expired OTP."));
    }
  };

  const handleResendOtp = async () => {
    if (!verificationToken) return;
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/resend-otp/", {
      method: "POST",
      body: JSON.stringify({ verification_token: verificationToken }),
    });
    setBusy(false);
    if (res.ok) {
      setStatusMsg(res.data.detail || "A fresh 6-digit OTP was sent to your email.");
    } else {
      setErrorMsg(res.data.detail || "Unable to resend OTP right now.");
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    await apiRequest("/api/v1/auth/password-reset/request/", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setBusy(false);
    setStatusMsg("If an active account matches that email, an OTP has been sent.");
    setMode("reset_confirm");
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (password !== confirmPassword) {
      setErrorMsg("New password and confirmation password do not match.");
      return;
    }
    setBusy(true);
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/password-reset/confirm/", {
      method: "POST",
      body: JSON.stringify({
        email,
        otp,
        new_password: password,
        confirm_password: confirmPassword,
      }),
    });
    setBusy(false);
    if (res.ok) {
      setPassword("");
      setConfirmPassword("");
      setStatusMsg("Password updated. Please sign in.");
      setMode("login");
    } else {
      setErrorMsg(extractAuthError(res.data, "Invalid reset code or weak password."));
    }
  };

  if (!open) return null;

  const hasOAuth = !isBlogPortal && (mode === "login" || mode === "register") && Boolean(
    oauthConfig && (oauthConfig.google_enabled || oauthConfig.facebook_enabled)
  );

  return (
    <div
      data-theme={modalTheme}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-[390px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 text-[var(--text-heading)] shadow-2xl">
        <button
          type="button"
          aria-label="Close modal"
          onClick={close}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-heading)]"
        >
          <X className="h-4 w-4" />
        </button>

        {isBlogPortal ? (
          <div className="space-y-3.5 pt-1">
            <div className="space-y-1 text-center">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Continue Reading</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Enter your username and email address to read full articles, like, bookmark, and comment on My Blog — no password needed.
              </p>
            </div>

            {statusMsg && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-400">
                {statusMsg}
              </p>
            )}
            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-400">
                {errorMsg}
              </p>
            )}

            <form onSubmit={handleBlogReaderSubmit} className="space-y-2.5">
              <GlossyInput
                label="Username"
                value={blogReaderName}
                onChange={(e) => setBlogReaderName(e.target.value)}
                placeholder="Enter your username"
                required
              />
              <GlossyInput
                label="Email Address"
                type="email"
                value={blogReaderEmail}
                onChange={(e) => setBlogReaderEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
              <GlossyButton type="submit" disabled={busy} className="mt-1 w-full">
                {busy ? "Continuing..." : "Continue to My Blog"}
              </GlossyButton>
            </form>
          </div>
        ) : (
          <div className="space-y-3.5 pt-1">
            <div className="space-y-1 text-center">
              <h2 className="text-xl font-bold text-[var(--text-heading)] sm:text-2xl">
                {mode === "login"
                  ? "Sign in"
                  : mode === "register"
                  ? "Register"
                  : mode === "verify_otp"
                  ? "Verify OTP"
                  : "Reset Password"}
              </h2>
              <p className="text-xs text-[var(--text-muted)] sm:text-sm">
                {mode === "verify_otp"
                  ? "Enter the 6-digit verification code sent to your email"
                  : "Get access to interactive lessons, tests & progress"}
              </p>

              {(mode === "login" || mode === "register") && (
                <p className="pt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
                  {mode === "login" ? "Don't have an account? " : "Already have an account? "}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === "login" ? "register" : "login")}
                    className="font-semibold text-[#04AA6D] hover:underline"
                  >
                    {mode === "login" ? "Register" : "Sign in"}
                  </button>
                </p>
              )}
            </div>

            {statusMsg && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-400">
                {statusMsg}
              </p>
            )}
            {errorMsg && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-400">
                {errorMsg}
              </p>
            )}

            {/* OAuth Row + Divider when configured */}
            {hasOAuth && (
              <>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {oauthConfig?.google_enabled && <div ref={googleButtonRef} className="min-h-[38px]" />}
                  {oauthConfig?.facebook_enabled && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleFacebookSignIn}
                      aria-label="Continue with Facebook"
                      className="flex h-[38px] items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-xs font-semibold text-[var(--text-heading)] transition hover:border-[#04AA6D]"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#1877F2]" fill="currentColor" aria-hidden="true">
                        <path d="M12 2a10 10 0 0 0-1.56 19.88v-7.03H7.9v-2.85h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46H15.2c-1.24 0-1.63.77-1.63 1.56v1.87h2.78l-.44 2.85h-2.34v7.03A10 10 0 0 0 12 2Z" />
                      </svg>
                      <span>Facebook</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <span>or</span>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>
              </>
            )}

            {mode === "login" && (
              <form onSubmit={handleLogin} className="space-y-2.5">
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email or username"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="glossy-field min-h-[38px] w-full rounded-lg py-1.5 pl-3 pr-9 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:underline"
                  >
                    Forgot your password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] w-full rounded-lg bg-[#04AA6D] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-[#059862] disabled:opacity-60"
                >
                  {busy ? "Signing In..." : "Sign In"}
                </button>
              </form>
            )}

            {mode === "register" && (
              <form onSubmit={handleRegister} className="space-y-2.5">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create password (min 6 chars)"
                    required
                    className="glossy-field min-h-[38px] w-full rounded-lg py-1.5 pl-3 pr-9 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    required
                    className="glossy-field min-h-[38px] w-full rounded-lg py-1.5 pl-3 pr-9 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] w-full rounded-lg bg-[#04AA6D] px-4 py-2 text-sm font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-[#059862] disabled:opacity-60"
                >
                  {busy ? "Sending OTP..." : "Register & Verify Email"}
                </button>
              </form>
            )}

            {mode === "verify_otp" && (
              <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength={6}
                  placeholder="Enter 6-digit OTP code"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-center font-mono text-base tracking-widest placeholder:text-xs placeholder:tracking-normal"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] w-full rounded-lg bg-[#04AA6D] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#059862] disabled:opacity-60"
                >
                  {busy ? "Verifying..." : "Verify & Activate"}
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResendOtp()}
                    className="text-xs font-medium text-[var(--text-muted)] hover:text-[#04AA6D]"
                  >
                    Didn&apos;t receive the code? Resend OTP
                  </button>
                </div>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleForgot} className="space-y-2.5">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter registered email"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] w-full rounded-lg bg-[#04AA6D] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#059862] disabled:opacity-60"
                >
                  Send Reset OTP
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="text-xs font-medium text-[var(--text-muted)] hover:underline"
                  >
                    Back to Sign in
                  </button>
                </div>
              </form>
            )}

            {mode === "reset_confirm" && (
              <form onSubmit={handleResetConfirm} className="space-y-2.5">
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="6-digit OTP code"
                  required
                  className="glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                />
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    required
                    className="glossy-field min-h-[38px] w-full rounded-lg py-1.5 pl-3 pr-9 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    required
                    className="glossy-field min-h-[38px] w-full rounded-lg py-1.5 pl-3 pr-9 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)]/80"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] w-full rounded-lg bg-[#04AA6D] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#059862] disabled:opacity-60"
                >
                  Update Password
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
