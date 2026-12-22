"use client";

import { ChoiceMenu } from "../ui/ChoiceMenu";
import { LineIcon } from "../common/LineIcon";

import * as React from "react";
import { Button } from "../ui/Button";
import { ProspectLead, BusinessProfile, ICPProfile } from "../../types";
import { ManualIntake } from "./ManualIntake";
import { getAvatarColor, getCompanyInitials } from "./dashboardUtils";

const exampleLead: ProspectLead = {
  id: -1,
  workspaceId: 0,
  icpProfileId: 0,
  companyName: "iThink Logistics",
  industry: "Logistics",
  location: "Mumbai, Maharashtra, India",
  websiteLink: "https://www.ithinklogistics.com/",
  status: "New",
  score: 0,
  evidence: {
    industry: {
      url: "https://www.ithinklogistics.com/",
      quote: "iThink Logistics shipping solutions are designed to help",
    },
  },
};

interface CrmPipelineTabProps {
  intakeIcp?: ICPProfile;
  onIntakeComplete: () => void;
  leads: ProspectLead[];
  showExample: boolean;
  onShowExample: (show: boolean) => void;
  leadSearch: string;
  setLeadSearch: (val: string) => void;
  isResearching: boolean;
  onRunResearch: () => void;
  researchBudgetText?: string;
  researchBudgetExhausted?: boolean;
  activeProfile: BusinessProfile | null;
  profiles: BusinessProfile[];
  region: string;
  targetAudience: string;
  onNavigateToProfile: () => void;
  onUpdateLeadStatus: (leadId: number, status: ProspectLead["status"]) => Promise<unknown>;
  onDeleteLead: (leadId: number) => void;
  onDeleteAllLeads: () => void;
  onOpenEmailDrawer: (lead: ProspectLead) => void;
}

