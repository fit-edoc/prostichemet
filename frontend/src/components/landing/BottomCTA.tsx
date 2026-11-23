"use client";

import * as React from "react";
import { HalftoneSurface } from "./HalftoneSurface";
import { ChromeButton } from "./ChromeButton";

export function BottomCTA() {
  return (
    <section id="cta" className="py-24 px-[3%] flex justify-center w-full">
      <HalftoneSurface className="w-full max-w-5xl p-8 sm:p-12 md:p-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="max-w-xl">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-medium text-[#FFFFFF] leading-tight tracking-tight">
            Deploy evidence-backed outbound campaigns today.
          </h2>
          <p className="text-xs sm:text-sm text-[#EDEFF0]/80 mt-3 leading-relaxed font-normal max-w-md">
            Generate structured ICPs, research verified prospect signals, and draft personalized outreach with human approval.
          </p>
        </div>

        <div className="shrink-0">
          <ChromeButton size="lg" href="/login">
            <span>Start research</span>
            <i className="lni lni-arrow-right text-xs" aria-hidden="true" />
          </ChromeButton>
        </div>
      </HalftoneSurface>
    </section>
  );
}
