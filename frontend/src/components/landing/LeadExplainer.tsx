"use client";

import { useState } from "react";
import { Buildings, Target, Binoculars, Globe, UsersThree, EnvelopeSimple } from "@phosphor-icons/react";

const scoreWeights = [
  { label: "Industry match", points: 30, color: "#b9e4e8" },
  { label: "Target region", points: 20, color: "#54b6c2" },
  { label: "Website keywords", points: 25, color: "#267784" },
  { label: "Homepage similarity", points: 25, color: "#b79aff" },
];

const steps = [
  { title: "Company profile", icon: Buildings, color: "#7451d7", description: "Enter your website, services and target region.",
    detail: "A web agency builds shipment tracking portals for freight forwarders across Delhi NCR.",
    pixels: ["001110000","001110000","001110110","001110110","001110110","111110110","111110110","111110110","111111111"] },
  { title: "Ideal customers", icon: Target, color: "#d05334", description: "Define the industries and buyers you want to reach.",
    detail: "Prospail combines your offer with relevant workspace knowledge to suggest target segments, such as freight forwarders in New Delhi.",
    pixels: ["000111000","011000110","010000010","100111001","100111001","100111001","010000010","011000110","000111000"] },
  { title: "Lead discovery", icon: Binoculars, color: "#167b9c", description: "Search for companies that match those segments.",
    detail: "Prospail finds candidates in its public catalog or through configured AI search and filters out known domains.",
    pixels: ["001110000","010001000","100000100","100000100","100000100","010001000","001110100","000000010","000000001"] },
  { title: "Website checks", icon: Globe, color: "#087e66", description: "Check each company against its official website.",
    detail: "Prospail checks the company name, territory and industry against published website text before ranking the lead.",
    pixels: ["000111000","011010110","010101010","100101001","111111111","100101001","010101010","011010110","000111000"] },
  { title: "Ranked CRM", icon: UsersThree, color: "#b27305", description: "Compare scores and see why each lead fits.",
    detail: "In the example above, Northline Logistics ranks first. Open the lead to inspect the website evidence and score breakdown.",
    pixels: ["000000011","000000011","000000011","000110011","000110011","000110011","110110011","110110011","110110011"] },
  { title: "Cold outreach", icon: EnvelopeSimple, color: "#c44482", description: "Draft an email and track the outcome.",
    detail: "Use the website evidence to draft a personal introduction. Review and send it from your inbox, then record replies and wins in the CRM.",
    pixels: ["000000000","111111111","110000011","101000101","100101001","100010001","100000001","111111111","000000000"] },
];

export function LeadExplainer() {
  const [selected, setSelected] = useState(0);
  const current = steps[selected];
  return (
    <>
      <section id="pipeline" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <h2 className="mb-12 text-center text-4xl tracking-[-.05em] sm:text-5xl">How your lead pipeline works</h2>
        <div className="pipeline-grid">
          {steps.map(({ title, icon: Icon, color, description }, index) => (
            <button key={title} type="button" aria-pressed={index === selected} aria-controls="step-detail"
              onClick={() => setSelected(index)} className="pipeline-card">
              <Icon size={32} weight="fill" color={color} />
              <span className="mt-4 block text-xl">{title}</span>
              <span className="mt-2 block text-[#525a60]">{description}</span>
            </button>
          ))}
          <div id="step-detail" className="pipeline-center rounded-3xl bg-[#fafafa] text-center" aria-live="polite">
            <div key={selected} className="pixel-map" aria-hidden="true">
              {[...current.pixels.join("")].map((pixel, index) => (
                <span key={index} style={pixel === "1" ? {
                  background: current.color, opacity: 0.55 + (index % 5) * 0.11, animationDelay: index * 7 + "ms",
                } : undefined} />
              ))}
            </div>
            <h3 className="mt-6 text-2xl tracking-tight">{current.title}</h3>
            <p className="mt-3 text-[#465056]">{current.detail}</p>
          </div>
        </div>
      </section>
      <section id="scoring" className="px-5 py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-4xl font-semibold tracking-[-.05em] sm:text-5xl">What goes into<br />a lead score?</h2>
            <p className="mt-5 max-w-md text-lg text-[#525a60]">Prospail ranks discovered companies by how closely they match your target market. Open a lead in the CRM to see which website details contributed to its score.</p>
          </div>
          <figure className="flex flex-wrap items-center justify-center gap-7 rounded-3xl bg-[#fafafa] p-6 sm:p-8">
            <div aria-hidden="true" className="grid w-full max-w-56 flex-[1_1_180px] grid-cols-10 gap-1">
              {scoreWeights.flatMap(({ label, points, color }) =>
                Array.from({ length: points }, (_, index) => (
                  <span key={label + index} className="aspect-square rounded-[3px]" style={{ backgroundColor: color }} />
                ))
              )}
            </div>
            <figcaption className="flex-[1_1_200px] space-y-4 text-sm">
              {scoreWeights.map(({ label, points, color }) => (
                <div key={label} className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />
                  {label}<span className="ml-auto whitespace-nowrap tabular-nums">{points} pts</span>
                </div>
              ))}
              <p className="text-[#525a60]">Each square represents one point.</p>
            </figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
