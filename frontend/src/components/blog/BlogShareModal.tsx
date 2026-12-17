"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink, Link2, Mail, MessageCircle, Share2 } from "lucide-react";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";

export function BlogShareModal({
  open,
  onClose,
  title,
  shareUrl,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  shareUrl: string;
}) {
  const [copied, setCopied] = useState(false);

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(title);
  const encodedMessage = encodeURIComponent(`${title}\n${shareUrl}`);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback selection handled via read-only input focus
    }
  };

  const platforms = [
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodedMessage}`,
      badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:border-emerald-400",
      icon: <MessageCircle className="h-4 w-4" />,
    },
    {
      name: "Gmail",
      href: `https://mail.google.com/mail/?view=cm&fs=1&su=${encodedTitle}&body=${encodedMessage}`,
      badge: "bg-rose-500/15 text-rose-400 border-rose-500/30 hover:border-rose-400",
      icon: <Mail className="h-4 w-4" />,
    },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      badge: "bg-blue-500/15 text-blue-400 border-blue-500/30 hover:border-blue-400",
      icon: <Share2 className="h-4 w-4" />,
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      badge: "bg-sky-500/15 text-sky-400 border-sky-500/30 hover:border-sky-400",
      icon: <ExternalLink className="h-4 w-4" />,
    },
    {
      name: "X / Twitter",
      href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
      badge: "bg-slate-500/15 text-[var(--text-heading)] border-[var(--border-subtle)] hover:border-orange-400",
      icon: <Share2 className="h-4 w-4" />,
    },
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
      badge: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30 hover:border-cyan-400",
      icon: <Share2 className="h-4 w-4" />,
    },
  ];

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Share Article" maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Link2 className="h-3.5 w-3.5 text-orange-400" />
            Copy article link to share anywhere
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="glossy-field min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-prose)]"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-pink-500 px-3 text-xs font-semibold text-white transition hover:opacity-95"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied!" : "Copy"}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-xs font-semibold text-[var(--text-heading)]">Or share directly via:</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {platforms.map((platform) => (
              <a
                key={platform.name}
                href={platform.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${platform.badge}`}
              >
                {platform.icon}
                <span>{platform.name}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </BottomSheetModal>
  );
}
