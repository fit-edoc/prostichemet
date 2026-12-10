"use client";

import * as React from "react";
import { Button } from "../ui/Button";
import { MagnifyingGlassIcon, CheckIcon } from "@heroicons/react/24/outline";
import { IcpProfile, BusinessProfile } from "../../types";

interface SignalResearchTabProps {
  icps: IcpProfile[];
  profiles: BusinessProfile[];
  isResearching: boolean;
  researchNotice: string;
  onRunResearch: () => void;
}

export function SignalResearchTab({
  icps,
  profiles,
  isResearching,
  researchNotice,
  onRunResearch,
}: SignalResearchTabProps) {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-medium tracking-tight text-zinc-950">
          Signal Research
        </h2>
        <p className="text-xs text-zinc-500 mt-1 font-normal tracking-tight">
          Discover qualified accounts matching your active ICP.
        </p>
      </div>

      <div className="p-5 rounded-md bg-white shadow-xs space-y-4">
        <div className="space-y-2">
          <span className="text-xs text-zinc-500 font-medium block">
            Active ICP
          </span>
          <div className="p-3 rounded-md bg-[#FAFAFA] flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-950 tracking-tight">
                {icps.length > 0 ? icps[0].title : "Default B2B Tech ICP"}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5 font-normal tracking-tight">
                {profiles.length > 0 ? profiles[0].targetAudience : "B2B Decision Makers"}
              </p>
            </div>
            <span className="bg-zinc-100 text-zinc-700 rounded-md py-0.5 px-2 text-[10px] font-medium">
              Ready
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-zinc-100">
          <span className="text-xs text-zinc-500 font-medium block">
            Signals Tracked
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-700 font-normal">
            <div className="p-2.5 rounded-md bg-[#FAFAFA] flex items-center gap-2">
              <CheckIcon className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
              <span>Funding Rounds</span>
            </div>
            <div className="p-2.5 rounded-md bg-[#FAFAFA] flex items-center gap-2">
              <CheckIcon className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
              <span>Leadership Hires</span>
            </div>
            <div className="p-2.5 rounded-md bg-[#FAFAFA] flex items-center gap-2">
              <CheckIcon className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
              <span>Tech &amp; Outbound Stack</span>
            </div>
            <div className="p-2.5 rounded-md bg-[#FAFAFA] flex items-center gap-2">
              <CheckIcon className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
              <span>Hiring Expansion</span>
            </div>
          </div>
        </div>

        {researchNotice && (
          <p role="status" className="text-xs text-zinc-600">{researchNotice}</p>
        )}
        <div className="pt-2 flex justify-end">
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
    </div>
  );
}
