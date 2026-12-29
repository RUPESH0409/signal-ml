"use client";

import type { CatalogVideo, DifficultyLevel, UserProfile } from "./types";

export const STORAGE_KEY = "signalml_profile_v1";
const PROFILE_EVENT = "signalml:profile-updated";

export function createDefaultProfile(): UserProfile {
  return {
    version: 1,
    watched: {},
    bookmarks: [],
    mutedChannels: [],
    notes: {},
    libraryRead: [],
    libraryBookmarks: [],
    skillLevel: "all",
    showCreatorThumbnails: false,
    theme: "dark",
    topicAffinity: {},
    trackAffinity: {},
    updatedAt: new Date().toISOString(),
  };
}

export function loadProfile(): UserProfile {
  if (typeof window === "undefined") {
    return createDefaultProfile();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return normalizeProfile(parsed);
  } catch {
    return createDefaultProfile();
  }
}

export function normalizeProfile(parsed: Partial<UserProfile>): UserProfile {
  const base = createDefaultProfile();
  const skill = parsed.skillLevel;
  const validSkill: DifficultyLevel | "all" =
    skill === "foundations" || skill === "intermediate" || skill === "research" || skill === "all"
      ? skill
      : "all";
  return {
    version: 1,
    watched: parsed.watched && typeof parsed.watched === "object" ? parsed.watched : base.watched,
    bookmarks: Array.isArray(parsed.bookmarks)
      ? Array.from(new Set(parsed.bookmarks.filter((v): v is string => typeof v === "string")))
      : [],
    mutedChannels: Array.isArray(parsed.mutedChannels)
      ? Array.from(new Set(parsed.mutedChannels.filter((v): v is string => typeof v === "string")))
      : [],
    notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
    libraryRead: Array.isArray(parsed.libraryRead)
      ? Array.from(new Set(parsed.libraryRead.filter((v): v is string => typeof v === "string")))
      : [],
    libraryBookmarks: Array.isArray(parsed.libraryBookmarks)
      ? Array.from(new Set(parsed.libraryBookmarks.filter((v): v is string => typeof v === "string")))
      : [],
    skillLevel: validSkill,
    showCreatorThumbnails: Boolean(parsed.showCreatorThumbnails),
    theme: parsed.theme === "light" ? "light" : "dark",
    topicAffinity:
      parsed.topicAffinity && typeof parsed.topicAffinity === "object"
        ? parsed.topicAffinity
        : {},
    trackAffinity:
      parsed.trackAffinity && typeof parsed.trackAffinity === "object"
        ? parsed.trackAffinity
        : {},
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : base.updatedAt,
  };
}

export function saveProfile(profile: UserProfile): UserProfile {
  const next: UserProfile = {
    ...profile,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      document.documentElement.classList.toggle("light", next.theme === "light");
      document.documentElement.classList.toggle("dark", next.theme !== "light");
      window.dispatchEvent(new CustomEvent(PROFILE_EVENT, { detail: next }));
    } catch {
      // Ignore quota errors cleanly
    }
  }
  return next;
}

