"use client";

import React, { useState } from "react";
import { GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { apiRequest } from "@/lib/clientApi";
import type { UserDTO } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

type AuthMode = "login" | "register" | "verify_otp" | "forgot" | "reset_confirm";

export function AuthGateModal() {
  const dispatch = useAppDispatch();
  const open = useAppSelector((s) => s.auth.authModalOpen);

  const [mode, setMode] = useState<AuthMode>("login");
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

  const close = () => {
    setErrorMsg("");
    setStatusMsg("");
    dispatch(setAuthModalOpen(false));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    const res = await apiRequest<{ user?: UserDTO; detail?: string }>("/api/v1/auth/login/", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
    setBusy(false);
    if (res.ok && res.data.user) {
      dispatch(setUser(res.data.user));
      close();
    } else {
      setErrorMsg(res.data.detail || "Invalid credentials.");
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
        body: JSON.stringify({ username, email, password, full_name: fullName }),
      }
    );
    setBusy(false);
    if (res.ok && res.data.verification_token) {
      setVerificationToken(res.data.verification_token);
      setStatusMsg(`A 6-digit OTP was sent to ${email}.`);
      setMode("verify_otp");
    } else {
      setErrorMsg(res.data.detail || "Unable to register. Check email/password.");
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
      setErrorMsg(res.data.detail || "Invalid or expired OTP.");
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
      setErrorMsg(res.data.detail || "Invalid reset code or weak password.");
    }
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={close}
      title={
        mode === "login"
          ? "Sign In with Email"
          : mode === "register"
          ? "Create Your Account"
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
            <button type="button" onClick={() => setMode("register")} className="hover:text-orange-400">
              Need an account? Sign Up
            </button>
            <button type="button" onClick={() => setMode("forgot")} className="hover:text-orange-400">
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
          <button type="button" onClick={() => setMode("login")} className="text-xs text-[var(--text-muted)] hover:text-orange-400">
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
    </BottomSheetModal>
  );
}
