"use client";

import * as React from "react";

const FAQ_ITEMS = [
  { q: "Do I need a list of leads to get started?", a: "Start with your own website or describe your business. Review the target customer profile Prospail creates, then select Find Leads." },
  { q: "Where does Prospail find leads?", a: "Public discovery searches a curated company catalog. When AI search is enabled, Prospail can also look for prospects online. It checks official websites for company identity, industry and location before saving matches." },
  { q: "Does every lead include an email address?", a: "Contact details depend on available evidence. A company can match your target profile even when its website lists no email address." },
  { q: "How does cold outreach work?", a: "Open a lead in the CRM and choose the envelope icon. Prospail drafts a personalized subject and message using your offer and the lead?s evidence. Review the draft and copy it into your email client to send." },
  { q: "What can I track in the CRM?", a: "Review lead scores and sources, mark who you contacted, and record replies, meetings, wins and poor fits. The dashboard summarizes activity and lead status." },
  { q: "Can I bring my own enquiries?", a: "Yes. Paste a post or upload up to five CSV rows at a time. Preview the request and its supporting quote before saving it to the CRM." },
];

export function FAQAccordion() {
  return (
    <section id="faq" className="py-24 px-[3%] border-b border-white/[0.06] w-full">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-16 items-start">
        {/* Left Column: Display Heading (8 words or fewer) */}
        <div className="md:col-span-5 md:sticky md:top-28">
          <h2 className="text-2xl sm:text-3xl font-medium text-[#141719] leading-tight tracking-tight">
            Frequently asked questions
          </h2>
          
        </div>

        {/* Right Column: 6 native <details> rows, white 6% fill, 40px circular toggle, no borders */}
        <div className="md:col-span-7 flex flex-col gap-3">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={idx}
              className="group bg-[#fafafa] rounded-2xl p-5 select-none transition-colors"
            >
              <summary className="list-none flex items-center justify-between cursor-pointer font-medium text-[#141719] text-sm sm:text-base focus-visible:ring-2 focus-visible:ring-[#B9E4E8] focus-visible:outline-none rounded-lg">
                <span>{item.q}</span>
                {/* 40px Circular Toggle */}
                <span
                  className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 ml-4 group-hover:bg-[#b9e4e8] transition-colors"
                  aria-hidden="true"
                >
                  <i className="lni lni-chevron-down chevron-toggle text-xs text-black" />
                </span>
              </summary>
              <div className="text-[#53585d] text-base pt-4 leading-relaxed font-normal">
                {item.a}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
