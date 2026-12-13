"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Camera, KeyRound, Star, User as UserIcon } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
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
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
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
      setErrorMsg("Unable to save profile updates.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setErrorMsg("");
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/change-password/", {
      method: "POST",
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    if (res.ok) {
      setOldPassword("");
      setNewPassword("");
      setMessage(res.data.detail || "Password updated successfully.");
    } else {
      setErrorMsg(res.data.detail || "Current password wrong or new password invalid.");
    }
  };

  if (checked && !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4">
        <GlassCard className="w-full space-y-4 text-center">
          <h1 className="text-xl font-bold text-white">Sign In Required</h1>
          <p className="text-sm text-slate-300">Authenticate with your email account to edit your personal profile.</p>
          <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Open Sign In</GlossyButton>
        </GlassCard>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">Personal Profile & Activity</h1>
        <div className="flex gap-2">
          <Link href="/lms/my-progress">
            <GlossyButton variant="emerald">My LMS Progress</GlossyButton>
          </Link>
          <Link href="/">
            <GlossyButton variant="secondary">Back to Portfolio</GlossyButton>
          </Link>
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
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 border-b border-white/10 pb-4">
            {user?.profile?.profile_picture ? (
              <img
                src={user.profile.profile_picture}
                alt={user.username}
                className="h-16 w-16 rounded-full border border-orange-400/40 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-500/20">
                <UserIcon className="h-7 w-7 text-orange-400" />
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold hover:border-orange-400">
              <Camera className="h-4 w-4 text-orange-400" />
              <span>{avatarFile ? avatarFile.name : "Upload Profile Picture"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <GlossyInput label="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <GlossyInput label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            <GlossyInput label="Contact Number" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
            <GlossyInput label="Profession" value={profession} onChange={(e) => setProfession(e.target.value)} />
            <GlossyInput label="Organization" value={organization} onChange={(e) => setOrganization(e.target.value)} />
            <GlossyInput label="Highest Degree" value={highestDegree} onChange={(e) => setHighestDegree(e.target.value)} />
            <GlossyInput label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
            <GlossyInput label="Interest Field" value={interestField} onChange={(e) => setInterestField(e.target.value)} />
          </div>
          <GlossyTextarea label="Bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          <GlossyButton type="submit">Save Profile Changes</GlossyButton>
        </form>
      </GlassCard>

      <div className="grid gap-6 md:grid-cols-2">
        <GlassCard className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <KeyRound className="h-4 w-4 text-orange-400" /> Change Password
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <GlossyInput label="Current Password" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
            <GlossyInput label="New Password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <GlossyButton type="submit" variant="secondary" className="w-full">
              Update Password
            </GlossyButton>
          </form>
        </GlassCard>

        <GlassCard className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Calendar className="h-4 w-4 text-emerald-400" /> My Bookings & Reviews
          </h2>
          <div className="space-y-2 text-xs">
            {(activity?.bookings || []).map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-white/10 p-2.5">
                <div>
                  <p className="font-semibold text-white">{b.service_title}</p>
                  <p className="text-slate-400">{b.date_from} ({b.time_from.slice(0, 5)} – {b.time_to.slice(0, 5)})</p>
                </div>
                <span className="rounded-full bg-white/10 px-2 py-0.5 uppercase">{b.status}</span>
              </div>
            ))}
            {(activity?.reviews || []).map((r) => (
              <div key={r.id} className="rounded-xl border border-white/10 p-2.5">
                <p className="flex items-center gap-1 font-semibold text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-current" /> {r.rating}/5 • {r.is_approved ? "Approved" : "Pending"}
                </p>
                <p className="mt-1 text-slate-300">{r.comment}</p>
              </div>
            ))}
            {(!activity || (activity.bookings.length === 0 && activity.reviews.length === 0)) && (
              <p className="text-slate-400">No submitted bookings or reviews yet.</p>
            )}
          </div>
        </GlassCard>
      </div>
    </main>
  );
}
