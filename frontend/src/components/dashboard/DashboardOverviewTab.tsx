"use client";

import { ChoiceMenu } from "../ui/ChoiceMenu";
import Link from "next/link";
import { useState } from "react";
import { Button } from "../ui/Button";
import { ArrowRight, EnvelopeSimple, Trophy, UsersThree } from "@phosphor-icons/react";
import type { ProspectLead, BusinessProfile, IcpProfile } from "../../types";
import { getAvatarColor, getCompanyInitials } from "./dashboardUtils";

interface DashboardOverviewTabProps {
  leads: ProspectLead[];
  profiles: BusinessProfile[];
  icps: IcpProfile[];
  onNavigateToPipeline: () => void;
  onNavigateToResearch: () => void;
}

function dayKey(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

function ActivityMap({ leads }: { leads: ProspectLead[] }) {
  const [weeks, setWeeks] = useState(20);
  const [selection, setSelection] = useState<number>();
  const today = new Date();
  const end = dayKey(today);
  const day = 86400000;
  const start = end - ((weeks - 1) * 7 + (today.getDay() + 6) % 7) * day;
  const counts = new Map<number, number>();
  for (const lead of leads) {
    if (!lead.createdAt) continue;
    const key = dayKey(new Date(lead.createdAt));
    if (key >= start && key <= end) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const format = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const days = Array.from({ length: weeks * 7 }, (_, index) => start + index * day);
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const selected = selection ?? end;

  return (
    <section className="bento-card workspace-paper rounded-3xl col-span-full lg:col-span-8">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Lead activity</h2>
        <ChoiceMenu label="Activity period" value={String(weeks)} className="rounded-full"
          onChange={(value) => { setWeeks(Number(value)); setSelection(undefined); }}
          options={[12, 20, 26].map((size) => ({ value: String(size), label: size + " weeks" }))} />
      </div>
      <p className="workspace-muted mb-5 text-sm">{total} leads added · {format.format(start)} – {format.format(end)}</p>
      <div className="flex items-stretch gap-3">
        <div className="workspace-muted flex flex-col justify-between text-xs">
          <span>Mon</span><span>Thu</span><span>Sun</span>
        </div>
        <div className="activity-grid flex-1">
          {days.map((key) => {
            if (key > end) return <span key={key} />;
            const count = counts.get(key) ?? 0;
            const label = format.format(key) + " · " + count + " leads";
            return <button key={key} type="button" title={label} aria-label={label}
              className="activity-cell cursor-pointer hover:opacity-70" data-level={Math.min(count, 4)}
              onMouseEnter={() => setSelection(key)} onClick={() => setSelection(key)}
              onFocus={() => setSelection(key)} />;
          })}
        </div>
      </div>
      <div className="workspace-muted mt-5 flex flex-wrap justify-between gap-2 text-xs">
        <span>{format.format(selected)} · {counts.get(selected) ?? 0} added</span>
        <span className="flex items-center gap-1.5">0
          {[0, 1, 2, 3, 4].map((level) => <span key={level} className="activity-cell w-3" data-level={level} />)}
          4+
        </span>
      </div>
    </section>
  );
}

export function DashboardOverviewTab({
  leads, profiles, icps, onNavigateToPipeline, onNavigateToResearch,
}: DashboardOverviewTabProps) {
  const stages = ["New", "Qualified", "Contacted", "Replied", "Meeting Booked", "Won", "Bad Fit", "Unresponsive"];
  const metrics = [
    { label: "Saved leads", value: leads.length, icon: UsersThree, color: "#24939c" },
    { label: "With email", value: leads.filter((lead) => lead.contactEmail).length, icon: EnvelopeSimple, color: "#9674ee" },
    { label: "Won", value: leads.filter((lead) => lead.status === "Won").length, icon: Trophy, color: "#ee9b32" },
  ];
  const top = leads.filter((lead) => !["Bad Fit", "Won", "Unresponsive"].includes(lead.status))
    .sort((a, b) => (b.fitScore ?? b.score) - (a.fitScore ?? a.score)).slice(0, 5);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-2 gap-[15px] lg:grid-cols-12">
      <section className="workspace-paper col-span-full overflow-hidden rounded-3xl shadow-sm">
        <div className="alpine-frame h-16 sm:h-24" aria-hidden="true" />
        <div className="workspace-ink flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
          <div className="min-w-0">
            <h2 className="break-words text-3xl tracking-[-.045em]">{profiles[0]?.companyName || "Your workspace"}</h2>
            <p className="workspace-text mt-2 text-sm">{profiles[0]?.region || "All regions"} &middot; {icps.length} target {icps.length === 1 ? "profile" : "profiles"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" onClick={onNavigateToPipeline}>Open CRM</Button>
            {profiles.length ? <Button onClick={onNavigateToResearch} rightIcon={<ArrowRight />}>Find leads</Button>
              : <Link className="workspace-accent rounded-full px-4 py-3" href="/onboarding">Set up company</Link>}
          </div>
        </div>
      </section>
      <div className="col-span-full grid grid-cols-3 gap-[15px]">
          {metrics.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="overview-metric workspace-paper workspace-ink rounded-2xl p-3 sm:rounded-3xl sm:p-6">
              <Icon size={26} color={color} weight="fill" />
              <h3 className="workspace-muted mt-4 text-xs sm:text-base">{label}</h3>
              <p className="mt-1 text-3xl tracking-tight tabular-nums sm:text-4xl">{value}</p>
            </div>
          ))}
      </div>
      <ActivityMap leads={leads} />
      <section className="bento-card workspace-paper col-span-full rounded-3xl lg:col-span-4">
        <h2 className="mb-5 text-lg font-semibold">Pipeline stages</h2>
        <ul className="space-y-3">
          {stages.map((stage) => {
            const count = leads.filter((lead) => lead.status === stage).length;
            return <li key={stage} className="flex items-center gap-3 text-sm">
              <span className="workspace-text w-28">{stage}</span>
              <div className="workspace-canvas h-2 flex-1 rounded-full">
                <div className="h-full rounded-full bg-[#62b7c1]" style={{ width: count / (leads.length || 1) * 100 + "%" }} />
              </div>
              <span className="tabular-nums">{count}</span>
            </li>;
          })}
        </ul>
      </section>
      <section className="bento-card workspace-paper col-span-full rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Top active leads</h2>
          <Button variant="ghost" onClick={onNavigateToPipeline}>View CRM</Button>
        </div>
        {top.length === 0 && <p className="workspace-muted mt-3">{icps.length ? "Paste an enquiry or upload a CSV in the CRM to score new leads." : "Create a target profile to start scoring enquiries."}</p>}
        <ul>
          {top.map((lead) => (
            <li key={lead.id} className="mt-4 flex items-center gap-3">
              <span className={getAvatarColor(lead.companyName)}>{getCompanyInitials(lead.companyName)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{lead.companyName}</p>
                <p className="workspace-muted truncate text-sm">{lead.location || "Location unlisted"}</p>
              </div>
              <span className="workspace-muted hidden sm:block">{lead.status}</span>
              <span className="w-20 text-right tabular-nums">{lead.fitScore ?? lead.score ?? 0}/100</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
