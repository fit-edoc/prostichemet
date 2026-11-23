"use client";

import * as React from "react";

const FAQ_ITEMS = [
  {
    q: "What inputs does Prospail require?",
    a: "Provide your business description, target market, and customer size to generate an initial structured ICP.",
  },
  {
    q: "How are prospect claims substantiated?",
    a: "Every research claim includes source links to public documents, career portals, or regulatory filings.",
  },
  {
    q: "Is human approval required before sending?",
    a: "Yes. Every drafted campaign requires human review and explicit manual approval before any email dispatches.",
  },
  {
    q: "How are prospect replies managed?",
    a: "Inbound replies are classified automatically and fed into a basic CRM pipeline with campaign analytics.",
  },
  {
    q: "Can discovered leads be exported?",
    a: "All discovered companies, contacts, fit scores, and source evidence export directly to standard CSV files.",
  },
];

export function FAQAccordion() {
  return (
    <section id="faq" className="py-24 px-[3%] border-b border-white/[0.06] w-full">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-16 items-start">
        {/* Left Column: Display Heading (8 words or fewer) */}
        <div className="md:col-span-5 md:sticky md:top-28">
          <h2 className="text-2xl sm:text-3xl font-medium text-[#FFFFFF] leading-tight tracking-tight">
            Answers to common operational inquiries.
          </h2>
          <p className="text-xs sm:text-sm text-[#EDEFF0]/70 mt-4 leading-relaxed font-normal max-w-sm">
            Core workflow mechanics, evidence validation rules, and platform capabilities.
          </p>
        </div>

        {/* Right Column: 5 native <details> rows, white 6% fill, 40px circular toggle, no borders */}
        <div className="md:col-span-7 flex flex-col gap-3">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={idx}
              className="group bg-white/[0.06] rounded-2xl p-5 select-none transition-colors"
            >
              <summary className="list-none flex items-center justify-between cursor-pointer font-medium text-[#FFFFFF] text-sm sm:text-base focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded-lg">
                <span>{item.q}</span>
                {/* 40px Circular Toggle */}
                <span
                  className="w-10 h-10 rounded-full bg-white/[0.08] flex items-center justify-center shrink-0 ml-4 group-hover:bg-white/[0.12] transition-colors"
                  aria-hidden="true"
                >
                  <i className="lni lni-chevron-down chevron-toggle text-xs text-[#EDEFF0]" />
                </span>
              </summary>
              <div className="text-[#EDEFF0]/75 text-xs sm:text-sm pt-4 leading-relaxed font-normal">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
