import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IPL Bid Wars — BUILD. BID. DOMINATE.",
  description: "Independent multiplayer cricket auction simulator based on the IPL auction format. Create rooms, draft squads, manage purse budgets, and dominate the bidding arena.",
  keywords: ["cricket", "ipl", "auction", "multiplayer", "bid wars", "cricket game", "fantasy cricket"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#080B10",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#080B10] text-slate-100 antialiased selection:bg-[#CCFF00] selection:text-black min-h-screen flex flex-col">
        {children}
      </body>
    </html>
  );
}
