"use client";

import React, { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import {
  createDefaultProfile,
  loadProfile,
  saveProfile,
  subscribeProfile,
} from "@/lib/storage";
import type { UserProfile } from "@/lib/types";

const SERVER_SNAPSHOT: UserProfile = createDefaultProfile();
let cachedRaw = "";
let cachedSnapshot: UserProfile = SERVER_SNAPSHOT;

function getClientSnapshot(): UserProfile {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem("signalml_profile_v1") ?? "";
    if (raw === cachedRaw && cachedSnapshot !== SERVER_SNAPSHOT) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadProfile();
    return cachedSnapshot;
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function getServerSnapshot(): UserProfile {
  return SERVER_SNAPSHOT;
}

interface ProfileContextValue {
  profile: UserProfile;
  updateProfile: (next: UserProfile) => void;
  toggleTheme: () => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  syncOpen: boolean;
  setSyncOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  closeAllModals: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const profile = useSyncExternalStore(
    subscribeProfile,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const updateProfile = useCallback((next: UserProfile) => {
    cachedRaw = JSON.stringify({ ...next, version: 1, updatedAt: next.updatedAt });
    cachedSnapshot = next;
    saveProfile(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getClientSnapshot();
    const nextTheme = current.theme === "light" ? "dark" : "light";
    saveProfile({ ...current, theme: nextTheme });
  }, []);

  const closeAllModals = useCallback(() => {
    setSettingsOpen(false);
    setSyncOpen(false);
    setShortcutsOpen(false);
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      updateProfile,
      toggleTheme,
      settingsOpen,
      setSettingsOpen,
      syncOpen,
      setSyncOpen,
      shortcutsOpen,
      setShortcutsOpen,
      closeAllModals,
    }),
    [
      profile,
      updateProfile,
      toggleTheme,
      settingsOpen,
      syncOpen,
      shortcutsOpen,
      closeAllModals,
    ],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error("useProfile must be used inside ProfileProvider");
  }
  return ctx;
}
