import "lineicons/dist/lineicons.css";
import { Navbar } from "../components/common/Navbar";
import { HeroSection } from "../components/landing/HeroSection";
import { IsometricPipeline } from "../components/landing/IsometricPipeline";
import { FAQAccordion } from "../components/landing/FAQAccordion";
import { BottomCTA } from "../components/landing/BottomCTA";
import { Footer } from "../components/common/Footer";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0A0B0D] text-[#EDEFF0] selection:bg-[#B9E4E8] selection:text-[#0A0B0D] flex flex-col items-center w-full overflow-x-hidden font-sans">
      {/* 1. Header: Floating centered pill with 3 links + separate right chrome CTA */}
      <Navbar />

      {/* Main Sections */}
      <main className="w-full flex flex-col">
        {/* 2. Hero: Left-aligned display heading, lead sentence, right chrome CTA, full-width light dashboard preview */}
        <HeroSection />

        {/* 3. How It Works: Centerpiece 2:1 isometric illustration with 14 real stages in 4 zones */}
        <IsometricPipeline />

        {/* 4. FAQ: Two-column split, 5 native details rows in white 6% fill */}
        <FAQAccordion />

        {/* 5. Final CTA: Large panel using halftone chrome surface, heading, one-line lead, one button */}
        <BottomCTA />
      </main>

      {/* 6. Footer: Simple one-bar footer */}
      <Footer />
    </div>
  );
}