export function subscribeProfile(callback: (profile: UserProfile) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (event: Event) => {
    const custom = event as CustomEvent<UserProfile>;
    callback(custom.detail ?? loadProfile());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback(loadProfile());
  };
  window.addEventListener(PROFILE_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PROFILE_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

function adjustAffinity(
  profile: UserProfile,
  video: CatalogVideo | undefined,
  delta: number,
): { topicAffinity: Record<string, number>; trackAffinity: Record<string, number> } {
  const topicAffinity = { ...profile.topicAffinity };
  const trackAffinity = { ...profile.trackAffinity };
  if (!video) return { topicAffinity, trackAffinity };

  for (const topic of video.subtopics) {
    const nextVal = Math.max(0, Number(((topicAffinity[topic] ?? 0) + delta).toFixed(2)));
    if (nextVal === 0) delete topicAffinity[topic];
    else topicAffinity[topic] = nextVal;
  }
  const nextTrack = Math.max(0, Number(((trackAffinity[video.track_id] ?? 0) + delta).toFixed(2)));
  if (nextTrack === 0) delete trackAffinity[video.track_id];
  else trackAffinity[video.track_id] = nextTrack;
  return { topicAffinity, trackAffinity };
}

export function toggleBookmark(profile: UserProfile, video: CatalogVideo): UserProfile {
  const exists = profile.bookmarks.includes(video.video_id);
  const bookmarks = exists
    ? profile.bookmarks.filter((id) => id !== video.video_id)
    : [...profile.bookmarks, video.video_id];
  const affinity = adjustAffinity(profile, video, exists ? -1.5 : 1.5);
  return saveProfile({ ...profile, bookmarks, ...affinity });
}

export function toggleWatched(profile: UserProfile, video: CatalogVideo): UserProfile {
  const prev = profile.watched[video.video_id];
  const completed = !(prev?.completed ?? false);
  const watched = {
    ...profile.watched,
    [video.video_id]: {
      completed,
      lastTimestampSec: prev?.lastTimestampSec ?? 0,
      updatedAt: new Date().toISOString(),
    },
  };
  const affinity = adjustAffinity(profile, video, completed ? 2.5 : -2.5);
  return saveProfile({ ...profile, watched, ...affinity });
}

export function recordWatchTimestamp(
  profile: UserProfile,
  videoId: string,
  timestampSec: number,
): UserProfile {
  const prev = profile.watched[videoId];
  return saveProfile({
    ...profile,
    watched: {
      ...profile.watched,
      [videoId]: {
        completed: prev?.completed ?? false,
        lastTimestampSec: Math.max(0, Math.floor(timestampSec)),
        updatedAt: new Date().toISOString(),
      },
    },
  });
}

export function toggleMuteChannel(profile: UserProfile, channel: string): UserProfile {
  const exists = profile.mutedChannels.includes(channel);
  const mutedChannels = exists
    ? profile.mutedChannels.filter((c) => c !== channel)
    : [...profile.mutedChannels, channel];
  return saveProfile({ ...profile, mutedChannels });
}

export function saveVideoNote(profile: UserProfile, videoId: string, text: string): UserProfile {
  const notes = { ...profile.notes };
  if (text.trim().length === 0) delete notes[videoId];
  else notes[videoId] = text;
  return saveProfile({ ...profile, notes });
}

export function toggleLibraryRead(profile: UserProfile, itemId: string): UserProfile {
  const list = profile.libraryRead ?? [];
  const exists = list.includes(itemId);
  const libraryRead = exists ? list.filter((id) => id !== itemId) : [...list, itemId];
  return saveProfile({ ...profile, libraryRead });
}

export function toggleLibraryBookmark(profile: UserProfile, itemId: string): UserProfile {
  const list = profile.libraryBookmarks ?? [];
  const exists = list.includes(itemId);
  const libraryBookmarks = exists ? list.filter((id) => id !== itemId) : [...list, itemId];
  return saveProfile({ ...profile, libraryBookmarks });
}

export function validateImportedProfileJson(raw: string): UserProfile {
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Backup file must be a JSON object.");
  }
  return normalizeProfile(parsed as Partial<UserProfile>);
}

export function mergeProfiles(current: UserProfile, incoming: UserProfile): UserProfile {
  const watched = { ...current.watched };
  for (const [vid, entry] of Object.entries(incoming.watched)) {
    const prev = watched[vid];
    if (!prev || entry.updatedAt > prev.updatedAt) {
      watched[vid] = entry;
    }
  }
  const notes = { ...current.notes, ...incoming.notes };
  const topicAffinity = { ...current.topicAffinity };
  for (const [k, v] of Object.entries(incoming.topicAffinity)) {
    topicAffinity[k] = Math.max(topicAffinity[k] ?? 0, v);
  }
  const trackAffinity = { ...current.trackAffinity };
  for (const [k, v] of Object.entries(incoming.trackAffinity)) {
    trackAffinity[k] = Math.max(trackAffinity[k] ?? 0, v);
  }
  return saveProfile({
    ...current,
    watched,
    notes,
    topicAffinity,
    trackAffinity,
    bookmarks: Array.from(new Set([...current.bookmarks, ...incoming.bookmarks])),
    mutedChannels: Array.from(new Set([...current.mutedChannels, ...incoming.mutedChannels])),
    skillLevel: incoming.skillLevel !== "all" ? incoming.skillLevel : current.skillLevel,
    theme: incoming.theme,
    showCreatorThumbnails: incoming.showCreatorThumbnails,
  });
}
