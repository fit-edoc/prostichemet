"use client";

import * as React from "react";
import pipelineIcons from "./pipelineIcons.json";

interface Stage {
    id: string;
    name: string; // Max 2 words
    zone: "Understand" | "Research" | "Decide" | "Reach";
    iconKey: keyof typeof pipelineIcons;
    isGate?: boolean;
    dx: number;
    dy: number;
    mx: number;
    my: number;
}

const STAGES: Stage[] = [
    // Zone 1: Understand
    { id: "business-profile", name: "Business profile", zone: "Understand", iconKey: "business-profile", dx: 110, dy: 200, mx: 100, my: 100 },
    { id: "icp-synthesis", name: "ICP synthesis", zone: "Understand", iconKey: "icp-synthesis", dx: 240, dy: 140, mx: 260, my: 210 },
    { id: "market-research", name: "Market research", zone: "Understand", iconKey: "market-research", dx: 370, dy: 200, mx: 100, my: 320 },

    // Zone 2: Research
    { id: "company-discovery", name: "Company discovery", zone: "Research", iconKey: "company-discovery", dx: 500, dy: 140, mx: 260, my: 430 },
    { id: "contact-discovery", name: "Contact discovery", zone: "Research", iconKey: "contact-discovery", dx: 630, dy: 200, mx: 100, my: 540 },
    { id: "evidence-collection", name: "Evidence collection", zone: "Research", iconKey: "evidence-collection", dx: 760, dy: 140, mx: 260, my: 650 },

    // Zone 3: Decide
    { id: "lead-scoring", name: "Lead scoring", zone: "Decide", iconKey: "lead-scoring", dx: 890, dy: 200, mx: 100, my: 760 },
    { id: "outreach-drafts", name: "Outreach drafts", zone: "Decide", iconKey: "outreach-drafts", dx: 1020, dy: 140, mx: 260, my: 870 },
    { id: "human-approval", name: "Human approval", zone: "Decide", iconKey: "business-profile", isGate: true, dx: 1150, dy: 200, mx: 100, my: 980 },

    // Zone 4: Reach
    { id: "sending", name: "Sending (soon)", zone: "Reach", iconKey: "sending", dx: 1180, dy: 390, mx: 260, my: 1090 },
    { id: "reply-classification", name: "Reply classification", zone: "Reach", iconKey: "reply-classification", dx: 980, dy: 450, mx: 100, my: 1200 },
    { id: "crm-pipeline", name: "CRM pipeline", zone: "Reach", iconKey: "crm-pipeline", dx: 770, dy: 390, mx: 260, my: 1310 },
    { id: "analytics", name: "Analytics", zone: "Reach", iconKey: "analytics", dx: 550, dy: 450, mx: 100, my: 1420 },
    { id: "learning", name: "Learning", zone: "Reach", iconKey: "learning", dx: 330, dy: 390, mx: 260, my: 1530 },
];

