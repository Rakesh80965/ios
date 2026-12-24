import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/shell/sidebar";
import { BottomNav } from "@/components/shell/bottom-nav";
import { TopBar } from "@/components/shell/top-bar";
import { MiniPlayer } from "@/components/player/mini-player";
import { AudioEngine } from "@/components/player/audio-engine";
import { FullPlayer } from "@/components/player/full-player";
import { Ambient } from "@/components/player/ambient";
import { PlaybackNotice } from "@/components/player/playback-notice";
import { Toaster } from "@/components/toaster";
import { Providers } from "@/components/providers";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
});
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["500", "700", "800"],
});

export const metadata: Metadata = {
  title: "IOS-ong",
  description: "IOS-ong — your personal music player.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07070b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body>
        <Providers>
          <div className="h-[100dvh] flex flex-col pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
            <PlaybackNotice />
            <div className="flex-1 flex min-h-0 lg:gap-2 lg:p-2 lg:pb-0">
              <Sidebar />
              <main className="relative flex-1 min-w-0 flex flex-col overflow-hidden lg:rounded-2xl lg:panel">
                <div id="main-scroll" className="flex-1 overflow-y-auto overflow-x-hidden">
                  <TopBar />
                  <div className="px-4 lg:px-8 pt-2 pb-12">{children}</div>
                </div>
              </main>
            </div>
            <MiniPlayer />
            <BottomNav />
          </div>
          <FullPlayer />
          <AudioEngine />
          <Ambient />
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
