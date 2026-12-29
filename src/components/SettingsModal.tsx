"use client";

import { X } from "lucide-react";
import { toggleMuteChannel } from "@/lib/storage";
import type { DifficultyLevel } from "@/lib/types";
import { useProfile } from "./ProfileProvider";

const SKILL_OPTIONS: Array<{ value: DifficultyLevel | "all"; label: string }> = [
  { value: "all", label: "All Levels" },
  { value: "foundations", label: "Foundations" },
  { value: "intermediate", label: "Intermediate" },
  { value: "research", label: "Research" },
];

export function SettingsModal() {
  const { profile, updateProfile, settingsOpen, setSettingsOpen } = useProfile();
  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-md border p-5 space-y-5"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Preferences</h2>
            <p className="mt-0.5 text-[11px] font-mono" style={{ color: "var(--fg-subtle)" }}>
              Stored locally in browser localStorage. Zero accounts, zero cookies.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--fg-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thumbnail toggle (anti-clickbait default OFF) */}
        <div
          className="flex items-start justify-between gap-4 border-t pt-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-xs font-medium">Compare original creator thumbnails</div>
            <p className="mt-1 text-[11px]" style={{ color: "var(--fg-muted)" }}>
              Off by default. SignalML renders YouTube&apos;s auto-generated 50%-mark middle
              frame (<code className="font-mono">2.jpg</code>) to strip clickbait overlays.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.showCreatorThumbnails}
            onClick={() =>
              updateProfile({
                ...profile,
                showCreatorThumbnails: !profile.showCreatorThumbnails,
              })
            }
            className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors"
            style={{
              backgroundColor: profile.showCreatorThumbnails
                ? "var(--fg)"
                : "var(--surface-2)",
              borderColor: "var(--border-strong)",
            }}
          >
            <span
              className="inline-block h-3.5 w-3.5 transform rounded-full transition-transform"
              style={{
                backgroundColor: profile.showCreatorThumbnails ? "var(--bg)" : "var(--fg-muted)",
                transform: profile.showCreatorThumbnails ? "translateX(18px)" : "translateX(2px)",
              }}
            />
          </button>
        </div>

        {/* Skill level for For You */}
        <div className="border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <div className="text-xs font-medium mb-2">Target skill level (For You ranking)</div>
          <div className="grid grid-cols-4 gap-1.5">
            {SKILL_OPTIONS.map((opt) => {
              const active = profile.skillLevel === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateProfile({ ...profile, skillLevel: opt.value })}
                  className="rounded border px-2 py-1.5 text-[11px] font-medium transition-colors"
                  style={{
                    borderColor: active ? "var(--fg)" : "var(--border)",
                    backgroundColor: active ? "var(--fg)" : "var(--surface-2)",
                    color: active ? "var(--bg)" : "var(--fg-muted)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Muted channels */}
        <div className="border-t pt-4" style={{ borderColor: "var(--border)" }}>
          <div className="text-xs font-medium mb-2">
            Muted channels ({profile.mutedChannels.length})
          </div>
          {profile.mutedChannels.length === 0 ? (
            <p className="text-[11px]" style={{ color: "var(--fg-subtle)" }}>
              No channels muted. Use &ldquo;Mute channel&rdquo; on any video page to hide it from discovery.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {profile.mutedChannels.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => updateProfile(toggleMuteChannel(profile, ch))}
                  className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-mono"
                  style={{
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--surface-2)",
                    color: "var(--fg)",
                  }}
                >
                  {ch}
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