export function IsometricPipeline() {
    // Desktop continuous conveyor path
    const desktopPathD =
        "M 110 200 L 240 140 L 370 200 L 500 140 L 630 200 L 760 140 L 890 200 L 1020 140 L 1150 200 L 1180 390 L 980 450 L 770 390 L 550 450 L 330 390";

    // Desktop return loop from Learning (330, 390) back toward start (110, 200)
    const desktopReturnPathD =
        "M 330 390 C 210 390 120 310 110 200";

    // Mobile zigzag path
    const mobilePathD =
        "M 100 100 L 260 210 L 100 320 L 260 430 L 100 540 L 260 650 L 100 760 L 260 870 L 100 980 L 260 1090 L 100 1200 L 260 1310 L 100 1420 L 260 1530";

    // Mobile return loop from (260, 1530) up toward start
    const mobileReturnPathD =
        "M 260 1530 C 330 1530 330 100 100 100";

  return (
    <section id="pipeline" className="py-24 px-[3%] flex flex-col items-center w-full">
      {/* Section Header (Heading <= 8 words) */}
      <div className="w-full max-w-7xl mb-12 text-left">
        <h2 className="text-3xl sm:text-4xl font-medium text-[#FFFFFF] tracking-tight">
          How the evidence pipeline operates.
        </h2>
      </div>

      {/* Screen Reader Ordered List */}
      <ol className="sr-only">
        {STAGES.map((s, idx) => (
          <li key={s.id}>
            Step {idx + 1}: {s.name} ({s.zone} zone)
          </li>
        ))}
      </ol>

      {/* Bento Grid with NO GAP (gap-0, borderless, separated by fill contrast) */}
      <div className="w-full max-w-7xl rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 gap-0">
        {/* Card 1: Zone 1 - Understand */}
        <div className="md:col-span-6 bg-white/[0.04] p-8 md:p-12 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-xl sm:text-2xl font-medium text-[#FFFFFF] tracking-tight">
              Understand: target persona synthesis
            </h3>
            <p className="text-sm text-[#EDEFF0]/70 leading-relaxed max-w-md">
              Synthesizes business context and domain knowledge into target ICP definitions.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Business profile</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">ICP synthesis</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Market research</span>
          </div>
        </div>

        {/* Card 2: Zone 2 - Research */}
        <div className="md:col-span-6 bg-white/[0.02] p-8 md:p-12 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-xl sm:text-2xl font-medium text-[#FFFFFF] tracking-tight">
              Research: autonomous evidence gathering
            </h3>
            <p className="text-sm text-[#EDEFF0]/70 leading-relaxed max-w-md">
              Discovers matching companies and contacts, attaching verifiable source links to claims.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Company discovery</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Contact discovery</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Evidence collection</span>
          </div>
        </div>

        {/* Card 3: Centerpiece - 2:1 Isometric Illustration */}
        <div className="md:col-span-12 bg-white/[0.03] p-6 sm:p-10 md:p-12 flex flex-col items-center">
          <div className="w-full mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-medium text-[#FFFFFF] tracking-tight">
                Continuous 14-stage isometric path
              </h3>
              <p className="text-sm text-[#EDEFF0]/70 mt-1">
                Conveyor connecting autonomous research, human approval, and pipeline feedback.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#B9E4E8]">
              <span className="w-2 h-2 rounded-full bg-[#B9E4E8] animate-pulse" />
              <span>Active loop</span>
            </div>
          </div>

          {/* DESKTOP SVG: At least 1216px wide, 680px tall */}
          <div className="w-full max-w-[1280px] hidden md:block overflow-x-visible">
            <svg
              viewBox="0 0 1280 680"
              fill="none"
              className="w-full h-auto select-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="conveyorTrack" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.08" />
                  <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.08" />
                </linearGradient>
              </defs>

              {/* Continuous Conveyor Track */}
              <path
                d={desktopPathD}
                stroke="url(#conveyorTrack)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Animated Signature Motion: Flow Dots (8s loop in #B9E4E8) */}
              <path
                d={desktopPathD}
                stroke="#B9E4E8"
                strokeWidth="2.5"
                strokeDasharray="6 20"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pipeline-flow-dots"
              />

              {/* Learning Return Conveyor Loop back toward start */}
              <path
                d={desktopReturnPathD}
                stroke="#B9E4E8"
                strokeWidth="1.5"
                strokeDasharray="4 10"
                opacity="0.35"
                strokeLinecap="round"
              />
              <text x="175" y="310" fontSize="12" fill="#B9E4E8" opacity="0.6" fontStyle="italic">
                Learning loop
              </text>

              {/* RENDER THE 14 STAGE BLOCKS */}
              {STAGES.map((stage) => {
                if (stage.isGate) {
                  // Human approval checkpoint gate block in #B9E4E8
                  return (
                    <g key={stage.id} transform={`translate(${stage.dx}, ${stage.dy})`}>
                      {/* Base Isometric Block */}
                      <path d="M -34 0 L 0 17 L 0 38 L -34 21 Z" fill="#0A0B0D" />
                      <path d="M 0 17 L 34 0 L 34 21 L 0 38 Z" fill="#0A0B0D" />
                      <path d="M 0 -17 L 34 0 L 0 17 L -34 0 Z" fill="#B9E4E8" fillOpacity="0.25" stroke="#B9E4E8" strokeWidth="1" />

                      {/* Two Gate Posts and Bar in #B9E4E8 */}
                      <path d="M -20 6 L -14 9 L -14 -26 L -20 -29 Z" fill="#B9E4E8" />
                      <path d="M 14 -7 L 20 -4 L 20 -39 L 14 -42 Z" fill="#B9E4E8" />
                      <path d="M -20 -22 L 20 -35 L 20 -30 L -20 -17 Z" fill="#B9E4E8" />
                      <circle cx="0" cy="-26" r="3.5" fill="#0A0B0D" />

                      {/* Stage Label max 2 words */}
                      <text x="0" y="58" textAnchor="middle" fontSize="14" fontWeight="500" fill="#FFFFFF">
                        {stage.name}
                      </text>
                    </g>
                  );
                }

                const pathData = pipelineIcons[stage.iconKey] || "";

                return (
                  <g key={stage.id} transform={`translate(${stage.dx}, ${stage.dy})`}>
                    {/* 2:1 Isometric Block: Left, Right, Top Faces in 3 white shades */}
                    <path d="M -34 0 L 0 17 L 0 38 L -34 21 Z" fill="#E6EAEC" />
                    <path d="M 0 17 L 34 0 L 34 21 L 0 38 Z" fill="#F4F6F7" />
                    <path d="M 0 -17 L 34 0 L 0 17 L -34 0 Z" fill="#EDEFF0" />

                    {/* Lineicons Glyph Centered on Top Face */}
                    {pathData && (
                      <g transform="translate(-8, -15) scale(0.68)">
                        <path d={pathData} fill="#0A0B0D" />
                      </g>
                    )}

                    {/* Stage Label max 2 words */}
                    <text x="0" y="58" textAnchor="middle" fontSize="14" fontWeight="500" fill="#EDEFF0">
                      {stage.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* MOBILE SVG: Redrawn as a Vertical Zigzag Below 768px */}
          <div className="w-full max-w-sm block md:hidden">
            <svg
              viewBox="0 0 360 1640"
              fill="none"
              className="w-full h-auto select-none"
              aria-hidden="true"
            >
              {/* Mobile Zigzag Track */}
              <path
                d={mobilePathD}
                stroke="#FFFFFF"
                strokeOpacity="0.12"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Animated Flow Dots */}
              <path
                d={mobilePathD}
                stroke="#B9E4E8"
                strokeWidth="2.5"
                strokeDasharray="6 20"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pipeline-flow-dots"
              />

              {/* Mobile Learning Return Loop */}
              <path
                d={mobileReturnPathD}
                stroke="#B9E4E8"
                strokeWidth="1.5"
                strokeDasharray="4 10"
                opacity="0.3"
                strokeLinecap="round"
              />

              {/* 14 STAGES ZIGZAG */}
              {STAGES.map((stage) => {
                if (stage.isGate) {
                  return (
                    <g key={stage.id} transform={`translate(${stage.mx}, ${stage.my})`}>
                      <path d="M -30 0 L 0 15 L 0 32 L -30 17 Z" fill="#0A0B0D" />
                      <path d="M 0 15 L 30 0 L 30 17 L 0 32 Z" fill="#0A0B0D" />
                      <path d="M 0 -15 L 30 0 L 0 15 L -30 0 Z" fill="#B9E4E8" fillOpacity="0.25" stroke="#B9E4E8" strokeWidth="1" />
                      <path d="M -16 5 L -16 -20 M 16 -6 L 16 -31" stroke="#B9E4E8" strokeWidth="3" />
                      <path d="M -18 -16 L 18 -26" stroke="#B9E4E8" strokeWidth="3" />
                      <text x="0" y="52" textAnchor="middle" fontSize="14" fontWeight="500" fill="#FFFFFF">
                        {stage.name}
                      </text>
                    </g>
                  );
                }

                const pathData = pipelineIcons[stage.iconKey] || "";

                return (
                  <g key={stage.id} transform={`translate(${stage.mx}, ${stage.my})`}>
                    <path d="M -30 0 L 0 15 L 0 32 L -30 17 Z" fill="#E6EAEC" />
                    <path d="M 0 15 L 30 0 L 30 17 L 0 32 Z" fill="#F4F6F7" />
                    <path d="M 0 -15 L 30 0 L 0 15 L -30 0 Z" fill="#EDEFF0" />
                    {pathData && (
                      <g transform="translate(-7, -13) scale(0.6)">
                        <path d={pathData} fill="#0A0B0D" />
                      </g>
                    )}
                    <text x="0" y="52" textAnchor="middle" fontSize="14" fontWeight="500" fill="#EDEFF0">
                      {stage.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Card 4: Zone 3 - Decide */}
        <div className="md:col-span-6 bg-white/[0.02] p-8 md:p-12 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-xl sm:text-2xl font-medium text-[#FFFFFF] tracking-tight">
              Decide: fit scoring and approval
            </h3>
            <p className="text-sm text-[#EDEFF0]/70 leading-relaxed max-w-md">
              Calculates fit scores and drafts outreach requiring manual sign-off before dispatch.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Lead scoring</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Outreach drafts</span>
            <span className="px-3 py-1.5 rounded-full bg-[#B9E4E8]/10 text-xs text-[#B9E4E8]">Approval gate</span>
          </div>
        </div>

        {/* Card 5: Zone 4 - Reach & Learning */}
        <div className="md:col-span-6 bg-white/[0.04] p-8 md:p-12 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-xl sm:text-2xl font-medium text-[#FFFFFF] tracking-tight">
              Reach: pipeline tracking and learning
            </h3>
            <p className="text-sm text-[#EDEFF0]/70 leading-relaxed max-w-md">
              Classifies replies, updates CRM stages, and returns winning patterns to targeting.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Sending (soon)</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Reply classification</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">CRM pipeline</span>
            <span className="px-3 py-1.5 rounded-full bg-white/[0.06] text-xs text-[#EDEFF0]">Learning loop</span>
          </div>
        </div>
      </div>
    </section>
  );
}

