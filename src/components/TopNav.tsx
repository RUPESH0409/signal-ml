"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  BookOpen,
  Database,
  Download,
  Keyboard,
  Map,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import { useProfile } from "./ProfileProvider";

export function TopNav() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const {
    profile,
    toggleTheme,
    setSettingsOpen,
    setSyncOpen,
    setShortcutsOpen,
    closeAllModals,
  } = useProfile();

  // Global navigation & modal shortcuts (capture phase so Escape reliably blurs <input type="search">)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        e.preventDefault();
        closeAllModals();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return;
      }
      if (inEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === "r") {
        e.preventDefault();
        router.push("/roadmap/");
      } else if (e.key === "f" && pathname !== "/") {
        e.preventDefault();
        router.push("/?sort=for_you");
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [closeAllModals, pathname, router, setShortcutsOpen]);

  const isHome = pathname === "/";
  const isRoadmap = pathname.startsWith("/roadmap");
  const isLibrary = pathname.startsWith("/library");
  const isData = pathname.startsWith("/data");

  return (
    <header
      className="sticky top-0 z-40 h-12 w-full border-b"
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-5 min-w-0">
          <Link
            href="/"
            prefetch={false}
            className="flex items-center gap-2 text-sm font-semibold tracking-tight whitespace-nowrap"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: "var(--fg)" }}
              aria-hidden
            />
            <span>SignalML</span>
          </Link>

          <nav className="flex items-center gap-1 text-xs font-medium">
            <Link
              href="/"
              prefetch={false}
              onClick={() => {
                if (pathname === "/") {
                  window.history.replaceState(window.history.state, "", "/");
                  window.dispatchEvent(new Event("signalml:url-changed"));
                }
              }}
              className="rounded px-2.5 py-1.5 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isHome ? "var(--surface-2)" : "transparent",
                color: isHome ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              Discover
            </Link>
            <Link
              href="/?sort=for_you"
              prefetch={false}
              onClick={() => {
                if (pathname === "/") {
                  window.history.replaceState(window.history.state, "", "/?sort=for_you");
                  window.dispatchEvent(new Event("signalml:url-changed"));
                }
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 transition-colors whitespace-nowrap hover:opacity-100"
              style={{ color: "var(--fg-muted)" }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              For You
            </Link>
            <Link
              href="/roadmap/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isRoadmap ? "var(--surface-2)" : "transparent",
                color: isRoadmap ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              <Map className="h-3.5 w-3.5" />
              Roadmap
            </Link>
            <Link
              href="/library/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isLibrary ? "var(--surface-2)" : "transparent",
                color: isLibrary ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Library
            </Link>
            <Link
              href="/data/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isData ? "var(--surface-2)" : "transparent",
                color: isData ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              <Database className="h-3.5 w-3.5" />
              Data
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSyncOpen(true)}
            title="Backup / Sync local profile JSON"
            className="inline-flex h-8 items-center gap-1.5 rounded border px-2 text-xs font-mono transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg-muted)",
            }}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sync JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings (thumbnails, skill level, muted channels)"
            aria-label="Open settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded border transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg-muted)",
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Open keyboard shortcuts"
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded border transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg-muted)",
            }}
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title="Toggle dark/light theme"
            aria-label="Toggle theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded border transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg-muted)",
            }}
          >
            {profile.theme === "light" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
