import type { Metadata, Viewport } from "next";
import "./globals.css";
import { OrientationNotice } from "@/components/common/OrientationNotice";

export const metadata: Metadata = {
  title: "IPL Bid Wars — BUILD. BID. DOMINATE.",
  description:
    "Independent multiplayer cricket auction simulator. Pick franchises, manage purses, bid against friends in real-time, and build championship squads.",
  keywords: [
    "cricket auction",
    "ipl auction simulator",
    "ipl bid wars",
    "cricket game",
    "multiplayer auction",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#07090E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#07090E] text-slate-100 antialiased selection:bg-[#F5BD47] selection:text-black min-h-screen flex flex-col">
        {children}
        <OrientationNotice />
      </body>
    </html>
  );
}
