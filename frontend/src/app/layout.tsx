import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import "./workspace.css";
import "lineicons/dist/lineicons.css";
import { StoreProvider } from "../store/StoreProvider";
import { SmoothScrollProvider } from "../components/common/SmoothScrollProvider";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Prospail | B2B Lead Discovery, Cold Email and CRM",
  description: "Find companies that match your business, draft personalized cold emails and track follow-ups in one CRM.",
  keywords: ["sales research", "lead enrichment", "ICP generator", "B2B pipeline", "cold email", "signal research"],
  icons: {
    icon: "/prospail.svg",
    shortcut: "/prospail.svg",
    apple: "/prospail.svg",
  },
  openGraph: {
    title: "Prospail | B2B Lead Discovery, Cold Email and CRM",
    description: "Find companies that match your business, draft personalized cold emails and track follow-ups in one CRM.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${instrumentSans.variable} dark`} suppressHydrationWarning>
      <body className="antialiased min-h-screen bg-[#0A0B0D] text-[#EDEFF0] selection:bg-[#B9E4E8] selection:text-[#0A0B0D] font-sans">
        <StoreProvider>
          <SmoothScrollProvider>
            {children}
          </SmoothScrollProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
