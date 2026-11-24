import type { Metadata, Viewport } from "next";
import "./globals.css";
import { OrientationNotice } from "@/components/common/OrientationNotice";
import { AudioProvider } from "@/context/AudioContext";
import { AudioSettingsModal } from "@/components/audio/AudioSettingsModal";

export const metadata: Metadata = {
  title: "IPL Bid Wars — BUILD YOUR DREAM XI!",
  description:
    "An immersive, playful, cartoon-style cricket auction video game. Pick your franchise, bid against rivals, and build your dream champion squad!",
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
      <body className="bg-[#101C32] text-[#FFFFFF] antialiased selection:bg-[#B8F34A] selection:text-[#071B35] min-h-screen flex flex-col font-sans">
        <AudioProvider>
          {children}
          <OrientationNotice />
          <AudioSettingsModal />
        </AudioProvider>
      </body>
    </html>
  );
}
