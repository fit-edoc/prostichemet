"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "../ui/Button";
import {
  BuildingOffice2Icon,
  ChevronRightIcon,
  EnvelopeIcon,
  ArrowUpRightIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { ProspectLead, BusinessProfile, IcpProfile } from "../../types";
import { getAvatarColor, getCompanyInitials } from "./dashboardUtils";

interface DashboardOverviewTabProps {
  leads: ProspectLead[];
  profiles: BusinessProfile[];
  icps: IcpProfile[];
  onOpenEmailDrawer: (lead: ProspectLead) => void;
  onDeleteLead: (leadId: number) => void;
  onNavigateToPipeline: () => void;
}

export function DashboardOverviewTab({
  leads,
  profiles,
  icps,
  onOpenEmailDrawer,
  onDeleteLead,
  onNavigateToPipeline,
}: DashboardOverviewTabProps) {
  const router = useRouter();

  const highFitCount = leads.filter((l) => (l.score || 0) >= 80).length;
  const contactableCount = leads.filter((l) => Boolean(l.contactEmail)).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-md bg-white shadow-xs space-y-1">
          <span className="text-xs text-zinc-500 font-medium block">Leads</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-medium text-zinc-950 tracking-tight">
              {leads.length}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-md bg-white shadow-xs space-y-1">
          <span className="text-xs text-zinc-500 font-medium block">High Fit (80%+)</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-medium text-zinc-950 tracking-tight">
              {highFitCount}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-md bg-white shadow-xs space-y-1">
          <span className="text-xs text-zinc-500 font-medium block">Contactable Emails</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-medium text-zinc-950 tracking-tight">
              {contactableCount}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-md bg-white shadow-xs space-y-1">
          <span className="text-xs text-zinc-500 font-medium block">ICPs</span>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-2xl font-medium text-zinc-950 tracking-tight">
              {icps.length}
            </span>
          </div>
        </div>
      </div>

      {profiles.length === 0 ? (
        <div className="p-8 rounded-md bg-white text-center space-y-4 shadow-xs">
          <BuildingOffice2Icon className="w-8 h-8 text-zinc-700 mx-auto" />
          <div>
            <h2 className="text-base text-zinc-950 font-medium">No Company Profile</h2>
            <p className="text-xs text-zinc-500 mt-1">
              Set up your company profile and target territory to start.
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => router.push("/onboarding")}
            rightIcon={<ChevronRightIcon className="w-3.5 h-3.5" />}
          >
            Start Setup
          </Button>
        </div>
      ) : (
        <div className="rounded-md bg-white shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-950">Recent Leads</h2>
            <button
              type="button"
              onClick={onNavigateToPipeline}
              className="text-xs text-zinc-600 hover:text-zinc-950 font-medium transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-zinc-100">
            {leads.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                No leads yet.
              </div>
            ) : (
              leads.slice(0, 6).map((lead) => {
                const websiteUrl =
                  lead.websiteLink ||
                  `https://${lead.companyName.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;
                const displayDomain = websiteUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
                const avatarStyle = getAvatarColor(lead.id || lead.companyName);
                const initials = getCompanyInitials(lead.companyName);

                return (
                  <div
                    key={lead.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAFA] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 rounded-md flex items-center justify-center text-xs font-medium shrink-0 ${avatarStyle}`}
                      >
                        {initials}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-medium text-zinc-950 truncate">
                            {lead.companyName}
                          </span>
                          <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-zinc-400 hover:text-zinc-800 truncate inline-flex items-center gap-0.5"
                          >
                            <span>{displayDomain}</span>
                            <ArrowUpRightIcon className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {lead.location || "Location unlisted"}
                          {lead.contactEmail ? ` · ${lead.contactEmail}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 text-[11px] font-medium">
                        {lead.score || 85}%
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenEmailDrawer(lead)}
                        title="Draft email"
                        className="p-1.5 rounded-md text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
                      >
                        <EnvelopeIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLead(lead.id)}
                        title="Delete lead"
                        className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
