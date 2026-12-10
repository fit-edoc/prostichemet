import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "../store/StoreProvider";
import { SmoothScrollProvider } from "../components/common/SmoothScrollProvider";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Prospail — Research-Backed B2B Pipeline",
  description: "Transform business descriptions into qualified B2B pipeline with source evidence, lead scoring, and human approval.",
  keywords: ["sales research", "lead enrichment", "ICP generator", "B2B pipeline", "cold email", "signal research"],
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    title: "Prospail — Research-Backed B2B Pipeline",
    description: "Transform business descriptions into qualified B2B pipeline with source evidence.",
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
