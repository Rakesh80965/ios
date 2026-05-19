import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/shell/sidebar";
import { BottomNav } from "@/components/shell/bottom-nav";
import { TopBar } from "@/components/shell/top-bar";
import { MiniPlayer } from "@/components/player/mini-player";
import { AudioEngine } from "@/components/player/audio-engine";
import { FullPlayer } from "@/components/player/full-player";
import { Providers } from "@/components/providers";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["500", "700", "800"],
});

export const metadata: Metadata = {
  title: "सारा सॉन्ग्स — Sara Songs",
  description:
    "सारा सॉन्ग्स — हिंदी, इंग्लिश, पंजाबी और बहुत कुछ। A premium music player powered by JioSaavn.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body className="min-h-full overflow-hidden">
        <Providers>
          <div className="h-[100dvh] flex flex-col">
            <div className="flex-1 flex min-h-0">
              <Sidebar />
              <main className="flex-1 flex flex-col min-w-0">
                <TopBar />
                <div className="flex-1 overflow-y-auto px-3 lg:px-6 py-6">
                  {children}
                </div>
              </main>
            </div>
            <MiniPlayer />
            <BottomNav />
          </div>
          <FullPlayer />
          <AudioEngine />
        </Providers>
      </body>
    </html>
  );
}
