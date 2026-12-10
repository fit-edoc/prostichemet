"use client";

import * as React from "react";
import { Button } from "../ui/Button";
import {
  MagnifyingGlassIcon,
  ArrowUpRightIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  EnvelopeIcon,
  BuildingOffice2Icon,
  MapPinIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { ProspectLead, BusinessProfile } from "../../types";
import { getAvatarColor, getCompanyInitials } from "./dashboardUtils";

// Kept for backward compatibility with Overview imports if referenced elsewhere
export function LinkedInIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

export function GmailIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return <EnvelopeIcon className={className} />;
}

export function GoogleMapsIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return <MapPinIcon className={className} />;
}

interface CrmPipelineTabProps {
  leads: ProspectLead[];
  leadSearch: string;
  setLeadSearch: (val: string) => void;
  isResearching: boolean;
  onRunResearch: () => void;
  activeProfile: BusinessProfile | null;
  profiles: BusinessProfile[];
  region: string;
  targetAudience: string;
  onNavigateToProfile: () => void;
  onUpdateLeadStatus: (leadId: number, status: ProspectLead["status"]) => void;
  onDeleteLead: (leadId: number) => void;
  onDeleteAllLeads: () => void;
  onOpenEmailDrawer: (lead: ProspectLead) => void;
}

