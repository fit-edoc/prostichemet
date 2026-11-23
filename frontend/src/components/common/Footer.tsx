"use client";

import * as React from "react";
import Link from "next/link";
import { PixelLogo } from "./PixelLogo";

export function Footer() {
  return (
    <footer className="w-full border-t border-white/[0.06] py-16 md:py-24 px-[3%] bg-[#0A0B0D]">
      <div className="max-w-6xl mx-auto flex flex-col-reverse md:flex-row items-start md:items-end justify-between gap-12">
        {/* LEFT: Navigation Links & Legal */}
        <div className="flex flex-col gap-8">
          {/* Main Navigation Links */}
          <div className="flex flex-wrap items-center gap-6 sm:gap-8 text-sm text-[#EDEFF0]/75 font-normal">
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
            <Link
              href="/login"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              Sign in
            </Link>
          </div>

          {/* Copyright & Legal Links */}
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#EDEFF0]/50 font-normal">
            <span>© 2026 Prospail. All rights reserved.</span>
            <Link
              href="/terms"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="hover:text-[#FFFFFF] transition-colors focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
            >
              Privacy
            </Link>
          </div>
        </div>

        {/* RIGHT: Large Logo with Product Name */}
        <div className="flex flex-col items-start md:items-end gap-3 text-left md:text-right">
          <Link
            href="/"
            className="flex items-center gap-4 group focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded"
          >
            <PixelLogo size={52} roundedRadius={12} />
            <span className="text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-[#FFFFFF]">
              Prospail
            </span>
          </Link>
          <p className="text-xs sm:text-sm text-[#EDEFF0]/60 font-normal max-w-xs">
            Autonomous pipeline with human approval.
          </p>
        </div>
      </div>
    </footer>
  );
}
