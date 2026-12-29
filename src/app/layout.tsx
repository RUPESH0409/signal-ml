import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ProfileProvider } from "@/components/ProfileProvider";
import { SettingsModal } from "@/components/SettingsModal";
import { ShortcutsModal } from "@/components/ShortcutsModal";
import { SyncModal } from "@/components/SyncModal";
import { TopNav } from "@/components/TopNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SignalML — High-Signal DS & AI Video Curriculum",
  description:
    "Account-free video and course discovery for Data Science, ML, Deep Learning, RL, LLMs, and Agentic AI ranked by multi-year community persistence.",
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var raw = localStorage.getItem('signalml_profile_v1');
    var theme = 'dark';
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.theme === 'light') theme = 'light';
    }
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(theme);
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ProfileProvider>
          <TopNav />
          <main className="flex-1">{children}</main>
          <SettingsModal />
          <SyncModal />
          <ShortcutsModal />
        </ProfileProvider>
      </body>
    </html>
  );
}
