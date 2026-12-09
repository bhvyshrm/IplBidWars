import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AudioProvider } from "@/context/AudioContext";
import { AudioSettingsModal } from "@/components/audio/AudioSettingsModal";

export const metadata: Metadata = {
  title: "IPL Bid Wars — BUILD. BID. DOMINATE.",
  description:
    "An independent IPL-inspired cricket auction simulation game. Pick your franchise, bid against AI or friends, and build your dream squad!",
  keywords: [
    "cricket auction",
    "ipl bid wars",
    "cricket video game",
    "auction simulator",
    "dream xi",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#071B35",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#101C32] text-[#FFFFFF] antialiased selection:bg-[#B8F34A] selection:text-[#071B35] min-h-[100dvh] flex flex-col font-sans">
        <AudioProvider>
          {children}
          <AudioSettingsModal />
        </AudioProvider>
      </body>
    </html>
  );
}
