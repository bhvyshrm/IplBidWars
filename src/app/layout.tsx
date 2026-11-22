import type { Metadata, Viewport } from "next";
import "./globals.css";
import { OrientationNotice } from "@/components/common/OrientationNotice";

export const metadata: Metadata = {
  title: "IPL Bid Wars — BUILD. BID. DOMINATE.",
  description:
    "Original cricket player auction multiplayer game. Pick franchises, manage your purse budget, bid against friends, and construct championship squads.",
  keywords: [
    "cricket auction",
    "ipl bid wars",
    "cricket game",
    "multiplayer auction",
    "auction simulator",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#090B10",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#090B10] text-[#F8FAFC] antialiased selection:bg-[#C7F36B] selection:text-[#090B10] min-h-screen flex flex-col">
        {children}
        <OrientationNotice />
      </body>
    </html>
  );
}