export function CrmPipelineTab({
  leads,
  leadSearch,
  setLeadSearch,
  isResearching,
  onRunResearch,
  activeProfile,
  profiles,
  region,
  onUpdateLeadStatus,
  onDeleteLead,
  onDeleteAllLeads,
  onOpenEmailDrawer,
}: CrmPipelineTabProps) {
  const [copiedEmailAddress, setCopiedEmailAddress] = React.useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = React.useState(false);

  const handleCopyLeadEmail = (email: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(email);
    setCopiedEmailAddress(email);
    setTimeout(() => setCopiedEmailAddress(null), 2000);
  };

  const filteredLeads = leads.filter(
    (l) =>
      l.companyName.toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.contactName || l.ownerName || "").toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.location || "").toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.contactEmail || "").toLowerCase().includes(leadSearch.toLowerCase())
  );

  const activeTerritory = activeProfile?.region || profiles[0]?.region || region;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-zinc-950 tracking-tight">
            Leads
          </h2>
          <p className="text-xs text-zinc-500">
            {filteredLeads.length} total · {activeTerritory}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <MagnifyingGlassIcon className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search leads..."
              value={leadSearch}
              onChange={(e) => setLeadSearch(e.target.value)}
              className="bg-white rounded-md py-1.5 pl-8 pr-3 text-xs text-zinc-900 shadow-xs focus:outline-none focus:ring-1 focus:ring-zinc-300 w-48 sm:w-56"
            />
          </div>

          {leads.length > 0 && !confirmDeleteAll && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDeleteAll(true)}
              leftIcon={<TrashIcon className="w-3.5 h-3.5" />}
            >
              Delete All
            </Button>
          )}

          {leads.length > 0 && confirmDeleteAll && (
            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-md shadow-xs">
              <button
                type="button"
                onClick={() => {
                  onDeleteAllLeads();
                  setConfirmDeleteAll(false);
                }}
                className="text-xs font-medium text-zinc-950 hover:underline px-1.5 py-0.5 cursor-pointer"
              >
                Confirm ({leads.length})
              </button>
              <span className="text-zinc-300">|</span>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="text-xs text-zinc-500 hover:text-zinc-900 px-1.5 py-0.5 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={onRunResearch}
            isLoading={isResearching}
            leftIcon={<MagnifyingGlassIcon className="w-3.5 h-3.5" />}
          >
            Find Leads
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-md shadow-xs overflow-hidden">
        <table className="w-full table-fixed text-left text-xs border-collapse">
          <thead className="bg-[#FAFAFA] border-b border-zinc-200/70 text-zinc-500 text-[11px] font-medium">
            <tr>
              <th className="py-2.5 px-3 w-[22%]">Company</th>
              <th className="py-2.5 px-3 w-[22%]">Contact</th>
              <th className="py-2.5 px-3 w-[15%]">Location</th>
              <th className="py-2.5 px-3 w-[19%]">Evidence</th>
              <th className="py-2.5 px-3 w-[7%]">Fit</th>
              <th className="py-2.5 px-3 w-[9%]">Status</th>
              <th className="py-2.5 px-3 w-[6%] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filteredLeads.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-zinc-500">
                  <BuildingOffice2Icon className="w-7 h-7 text-zinc-300 mx-auto mb-2" />
                  <p className="text-xs font-medium text-zinc-700">No leads found.</p>
                </td>
              </tr>
            ) : (
              filteredLeads.map((lead) => {
                const websiteUrl =
                  lead.websiteLink ||
                  `https://${lead.companyName.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;
                const displayWebsite = websiteUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  lead.location || lead.companyName
                )}`;
                const avatarStyle = getAvatarColor(lead.id || lead.companyName);
                const initials = getCompanyInitials(lead.companyName);
                const score = lead.score || 85;
                const domainHasMx = lead.domainHasMx;
                const hasEmail = Boolean(lead.contactEmail);
                const contactLinkedinUrl =
                  lead.contactLinkedin && lead.contactLinkedin.startsWith("http")
                    ? lead.contactLinkedin
                    : lead.contactLinkedin
                      ? `https://${lead.contactLinkedin}`
                      : null;

                const firstSignal =
                  Array.isArray(lead.signals) && lead.signals.length > 0
                    ? lead.signals[0]
                    : lead.evidence?.painPointMatch || "";

                return (
                  <tr key={lead.id} className="hover:bg-[#FAFAFA] transition-colors">
                    <td className="py-3 px-3 align-middle">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-md flex items-center justify-center text-[11px] font-medium shrink-0 ${avatarStyle}`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-950 truncate">
                            {lead.companyName}
                          </div>
                          <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-zinc-400 hover:text-zinc-800 inline-flex items-center gap-0.5 max-w-full truncate"
                          >
                            <span className="truncate">{displayWebsite}</span>
                            <ArrowUpRightIcon className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-zinc-900 truncate">
                            {lead.contactName || lead.ownerName || "Contact"}
                          </span>
                          {contactLinkedinUrl && (
                            <a
                              href={contactLinkedinUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="LinkedIn"
                              className="text-zinc-400 hover:text-zinc-900 shrink-0"
                            >
                              <LinkedInIcon className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        {hasEmail ? (
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11px] text-zinc-500 truncate">
                              {lead.contactEmail}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleCopyLeadEmail(lead.contactEmail!, e)}
                              title={domainHasMx === true ? "Domain can receive mail" : "Copy email"}
                              className="text-zinc-400 hover:text-zinc-900 shrink-0 cursor-pointer"
                            >
                              {copiedEmailAddress === lead.contactEmail ? (
                                <CheckIcon className="w-3 h-3 text-zinc-900" />
                              ) : (
                                <ClipboardDocumentIcon className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-zinc-400">No email</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 max-w-full truncate"
                      >
                        <MapPinIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">{lead.location || "Unlisted"}</span>
                      </a>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <p className="text-[11px] text-zinc-600 line-clamp-2 leading-snug">
                        {firstSignal || "—"}
                      </p>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium ${
                          score >= 85
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {score}%
                      </span>
                    </td>

                    <td className="py-3 px-3 align-middle">
                      <select
                        value={lead.status}
                        onChange={(e) =>
                          onUpdateLeadStatus(lead.id, e.target.value as ProspectLead["status"])
                        }
                        className="w-full bg-[#FAFAFA] border-b border-zinc-200 rounded-md py-1 px-1.5 text-[11px] font-medium text-zinc-800 focus:outline-none cursor-pointer"
                      >
                        <option value="New">New</option>
                        <option value="Contacted">Contacted</option>
                        <option value="Qualified">Qualified</option>
                        <option value="Meeting Booked">Meeting Booked</option>
                        <option value="Replied">Replied</option>
                        <option value="Unresponsive">Unresponsive</option>
                      </select>
                    </td>

                    <td className="py-3 px-3 align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenEmailDrawer(lead)}
                          title="Draft Email"
                          className="p-1.5 rounded-md text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
                        >
                          <EnvelopeIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLead(lead.id)}
                          title="Delete Lead"
                          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
