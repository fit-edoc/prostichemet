"use client";

import { LineIcon } from "../common/LineIcon";
import { Button } from "../ui/Button";
import type { IcpProfile } from "../../types";

interface SignalResearchTabProps {
  activeIcp?: IcpProfile;
  targetAudience?: string | null;
  isLoading: boolean;
  loadFailed: boolean;
  hasBusinessProfile: boolean;
  isResearching: boolean;
  researchNotice: string;
  onRunResearch: () => void;
  researchBudgetText?: string;
  researchBudgetExhausted?: boolean;
}

export function SignalResearchTab({
  activeIcp, targetAudience, isLoading, loadFailed, hasBusinessProfile, isResearching,
  researchNotice, onRunResearch, researchBudgetText, researchBudgetExhausted,
}: SignalResearchTabProps) {
  const profileTitle = isLoading ? "Loading target profiles" : loadFailed
    ? "Could not load target profiles" : activeIcp?.title || "No target profile yet";

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h2 className="text-3xl font-semibold tracking-tight">Lead research</h2>
        <p className="workspace-muted mt-2">Find companies and check their official websites against your target profile.</p>
      </div>
      <section className="workspace-preview rounded-xl p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="workspace-muted text-sm">Target profile</p>
            <h3 className="mt-1 text-xl font-semibold">{profileTitle}</h3>
            {activeIcp && targetAudience && <p className="workspace-text mt-2">{targetAudience}</p>}
          </div>
          <Button
            onClick={onRunResearch}
            disabled={Boolean(activeIcp && researchBudgetExhausted)}
            isLoading={isResearching || isLoading}
            leftIcon={<LineIcon name="search-1" />}
          >
            {loadFailed ? "Retry loading profiles" : activeIcp ? "Find Leads" : hasBusinessProfile ? "Create a target profile" : "Set up your company"}
          </Button>
        </div>
        {researchBudgetText && <p className="workspace-muted mt-4 text-sm">{researchBudgetText}</p>}
        {researchBudgetExhausted && <p className="workspace-text mt-1 text-sm">Live research is paused. You can still review saved leads and the CRM example.</p>}
      </section>

      <section className="workspace-section pt-6">
        <h3 className="text-xl font-semibold">Latest run</h3>
        <p role="status" className="workspace-muted mt-3 leading-relaxed">
          {isResearching ? "Finding companies and checking sources." : researchNotice || "Run research to see how many companies were proposed, crawled, qualified, and saved."}
        </p>
      </section>
    </div>
  );
}
