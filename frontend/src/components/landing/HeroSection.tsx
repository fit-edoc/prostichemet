"use client";

import * as React from "react";
import { ChromeButton } from "./ChromeButton";

export function HeroSection() {
  return (
    <section className="pt-36 pb-0 px-[3%] flex flex-col w-full border-b border-white/[0.06]">
      {/* Top Row: Heading 60% / CTA block 40% with balanced vertical alignment */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-start mb-16 max-w-6xl mx-auto w-full">
        {/* Heading 60% */}
        <div className="md:col-span-7">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-medium text-[#FFFFFF] leading-[1.12] tracking-tight">
            Turn business descriptions into qualified B2B pipeline.
          </h1>
        </div>

        {/* Lead sentence (max 18 words) + Chrome CTA on far right with balanced left-alignment */}
        <div className="md:col-span-5 flex flex-col items-start text-left gap-6 md:pt-1.5">
          <p className="text-sm sm:text-base text-[#EDEFF0]/75 leading-relaxed font-normal max-w-md">
            Prospail researches matching companies, attaches source evidence, scores leads, and drafts outreach requiring your approval.
          </p>
          <ChromeButton size="lg" href="/login">
            <span>Start research</span>
            <i className="lni lni-arrow-right text-xs ml-2" aria-hidden="true" />
          </ChromeButton>
        </div>
      </div>

      {/* Real Dashboard Preview (Light Theme, Borderless, Cropped ~60% Bleeding Off Bottom) */}
      <div
        id="dashboard"
        className="relative w-full max-w-6xl mx-auto max-h-[500px] md:max-h-[580px] overflow-hidden rounded-t-[24px] bg-[#FFFFFF] text-[#0A0B0D] select-none"
      >
        {/* Bottom gradient fade to near-black #0A0B0D */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-[#0A0B0D] via-[#0A0B0D]/80 to-transparent z-20" />

        {/* Dashboard Top App Bar */}
        <div className="flex items-center justify-between bg-[#F4F6F7] px-6 py-3.5 text-xs">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
            </div>
            <span className="font-medium text-[#0A0B0D]">Acme Outbound</span>
            <span className="text-[#0A0B0D]/30">/</span>
            <span className="text-[#0A0B0D]/60">B2B Research Workspace</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Sample Data Clearly Flagged */}
            <span className="px-2 py-0.5 rounded-[4px] bg-[#E6EAEC] text-[#0A0B0D] text-[11px] font-medium tracking-tight">
              Sample data
            </span>
            <span className="text-[#0A0B0D]/60 text-[11px] hidden sm:inline">CSV export enabled</span>
          </div>
        </div>

        {/* Dashboard Main Grid Layout (Borderless, Light Surfaces) */}
        <div className="grid grid-cols-12 min-h-[580px]">
          {/* Sidebar: Leads, ICP, Research, Campaigns, Pipeline, Analytics */}
          <aside className="col-span-3 lg:col-span-2 bg-[#F4F6F7] p-4 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="px-2 py-1 text-[11px] font-medium text-[#0A0B0D]/50 uppercase tracking-wider mb-2">
                Navigation
              </div>

              {/* Active nav item in #B9E4E8 */}
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[6px] bg-[#B9E4E8] text-[#0A0B0D] font-medium text-xs">
                <div className="flex items-center gap-2">
                  <i className="lni lni-user-4 text-xs" aria-hidden="true" />
                  <span>Leads</span>
                </div>
                <span className="text-[11px] bg-[#FFFFFF] px-1.5 py-0.2 rounded font-medium text-[#0A0B0D]">
                  48
                </span>
              </div>

              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[6px] text-[#0A0B0D]/80 hover:bg-[#E6EAEC] text-xs">
                <div className="flex items-center gap-2">
                  <i className="lni lni-target-user text-xs" aria-hidden="true" />
                  <span>ICP</span>
                </div>
                <span className="text-[10px] text-[#0A0B0D]/50">v1.0</span>
              </div>


              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[#0A0B0D]/80 hover:bg-[#E6EAEC] text-xs">
                <i className="lni lni-database-2 text-xs" aria-hidden="true" />
                <span>Research</span>
              </div>

              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[#0A0B0D]/80 hover:bg-[#E6EAEC] text-xs">
                <i className="lni lni-envelope-1 text-xs" aria-hidden="true" />
                <span>Campaigns</span>
              </div>

              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[#0A0B0D]/80 hover:bg-[#E6EAEC] text-xs">
                <i className="lni lni-layers-1 text-xs" aria-hidden="true" />
                <span>Pipeline</span>
              </div>

              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-[#0A0B0D]/80 hover:bg-[#E6EAEC] text-xs">
                <i className="lni lni-pie-chart-2 text-xs" aria-hidden="true" />
                <span>Analytics</span>
              </div>
            </div>

            <div className="pt-4 text-[11px] text-[#0A0B0D]/60 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B9E4E8]" aria-hidden="true" />
              <span>Human gate: Active</span>
            </div>
          </aside>

          {/* Center: Lead Table with Fit Score and Source Count */}
          <div className="col-span-5 lg:col-span-6 bg-[#FFFFFF] p-4 overflow-hidden">
            <div className="flex items-center justify-between pb-3 mb-2">
              <span className="text-xs font-medium text-[#0A0B0D]">Discovered Accounts (48)</span>
              <span className="text-[11px] text-[#0A0B0D]/60">Filtered by Series A-C ICP</span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-[#0A0B0D]/50 bg-[#F4F6F7]">
                <tr>
                  <th className="py-2 px-2 font-medium">Company</th>
                  <th className="py-2 px-2 font-medium">Contact</th>
                  <th className="py-2 px-2 font-medium">Fit</th>
                  <th className="py-2 px-2 font-medium text-right">Sources</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {/* Selected Lead Row (highlighted with #B9E4E8 accent) */}
                <tr className="bg-[#B9E4E8]/20">
                  <td className="py-2.5 px-2 font-medium text-[#0A0B0D]">
                    <div>CloudFlow Technologies</div>
                    <div className="text-[10px] text-[#0A0B0D]/60 font-normal">cloudflow.io</div>
                  </td>
                  <td className="py-2.5 px-2 text-[#0A0B0D]">
                    <div>Sarah Jenkins</div>
                    <div className="text-[10px] text-[#0A0B0D]/60">Head of RevOps</div>
                  </td>
                  <td className="py-2.5 px-2">
                    {/* Score chip in #B9E4E8 */}
                    <span className="px-2 py-0.5 rounded bg-[#B9E4E8] text-[#0A0B0D] font-medium text-[11px]">
                      94
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0A0B0D]/70 text-[11px]">
                    4 links
                  </td>
                </tr>

                {/* Lead Row 2 */}
                <tr className="hover:bg-[#F4F6F7]">
                  <td className="py-2.5 px-2 font-medium text-[#0A0B0D]">
                    <div>Vektor Metrics</div>
                    <div className="text-[10px] text-[#0A0B0D]/60 font-normal">vektormetrics.com</div>
                  </td>
                  <td className="py-2.5 px-2 text-[#0A0B0D]">
                    <div>Marcus Vance</div>
                    <div className="text-[10px] text-[#0A0B0D]/60">VP Sales</div>
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded bg-[#E6EAEC] text-[#0A0B0D] font-medium text-[11px]">
                      91
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0A0B0D]/70 text-[11px]">
                    3 links
                  </td>
                </tr>

                {/* Lead Row 3 */}
                <tr className="hover:bg-[#F4F6F7]">
                  <td className="py-2.5 px-2 font-medium text-[#0A0B0D]">
                    <div>TraceScale Systems</div>
                    <div className="text-[10px] text-[#0A0B0D]/60 font-normal">tracescale.io</div>
                  </td>
                  <td className="py-2.5 px-2 text-[#0A0B0D]">
                    <div>Elena Rostova</div>
                    <div className="text-[10px] text-[#0A0B0D]/60">Director Demand Gen</div>
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded bg-[#E6EAEC] text-[#0A0B0D] font-medium text-[11px]">
                      88
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0A0B0D]/70 text-[11px]">
                    5 links
                  </td>
                </tr>

                {/* Lead Row 4 */}
                <tr className="hover:bg-[#F4F6F7]">
                  <td className="py-2.5 px-2 font-medium text-[#0A0B0D]">
                    <div>HyperQuery AI</div>
                    <div className="text-[10px] text-[#0A0B0D]/60 font-normal">hyperquery.dev</div>
                  </td>
                  <td className="py-2.5 px-2 text-[#0A0B0D]">
                    <div>David Park</div>
                    <div className="text-[10px] text-[#0A0B0D]/60">Head of Growth</div>
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded bg-[#E6EAEC] text-[#0A0B0D] font-medium text-[11px]">
                      85
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#0A0B0D]/70 text-[11px]">
                    2 links
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Right: Selected Lead Panel with Evidence Links and Suggested Contact */}
          <div className="col-span-4 lg:col-span-4 bg-[#F4F6F7] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 bg-[#E6EAEC] p-2.5 rounded-[8px]">
              <div>
                <div className="font-medium text-[#0A0B0D] text-xs">CloudFlow Technologies</div>
                <div className="text-[10px] text-[#0A0B0D]/60">Selected prospect · Score 94</div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#B9E4E8] text-[#0A0B0D]">
                Pending review
              </span>
            </div>

            {/* Suggested Contact */}
            <div className="bg-[#FFFFFF] p-3 rounded-[8px] space-y-1">
              <span className="text-[10px] font-medium text-[#0A0B0D]/50 uppercase tracking-wider block">
                Suggested Contact
              </span>
              <div className="font-medium text-[#0A0B0D]">Sarah Jenkins</div>
              <div className="text-[11px] text-[#0A0B0D]/70">Head of Revenue Operations</div>
              <div className="text-[11px] text-[#0A0B0D]/50 font-mono">s.jenkins@cloudflow.io</div>
            </div>

            {/* Evidence Links Per Claim */}
            <div className="bg-[#FFFFFF] p-3 rounded-[8px] space-y-2">
              <span className="text-[10px] font-medium text-[#0A0B0D]/50 uppercase tracking-wider block">
                Claim Evidence Sources
              </span>

              <div className="space-y-1 text-[11px]">
                <div className="text-[#0A0B0D]">Closed $18M Series B round</div>
                <div className="text-[#0A0B0D]/60 flex items-center gap-1 font-mono text-[10px]">
                  <i className="lni lni-link-2-angular-right text-xs" aria-hidden="true" />
                  <span>sec.gov/edgar/data/000189</span>
                </div>
              </div>

              <div className="space-y-1 text-[11px] pt-1">
                <div className="text-[#0A0B0D]">Hiring 4 Senior SDR positions</div>
                <div className="text-[#0A0B0D]/60 flex items-center gap-1 font-mono text-[10px]">
                  <i className="lni lni-link-2-angular-right text-xs" aria-hidden="true" />
                  <span>careers.cloudflow.io/sdr-roles</span>
                </div>
              </div>
            </div>

            {/* Draft Outreach Requiring Human Review */}
            <div className="bg-[#FFFFFF] p-3 rounded-[8px] space-y-2">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-[#0A0B0D]/50 uppercase tracking-wider">Drafted Outreach</span>
                <span className="text-[#0A0B0D]/50">64 words</span>
              </div>
              <p className="text-[11px] text-[#0A0B0D]/80 leading-relaxed">
                Noticed CloudFlow is hiring 4 SDRs following your Series B. Ramping new outbound reps without structured evidence slows time to first meeting.
              </p>
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-[6px] bg-[#0A0B0D] text-[#FFFFFF] text-[11px] font-medium"
                >
                  Approve send
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-[6px] bg-[#E6EAEC] text-[#0A0B0D] text-[11px] font-medium"
                >
                  Edit draft
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