export function CrmPipelineTab({
  intakeIcp,
  onIntakeComplete,
  leads,
  showExample,
  onShowExample,
  leadSearch,
  setLeadSearch,
  isResearching,
  onRunResearch,
  researchBudgetText,
  researchBudgetExhausted,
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
  const [statusError, setStatusError] = React.useState("");
  const [pendingStatus, setPendingStatus] = React.useState<number>();

  async function changeStatus(lead: ProspectLead, status: ProspectLead["status"]) {
    setStatusError("");
    setPendingStatus(lead.id);
    try {
      await onUpdateLeadStatus(lead.id, status);
    } catch (error) {
      setStatusError(typeof error === "string" ? error : `Could not update ${lead.companyName}.`);
    } finally {
      setPendingStatus(undefined);
    }
  }

  const handleCopyLeadEmail = (email: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(email);
    setCopiedEmailAddress(email);
    setTimeout(() => setCopiedEmailAddress(null), 2000);
  };

  const filteredLeads = (showExample ? [exampleLead] : leads).filter(
    (l) =>
      l.companyName.toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.contactName || l.ownerName || "").toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.location || "").toLowerCase().includes(leadSearch.toLowerCase()) ||
      (l.contactEmail || "").toLowerCase().includes(leadSearch.toLowerCase())
  );

  const activeTerritory = activeProfile?.region || profiles[0]?.region || region;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl font-semibold workspace-ink tracking-tight">
            Lead pipeline
          </h2>
          <p className="text-sm workspace-muted">
            {showExample ? "Read-only example from the MeraProfit research test." : `${leads.length} saved companies. Target region: ${activeTerritory}.`}
          </p>
        </div>

        <div role="group" aria-label="Lead controls" className="crm-toolbar workspace-paper rounded-3xl flex w-full items-center gap-3 p-3 flex-wrap">
          <div className="relative flex-auto w-full sm:w-56 sm:max-w-md sm:mr-auto">
            <LineIcon name="search-1" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search leads"
              placeholder="Search leads..."
              value={leadSearch}
              onChange={(e) => setLeadSearch(e.target.value)}
              className="rounded-full py-2 pl-9 pr-3 text-sm workspace-ink w-full"
            />
          </div>

          {!showExample && leads.length > 0 && !confirmDeleteAll && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDeleteAll(true)}
              className="crm-danger"
              leftIcon={<LineIcon name="trash-3" className="w-3.5 h-3.5" />}
            >
              Delete All
            </Button>
          )}

          {!showExample && leads.length > 0 && confirmDeleteAll && (
            <div className="flex items-center gap-1.5 workspace-canvas p-1 rounded-full">
              <button
                type="button"
                onClick={() => {
                  onDeleteAllLeads();
                  setConfirmDeleteAll(false);
                }}
                className="crm-danger text-sm font-medium rounded-full px-3 py-2 cursor-pointer"
              >
                Confirm ({leads.length})
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="text-sm workspace-muted workspace-hover px-1.5 py-0.5 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {showExample ? (
            <Button variant="secondary" onClick={() => onShowExample(false)}>Back to live CRM</Button>
          ) : <>
          {researchBudgetText && <span className="self-center text-sm workspace-muted">{researchBudgetText}</span>}
          <Button
            variant="primary"
            size="sm"
            onClick={onRunResearch}
            disabled={researchBudgetExhausted}
            isLoading={isResearching}
            leftIcon={<LineIcon name="search-1" className="w-3.5 h-3.5" />}
          >
            Find Leads
          </Button>
          </>}
        </div>
      </div>

      {!showExample && <ManualIntake icp={intakeIcp} onComplete={onIntakeComplete} />}
      {statusError && <p role="alert" className="workspace-ink">{statusError}</p>}

      <div className="workspace-paper workspace-table-scroll">
        <table className="w-full table-fixed text-left text-sm border-collapse">
          <thead className="workspace-canvas border-b workspace-rule workspace-muted text-sm font-medium">
            <tr>
              <th className="py-3.5 px-3 w-[18%]">Company</th>
              <th className="py-3.5 px-3 w-[20%]">Contact</th>
              <th className="py-3.5 px-3 w-[12%]">Location</th>
              <th className="py-3.5 px-3 w-[20%]">Evidence</th>
              <th className="py-3.5 px-3 w-[7%]">Score</th>
              <th className="py-3.5 px-3 w-[13%]">Status</th>
              <th className="py-3.5 px-3 w-[10%] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {filteredLeads.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center workspace-muted">
                  <LineIcon name="buildings-1" className="w-7 h-7 workspace-muted mx-auto mb-2" />
                  <p className="text-base font-medium workspace-text">{leadSearch ? "No matching leads" : "No leads in this workspace yet"}</p>
                  {!leadSearch && !showExample && (
                    <>
                      <p className="mt-2 text-sm">Review an example from a previous crawl.</p>
                      <Button className="mt-4" variant="secondary" onClick={() => onShowExample(true)}>View CRM example</Button>
                    </>
                  )}
                </td>
              </tr>
            ) : (
              filteredLeads.map((lead) => {
                const websiteUrl = lead.websiteLink;
                const displayWebsite = websiteUrl?.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  lead.location || lead.companyName
                )}`;
                const avatarStyle = getAvatarColor(lead.id || lead.companyName);
                const initials = getCompanyInitials(lead.companyName);
                const score = lead.fitScore ?? lead.score ?? 0;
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
                    : lead.evidence?.industry?.quote || lead.evidence?.painPointMatch || "";
                const manual = lead.evidence?.manual;
                const sourceUrl = manual?.sourceUrl || lead.evidence?.industry?.url;

                return (
                  <tr key={lead.id} className="workspace-hover transition-colors">
                    <td className="py-4 px-3 align-middle">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-md flex items-center justify-center text-sm font-medium shrink-0 ${avatarStyle}`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium workspace-ink truncate">
                            {lead.companyName}
                          </div>
                          {websiteUrl && <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm workspace-muted workspace-hover inline-flex items-center gap-0.5 max-w-full truncate"
                          >
                            <span className="truncate">{displayWebsite}</span>
                            <LineIcon name="arrow-angular-top-right" className="shrink-0" />
                          </a>}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-3 align-middle">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium workspace-ink truncate">
                            {lead.contactName || lead.ownerName || "Contact"}
                          </span>
                          {contactLinkedinUrl && (
                            <a
                              href={contactLinkedinUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="LinkedIn"
                              className="workspace-muted workspace-hover shrink-0"
                            >
                              <LineIcon name="linkedin" />
                            </a>
                          )}
                        </div>
                        {hasEmail ? (
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-sm workspace-muted truncate">
                              {lead.contactEmail}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleCopyLeadEmail(lead.contactEmail!, e)}
                              title={domainHasMx === true ? "Domain can receive mail" : "Copy email"}
                              className="workspace-muted workspace-hover shrink-0 cursor-pointer"
                            >
                              {copiedEmailAddress === lead.contactEmail ? (
                                <LineIcon name="check" className="w-3 h-3 workspace-ink" />
                              ) : (
                                <LineIcon name="file-multiple" className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm workspace-muted">No email</span>
                        )}
                      </div>
                    </td>

                    <td className="py-4 px-3 align-middle">
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="workspace-text workspace-hover inline-flex items-center gap-1 max-w-full truncate"
                      >
                        <LineIcon name="map-marker-1" className="w-3.5 h-3.5 workspace-muted shrink-0" />
                        <span className="truncate">{lead.location || "Unlisted"}</span>
                      </a>
                    </td>

                    <td className="py-4 px-3 align-middle">
                      {manual && <p className="font-medium">{manual.service}</p>}
                      <p className="text-sm workspace-text line-clamp-2 leading-snug" title={firstSignal}>{firstSignal || "Evidence unlisted"}</p>
                      {manual && (manual.date || manual.budget) && <p className="workspace-muted">{[manual.date, manual.budget].filter(Boolean).join(" · ")}</p>}
                      {sourceUrl && (
                        <a href={sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2">
                          Source <LineIcon name="arrow-angular-top-right" />
                        </a>
                      )}
                    </td>

                    <td className="py-4 px-3 align-middle">
                      <span className="text-sm font-semibold tabular-nums" title={lead.fitReasons?.join("; ")}>
                        {showExample ? "Unscored" : `${score}%`}
                      </span>
                    </td>

                    <td className="py-4 px-3 align-middle">
                      {showExample ? "New" : <ChoiceMenu
                        label={`Status for ${lead.companyName}`}
                        value={lead.status}
                        disabled={pendingStatus !== undefined}
                        className="w-full"
                        onChange={(status) => void changeStatus(lead, status as ProspectLead["status"])}
                        options={["New", "Contacted", "Qualified", "Meeting Booked", "Replied", "Unresponsive", "Won", "Bad Fit"]
                          .map((value) => ({ value, label: value === "Bad Fit" ? "Bad fit" : value }))}
                      />}
                    </td>

                    <td className="py-4 px-3 align-middle text-right">
                      {!showExample && <div className="crm-actions inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenEmailDrawer(lead)}
                          title="Draft Email"
                          className="p-1.5 rounded-md workspace-text workspace-hover workspace-hover transition-colors cursor-pointer"
                        >
                          <LineIcon name="envelope-1" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLead(lead.id)}
                          title="Delete Lead"
                          className="p-1.5 rounded-md workspace-muted workspace-hover workspace-hover transition-colors cursor-pointer"
                        >
                          <LineIcon name="trash-3" className="w-3.5 h-3.5" />
                        </button>
                      </div>}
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
