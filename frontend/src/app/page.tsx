import { geist } from "./brandFont";
import { Navbar } from "../components/common/Navbar";
import { HeroSection } from "../components/landing/HeroSection";
import { ScrollReveals } from "../components/landing/ScrollReveals";
import { LeadExplainer } from "../components/landing/LeadExplainer";
import { FAQAccordion } from "../components/landing/FAQAccordion";
import { Footer } from "../components/common/Footer";
import "./landing.css";

export default function LandingPage() {
  return (
    <div className={`${geist.className} prospail-home min-h-screen bg-white text-[#141719]`}>
      <Navbar />
      <main>
        <HeroSection />
        <LeadExplainer />
        <FAQAccordion />
      </main>
      <Footer />
      <ScrollReveals />
    </div>
  );
}
