"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import type { UserDTO } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

export default function UserProfilePage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [profession, setProfession] = useState("");
  const [organization, setOrganization] = useState("");
  const [interestField, setInterestField] = useState("");
  const [highestDegree, setHighestDegree] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || "");
      setLastName(user.last_name || "");
      setProfession(user.profile?.profession || "");
      setOrganization(user.profile?.organization || "");
      setInterestField(user.profile?.interest_field || "");
      setHighestDegree(user.profile?.highest_degree || "");
      setLocation(user.profile?.location || "");
      setBio(user.profile?.bio || "");
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<UserDTO>("/api/v1/auth/me/", {
      method: "PATCH",
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        profile: {
          profession,
          organization,
          interest_field: interestField,
          highest_degree: highestDegree,
          location,
          bio,
        },
      }),
    });
    if (res.ok) {
      dispatch(setUser(res.data));
      setMessage("Profile saved successfully.");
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
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Personal Profile</h1>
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

      <GlassCard>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <GlossyInput label="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <GlossyInput label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            <GlossyInput label="Profession" value={profession} onChange={(e) => setProfession(e.target.value)} />
            <GlossyInput label="Organization" value={organization} onChange={(e) => setOrganization(e.target.value)} />
            <GlossyInput label="Highest Degree" value={highestDegree} onChange={(e) => setHighestDegree(e.target.value)} />
            <GlossyInput label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <GlossyInput label="Interest Field" value={interestField} onChange={(e) => setInterestField(e.target.value)} />
          <GlossyTextarea label="Bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
          <GlossyButton type="submit">Save Profile Changes</GlossyButton>
        </form>
      </GlassCard>
    </main>
  );
}
