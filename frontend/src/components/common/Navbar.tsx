"use client";

import * as React from "react";
import Link from "next/link";
import { PixelLogo } from "./PixelLogo";

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-[3%] py-6 flex justify-center pointer-events-none">
      {/* Container matching hero section max-w-6xl with transparent background */}
      <nav
        aria-label="Primary navigation"
        className="w-full max-w-6xl pointer-events-auto flex items-center justify-between bg-transparent"
      >
        {/* LEFT: ONLY Logo */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#FFFFFF] font-medium text-sm focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
        >
          <PixelLogo size={24} />
          <span className="tracking-tight text-base font-medium text-[#FFFFFF]">Prospail</span>
        </Link>

        {/* RIGHT: Three Nav Items + White CTA Button with relaxed spacing */}
        <div className="flex items-center gap-8">
          <div className="hidden md:flex items-center gap-8 text-sm text-[#EDEFF0]/75 font-normal">
            <a
              href="#pipeline"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              Pipeline
            </a>
            <a
              href="#dashboard"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              System
            </a>
            <a
              href="#faq"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              Inquiries
            </a>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center justify-center px-5 py-2 rounded-full bg-[#FFFFFF] text-[#0A0B0D] text-xs font-medium tracking-tight hover:bg-[#EDEFF0] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none"
          >
            Start research
          </Link>

          {/* Mobile Menu Toggle Button (Visible below 768px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden flex items-center justify-center w-7 h-7 text-[#EDEFF0] focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
          >
            <i
              className={`lni ${mobileMenuOpen ? "lni-xmark" : "lni-menu-hamburger-1"} text-base`}
              aria-hidden="true"
            />
          </button>
        </div>
      </nav>

      {/* Mobile Drawer (Below 768px) */}
      {mobileMenuOpen && (
        <div className="pointer-events-auto md:hidden fixed top-20 left-[3%] right-[3%] max-w-6xl mx-auto bg-[#0A0B0D] p-6 rounded-2xl flex flex-col gap-4 text-sm font-medium z-50 border border-white/[0.08]">
          <a
            href="#pipeline"
            onClick={() => setMobileMenuOpen(false)}
            className="text-[#EDEFF0] hover:text-[#FFFFFF] transition-colors py-2"
          >
            Pipeline
          </a>
          <a
            href="#dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="text-[#EDEFF0] hover:text-[#FFFFFF] transition-colors py-2"
          >
            System
          </a>
          <a
            href="#faq"
            onClick={() => setMobileMenuOpen(false)}
            className="text-[#EDEFF0] hover:text-[#FFFFFF] transition-colors py-2"
          >
            Inquiries
          </a>
          <Link
            href="/login"
            onClick={() => setMobileMenuOpen(false)}
            className="text-[#EDEFF0] hover:text-[#FFFFFF] transition-colors py-2"
          >
            Sign in
          </Link>
        </div>
      )}
    </header>
  );
}
