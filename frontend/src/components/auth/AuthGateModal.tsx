"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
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

  const isBlogPortal =
    pathname.startsWith("/blog") ||
    (typeof window !== "undefined" && window.location.hostname.toLowerCase().startsWith("blog."));

  const [mode, setMode] = useState<AuthMode>("login");
  const [blogReaderName, setBlogReaderName] = useState("");
  const [blogReaderEmail, setBlogReaderEmail] = useState("");
  const [blogPasswordRequired, setBlogPasswordRequired] = useState(false);
  const [blogReaderPassword, setBlogReaderPassword] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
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
    setBlogPasswordRequired(false);
    setBlogReaderPassword("");
    dispatch(setAuthModalOpen(false));
  }, [dispatch]);

  const handleBlogReaderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ user?: UserDTO; detail?: string; password_required?: boolean }>(
      "/api/v1/auth/blog-reader/",
      {
        method: "POST",
        body: JSON.stringify({
          name: blogReaderName,
          email: blogReaderEmail,
          ...(blogPasswordRequired ? { password: blogReaderPassword } : {}),
        }),
      }
    );
    setBusy(false);
    if (res.ok && res.data.user) {
      dispatch(setUser(res.data.user));
      close();
    } else if (res.data?.password_required) {
      setBlogPasswordRequired(true);
      setErrorMsg(res.data.detail || "Please enter your password to continue with this email.");
    } else {
      setErrorMsg(extractAuthError(res.data, "Unable to sign in to My Blog."));
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setErrorMsg("");
    setStatusMsg("");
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
    if (!open || !oauthConfig?.google_enabled || !oauthConfig.google_client_id) return;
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
        shape: "pill",
        text: mode === "register" ? "signup_with" : "signin_with",
        width: 320,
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
  }, [open, mode, oauthConfig, exchangeOAuthToken]);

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
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ verification_token?: string; detail?: string }>(
      "/api/v1/auth/register/",
      {
        method: "POST",
        body: JSON.stringify({ username, email, password, full_name: fullName, portal: "lms" }),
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
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/password-reset/confirm/", {
      method: "POST",
      body: JSON.stringify({ email, otp, new_password: password }),
    });
    setBusy(false);
    if (res.ok) {
      setStatusMsg("Password updated. Please sign in.");
      setMode("login");
    } else {
      setErrorMsg(extractAuthError(res.data, "Invalid reset code or weak password."));
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={close}
      title={
        isBlogPortal
          ? "Continue Reading on My Blog"
          : mode === "login"
          ? "Sign In to Learn with Sandwip"
          : mode === "register"
          ? "Create Your LMS Learner Account"
          : mode === "verify_otp"
          ? "Verify 6-Digit OTP"
          : "Reset Password"
      }
    >
      {statusMsg && (
        <p className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {errorMsg}
        </p>
      )}

      {isBlogPortal ? (
        <form onSubmit={handleBlogReaderSubmit} className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">
            Enter your name (or username) and email address to unlock full articles, bookmarks, and comments on My Blog.
          </p>
          <GlossyInput
            label="Name or Username"
            value={blogReaderName}
            onChange={(e) => setBlogReaderName(e.target.value)}
            placeholder="e.g., Alex Reader"
            required
          />
          <GlossyInput
            label="Email Address"
            type="email"
            value={blogReaderEmail}
            onChange={(e) => setBlogReaderEmail(e.target.value)}
            placeholder="alex@example.com"
            required
          />
          {blogPasswordRequired && (
            <GlossyInput
              label="Account Password"
              type="password"
              value={blogReaderPassword}
              onChange={(e) => setBlogReaderPassword(e.target.value)}
              required
            />
          )}
          <GlossyButton type="submit" disabled={busy} className="w-full">
            {busy ? "Continuing..." : "Continue to My Blog"}
          </GlossyButton>
        </form>
      ) : (
      <>
      {mode === "login" && (
        <form onSubmit={handleLogin} className="space-y-4">
          <GlossyInput
            label="Email or Username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
          <GlossyInput
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <GlossyButton type="submit" disabled={busy} className="w-full">
            {busy ? "Signing In..." : "Sign In"}
          </GlossyButton>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--text-muted)]">
            <button type="button" onClick={() => switchMode("register")} className="hover:text-orange-400">
              Need an account? Sign Up
            </button>
            <button type="button" onClick={() => switchMode("forgot")} className="hover:text-orange-400">
              Forgot Password?
            </button>
          </div>
        </form>
      )}

      {mode === "register" && (
        <form onSubmit={handleRegister} className="space-y-3.5">
          <GlossyInput label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <GlossyInput label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <GlossyInput label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <GlossyInput
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <GlossyButton type="submit" disabled={busy} className="w-full">
            {busy ? "Sending OTP..." : "Register & Send OTP"}
          </GlossyButton>
          <button type="button" onClick={() => switchMode("login")} className="text-xs text-[var(--text-muted)] hover:text-orange-400">
            Already registered? Sign In
          </button>
        </form>
      )}

      {mode === "verify_otp" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <GlossyInput
            label="6-Digit Email Code"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            maxLength={6}
            placeholder="123456"
            required
          />
          <GlossyButton type="submit" disabled={busy} variant="emerald" className="w-full">
            {busy ? "Verifying..." : "Verify & Activate Account"}
          </GlossyButton>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleResendOtp()}
            className="text-xs font-medium text-[var(--text-muted)] hover:text-orange-400"
          >
            Didn&apos;t receive the email? Resend 6-digit OTP
          </button>
        </form>
      )}

      {mode === "forgot" && (
        <form onSubmit={handleForgot} className="space-y-4">
          <GlossyInput label="Registered Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <GlossyButton type="submit" disabled={busy} className="w-full">
            Send Reset OTP
          </GlossyButton>
        </form>
      )}

      {mode === "reset_confirm" && (
        <form onSubmit={handleResetConfirm} className="space-y-4">
          <GlossyInput label="6-Digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} required />
          <GlossyInput label="New Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <GlossyButton type="submit" disabled={busy} className="w-full">
            Update Password
          </GlossyButton>
        </form>
      )}
      </>
      )}
      {!isBlogPortal &&
        (mode === "login" || mode === "register") &&
        oauthConfig &&
        (oauthConfig.google_enabled || oauthConfig.facebook_enabled) && (
          <div className="mt-5 border-t border-[var(--glass-border)] pt-4">
            <p className="mb-3 text-center text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Or continue with
            </p>
            <div className="flex flex-col items-center gap-2.5">
              {oauthConfig.google_enabled && (
                <div ref={googleButtonRef} className="flex min-h-[42px] w-full justify-center" />
              )}
              {oauthConfig.facebook_enabled && (
                <GlossyButton
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={handleFacebookSignIn}
                  className="w-full max-w-[320px]"
                >
                  Continue with Facebook
                </GlossyButton>
              )}
            </div>
          </div>
        )}
    </BottomSheetModal>
  );
}
