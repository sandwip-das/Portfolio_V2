"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Calendar, Camera, Eye, EyeOff, KeyRound, Star, User as UserIcon } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { apiRequest, formatApiError } from "@/lib/clientApi";
import { resolvePortalLandingPath } from "@/lib/branding";
import type { UserDTO } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

interface MyActivityPayload {
  bookings: Array<{
    id: number;
    service_title: string;
    date_from: string;
    date_to: string;
    time_from: string;
    time_to: string;
    status: string;
  }>;
  reviews: Array<{
    id: number;
    rating: number;
    comment: string;
    is_approved: boolean;
  }>;
}

export default function UserProfilePage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [profession, setProfession] = useState("");
  const [organization, setOrganization] = useState("");
  const [interestField, setInterestField] = useState("");
  const [highestDegree, setHighestDegree] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [activity, setActivity] = useState<MyActivityPayload | null>(null);

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || "");
      setLastName(user.last_name || "");
      setContactNumber(user.profile?.contact_number || "");
      setProfession(user.profile?.profession || "");
      setOrganization(user.profile?.organization || "");
      setInterestField(user.profile?.interest_field || "");
      setHighestDegree(user.profile?.highest_degree || "");
      setLocation(user.profile?.location || "");
      setBio(user.profile?.bio || "");
      void apiRequest<MyActivityPayload>("/api/v1/core/my-activity/").then((res) => {
        if (res.ok) setActivity(res.data);
      });
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setErrorMsg("");

    const profileObj = {
      contact_number: contactNumber,
      profession,
      organization,
      interest_field: interestField,
      highest_degree: highestDegree,
      location,
      bio,
    };

    let res: { ok: boolean; data: UserDTO };
    if (avatarFile) {
      const fd = new FormData();
      fd.append("first_name", firstName);
      fd.append("last_name", lastName);
      fd.append("profile", JSON.stringify(profileObj));
      fd.append("profile_picture", avatarFile);
      res = await apiRequest<UserDTO>("/api/v1/auth/me/", { method: "PATCH", body: fd });
    } else {
      res = await apiRequest<UserDTO>("/api/v1/auth/me/", {
        method: "PATCH",
        body: JSON.stringify({ first_name: firstName, last_name: lastName, profile: profileObj }),
      });
    }

    if (res.ok) {
      dispatch(setUser(res.data));
      setAvatarFile(null);
      setMessage("Profile updated successfully.");
    } else {
      setErrorMsg(formatApiError(res.data, "Unable to save profile updates."));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setErrorMsg("");
    if (newPassword !== confirmPassword) {
      setErrorMsg("New password and confirmation password do not match.");
      return;
    }
    if (newPassword === oldPassword) {
      setErrorMsg("New password must be different from your current password.");
      return;
    }
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/change-password/", {
      method: "POST",
      body: JSON.stringify({
        old_password: oldPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      }),
    });
    if (res.ok) {
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowOldPw(false);
      setShowNewPw(false);
      setShowConfirmPw(false);
      setMessage(res.data.detail || "Password updated successfully.");
    } else {
      setErrorMsg(formatApiError(res.data, "Current password wrong or new password invalid."));
    }
  };

  useEffect(() => {
    if (!cropSrc) return;
    const img = new window.Image();
    img.onload = () => {
      cropImgRef.current = img;
      const canvas = cropCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const size = 256;
      ctx.clearRect(0, 0, size, size);
      const baseScale = Math.max(size / img.width, size / img.height) * cropZoom;
      const drawW = img.width * baseScale;
      const drawH = img.height * baseScale;
      const dx = (size - drawW) / 2 + (cropOffsetX / 100) * (drawW / 2);
      const dy = (size - drawH) / 2 + (cropOffsetY / 100) * (drawH / 2);
      ctx.drawImage(img, dx, dy, drawW, drawH);
    };
    img.src = cropSrc;
  }, [cropSrc, cropZoom, cropOffsetX, cropOffsetY]);

  const handleApplyCrop = () => {
    const canvas = cropCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setAvatarFile(new File([blob], "avatar-cropped.jpg", { type: "image/jpeg" }));
        setCropSrc(null);
      },
      "image/jpeg",
      0.92
    );
  };

  if (!checked) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg items-center justify-center px-[47px] sm:px-[63px] lg:px-[79px]">
        <GlassCard className="w-full text-center text-sm text-[var(--text-muted)]">Loading your profile...</GlassCard>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-[47px] sm:px-[63px] lg:px-[79px]">
        <GlassCard className="w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-[var(--text-heading)]">Sign In Required</h1>
          <p className="text-sm text-[var(--text-prose)]">Authenticate with your email account to edit your personal profile.</p>
          <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Open Sign In</GlossyButton>
        </GlassCard>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1680px] space-y-5 px-[47px] py-5 sm:px-[63px] lg:px-[79px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[var(--text-heading)]">Personal Profile &amp; Activity</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/lms/my-progress">
            <GlossyButton variant="emerald">Learner Dashboard</GlossyButton>
          </Link>
          <GlossyButton
            type="button"
            variant="danger"
            onClick={async () => {
              const target = !user.has_lms_access && user.has_blog_access
                ? resolvePortalLandingPath("blog")
                : resolvePortalLandingPath("lms");
              await apiRequest("/api/v1/auth/logout/", { method: "POST" });
              dispatch(setUser(null));
              window.location.assign(target);
            }}
          >
            Sign Out
          </GlossyButton>
        </div>
      </div>

      {message && (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
          {message}
        </p>
      )}
      {errorMsg && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm text-rose-300">
          {errorMsg}
        </p>
      )}

      <GlassCard>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
            {user?.profile?.profile_picture ? (
              <img
                src={user.profile.profile_picture}
                alt={user.username}
                className="h-16 w-16 rounded-full border border-orange-500/50 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-500/20">
                <UserIcon className="h-7 w-7 text-[var(--accent-orange)]" />
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-heading)] hover:border-orange-500">
              <Camera className="h-4 w-4 text-[var(--accent-orange)]" />
              <span>{avatarFile ? avatarFile.name : "Upload Profile Picture"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    setCropZoom(1);
                    setCropOffsetX(0);
                    setCropOffsetY(0);
                    setCropSrc(typeof reader.result === "string" ? reader.result : null);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <GlossyInput label="First Name" placeholder="Enter first name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <GlossyInput label="Last Name" placeholder="Enter last name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            <GlossyInput label="Contact Number" placeholder="+880 1XXX-XXXXXX" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
            <GlossyInput label="Profession" placeholder="e.g., Data Scientist / Researcher" value={profession} onChange={(e) => setProfession(e.target.value)} />
            <GlossyInput label="Organization" placeholder="University or company name" value={organization} onChange={(e) => setOrganization(e.target.value)} />
            <GlossyInput label="Highest Degree" placeholder="e.g., MSc in Physics" value={highestDegree} onChange={(e) => setHighestDegree(e.target.value)} />
            <GlossyInput label="Location" placeholder="City, Country" value={location} onChange={(e) => setLocation(e.target.value)} />
            <GlossyInput label="Interest Field" placeholder="e.g., Machine Learning, Physics" value={interestField} onChange={(e) => setInterestField(e.target.value)} />
          </div>
          <GlossyTextarea label="Bio" rows={3} placeholder="Write a short bio about yourself..." value={bio} onChange={(e) => setBio(e.target.value)} />
          <GlossyButton type="submit">Save Profile Changes</GlossyButton>
        </form>
      </GlassCard>

      <div className="grid gap-4 md:grid-cols-2">
        <GlassCard className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-heading)]">
            <KeyRound className="h-4 w-4 text-[var(--accent-orange)]" /> Change Password
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-2.5">
            <div className="relative">
              <GlossyInput
                label="Current / Existing Password"
                type={showOldPw ? "text" : "password"}
                placeholder="Enter existing password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                className="pr-9"
              />
              <button
                type="button"
                aria-label={showOldPw ? "Hide current password" : "Show current password"}
                onClick={() => setShowOldPw((v) => !v)}
                className="absolute right-2.5 bottom-2.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              >
                {showOldPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <GlossyInput
                label="New Password"
                type={showNewPw ? "text" : "password"}
                placeholder="Enter new password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="pr-9"
              />
              <button
                type="button"
                aria-label={showNewPw ? "Hide new password" : "Show new password"}
                onClick={() => setShowNewPw((v) => !v)}
                className="absolute right-2.5 bottom-2.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              >
                {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <GlossyInput
                label="Confirm New Password"
                type={showConfirmPw ? "text" : "password"}
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="pr-9"
              />
              <button
                type="button"
                aria-label={showConfirmPw ? "Hide confirm password" : "Show confirm password"}
                onClick={() => setShowConfirmPw((v) => !v)}
                className="absolute right-2.5 bottom-2.5 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              >
                {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <GlossyButton type="submit" variant="secondary" className="w-full">
              Update Password
            </GlossyButton>
          </form>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-heading)]">
            <Calendar className="h-4 w-4 text-[var(--accent-emerald)]" /> My Bookings &amp; Reviews
          </h2>
          <div className="space-y-2 text-xs">
            {(activity?.bookings || []).map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
                <div>
                  <p className="font-semibold text-[var(--text-heading)]">{b.service_title}</p>
                  <p className="text-[var(--text-muted)]">{b.date_from} ({b.time_from.slice(0, 5)} – {b.time_to.slice(0, 5)})</p>
                </div>
                <span className="rounded-full bg-[var(--surface-card)] px-2 py-0.5 font-semibold uppercase text-[var(--text-heading)]">{b.status}</span>
              </div>
            ))}
            {(activity?.reviews || []).map((r) => (
              <div key={r.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
                <p className="flex items-center gap-1 font-semibold text-[var(--accent-indigo)]">
                  <Star className="h-3.5 w-3.5 fill-current" /> {r.rating}/5 • {r.is_approved ? "Approved" : "Pending"}
                </p>
                <p className="mt-1 text-[var(--text-prose)]">{r.comment}</p>
              </div>
            ))}
            {(!activity || (activity.bookings.length === 0 && activity.reviews.length === 0)) && (
              <p className="text-[var(--text-muted)]">No submitted bookings or reviews yet.</p>
            )}
          </div>
        </GlassCard>
      </div>

      <BottomSheetModal open={Boolean(cropSrc)} onClose={() => setCropSrc(null)} title="Crop Profile Avatar">
        <div className="space-y-3">
          <div className="flex justify-center">
            <canvas
              ref={cropCanvasRef}
              width={256}
              height={256}
              className="h-52 w-52 rounded-full border-2 border-orange-500/50 bg-[var(--surface-subtle)] object-cover"
            />
          </div>
          <div className="space-y-2 text-xs text-[var(--text-prose)]">
            <label className="block">
              Zoom ({cropZoom.toFixed(2)}x)
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.05"
                value={cropZoom}
                onChange={(e) => setCropZoom(Number(e.target.value))}
                className="w-full accent-orange-500"
              />
            </label>
            <label className="block">
              Horizontal Position
              <input
                type="range"
                min="-100"
                max="100"
                value={cropOffsetX}
                onChange={(e) => setCropOffsetX(Number(e.target.value))}
                className="w-full accent-orange-500"
              />
            </label>
            <label className="block">
              Vertical Position
              <input
                type="range"
                min="-100"
                max="100"
                value={cropOffsetY}
                onChange={(e) => setCropOffsetY(Number(e.target.value))}
                className="w-full accent-orange-500"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <GlossyButton type="button" variant="secondary" onClick={() => setCropSrc(null)}>
              Cancel
            </GlossyButton>
            <GlossyButton type="button" variant="emerald" onClick={handleApplyCrop}>
              Apply Crop
            </GlossyButton>
          </div>
        </div>
      </BottomSheetModal>
    </main>
  );
}
