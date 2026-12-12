"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import type { CoursePricing, CourseSummary } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

interface CartPayload {
  items: Array<{ id: number; course: CourseSummary; pricing: CoursePricing }>;
  count: number;
  currency: string;
  subtotal: string;
  total_discount: string;
  final_payable_total: string;
  detail?: string;
}

export default function LMSCartCheckoutPage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);

  const [cart, setCart] = useState<CartPayload | null>(null);
  const [promoCode, setPromoCode] = useState("");
  const [accessCodes, setAccessCodes] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState("");
  const [errMsg, setErrMsg] = useState("");

  const loadCart = async () => {
    const res = await apiRequest<CartPayload>("/api/v1/lms/cart/");
    if (res.ok) {
      setCart(res.data);
      dispatch(setCounts({ cartCount: res.data.count }));
    }
  };

  useEffect(() => {
    if (user) void loadCart();
  }, [user]);

  const handleRemove = async (courseId: number) => {
    const res = await apiRequest<CartPayload>(`/api/v1/lms/cart/remove/${courseId}/`, { method: "DELETE" });
    if (res.ok) {
      setCart(res.data);
      dispatch(setCounts({ cartCount: res.data.count }));
    }
  };

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");
    setNotice("");
    const res = await apiRequest<CartPayload>("/api/v1/lms/cart/apply-promo/", {
      method: "POST",
      body: JSON.stringify({ code: promoCode }),
    });
    if (res.ok) {
      setCart(res.data);
      setNotice(res.data.detail || "Promo code applied!");
    } else {
      setErrMsg((res.data as { detail?: string }).detail || "Invalid promo code.");
    }
  };

  const handleRedeemAccessCode = async (courseId: number) => {
    const rawCode = accessCodes[courseId] || "";
    setErrMsg("");
    setNotice("");
    const res = await apiRequest<{ detail?: string }>("/api/v1/lms/checkout/redeem/", {
      method: "POST",
      body: JSON.stringify({ course_id: courseId, access_code: rawCode }),
    });
    if (res.ok) {
      setNotice(res.data.detail || "Course unlocked!");
      await loadCart();
    } else {
      setErrMsg(res.data.detail || "Invalid access code.");
    }
  };

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={null} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--text-heading)]">
            <ShoppingBag className="h-6 w-6 text-orange-400" /> Course Cart & Promo Checkout
          </h1>
          <Link href="/lms">
            <GlossyButton variant="secondary">Continue Browsing</GlossyButton>
          </Link>
        </div>

        {notice && <p className="rounded-xl bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-400">{notice}</p>}
        {errMsg && <p className="rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-400">{errMsg}</p>}

        {checked && !user ? (
          <GlassCard className="space-y-4 text-center">
            <p className="text-sm text-[var(--text-muted)]">Sign in with your email to manage your Course Cart, apply Promo Codes, and unlock paid courses.</p>
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Sign In with Email</GlossyButton>
          </GlassCard>
        ) : !cart || cart.items.length === 0 ? (
          <GlassCard className="text-center text-sm text-[var(--text-muted)]">
            Your Cart is empty. Add a Paid or Hybrid course to apply Promo Codes or verify your Access Code.
          </GlassCard>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {cart.items.map(({ id, course, pricing }) => (
                <GlassCard key={id} className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-[var(--text-heading)]">{course.title}</h2>
                      <div className="mt-1 flex flex-wrap gap-3 text-xs">
                        <span className="text-[var(--text-muted)]">
                          Course Fee: {pricing.currency} {pricing.base_fee}
                        </span>
                        {pricing.promo_code && (
                          <span className="font-semibold text-emerald-400">
                            Promo {pricing.promo_code}: -{pricing.discount_percentage}% (-{pricing.currency} {pricing.discount_amount})
                          </span>
                        )}
                        <span className="font-bold text-orange-400">
                          Net Payable Fee: {pricing.currency} {pricing.final_fee}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(course.id)}
                      className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Access Code Checkout per Course */}
                  <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex-1 min-w-[200px]">
                      <GlossyInput
                        label="Admin Access Code"
                        placeholder="Enter unlock code"
                        value={accessCodes[course.id] || ""}
                        onChange={(e) => setAccessCodes({ ...accessCodes, [course.id]: e.target.value })}
                      />
                    </div>
                    <GlossyButton variant="emerald" onClick={() => handleRedeemAccessCode(course.id)}>
                      <KeyRound className="h-4 w-4" /> Unlock Paid Access
                    </GlossyButton>
                  </div>
                </GlassCard>
              ))}
            </div>

            <GlassCard className="h-fit space-y-5 lg:col-span-5">
              <h2 className="text-lg font-bold text-[var(--text-heading)]">Fee & Promo Summary</h2>

              <form onSubmit={handleApplyPromo} className="flex items-end gap-2">
                <div className="flex-1">
                  <GlossyInput
                    label="Promo Code"
                    placeholder="e.g. QUANTUM25"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                  />
                </div>
                <GlossyButton type="submit">
                  <Tag className="h-4 w-4" /> Apply
                </GlossyButton>
              </form>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-sm">
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Original Course Fees</span>
                  <span>{cart.currency} {cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Promo Discount</span>
                  <span>- {cart.currency} {cart.total_discount}</span>
                </div>
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-bold text-[var(--text-heading)]">
                  <span>Final Payable Total</span>
                  <span className="text-orange-400">{cart.currency} {cart.final_payable_total}</span>
                </div>
              </div>
            </GlassCard>
          </div>
        )}
      </main>
    </div>
  );
}
