"use client";

import * as React from "react";
import { Button } from "../ui/Button";
import { UserProfileDropdown } from "../common/UserProfileDropdown";
import { Sparkle, Cpu } from "@phosphor-icons/react";
import { DashboardTab } from "./DashboardSidebar";

interface DashboardHeaderProps {
  activeTab: DashboardTab;
  workspaceName?: string;
  onRunResearch: () => void;
  isResearching: boolean;
  onGenerateIcp: () => void;
  isIcpGenerating: boolean;
}

export function DashboardHeader({
  activeTab,
  workspaceName,
  onRunResearch,
  isResearching,
  onGenerateIcp,
  isIcpGenerating,
}: DashboardHeaderProps) {
  const getTabTitle = (tab: DashboardTab) => {
    switch (tab) {
      case "overview":
        return "GTM Overview";
      case "profile":
        return "Business Profile";
      case "icp":
        return "AI ICP Generator";
      case "pipeline":
        return "Evidence Pipeline & CRM";
      case "research":
        return "Signal Detector Agent";
      case "rag":
        return "Web Scraping & RAG";
      default:
        return "Dashboard";
    }
  };

  return (
    <header className="h-14 px-6 border-b border-[#E6EAEC] bg-[#F4F6F7] flex items-center justify-between shrink-0 sticky top-0 z-20 select-none">
      {/* Left Breadcrumb & Window Dots (Matching Hero Section Preview) */}
      <div className="flex items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAEC]" />
        </div>
        <span className="font-medium text-[#0A0B0D]">
          {workspaceName || "Acme Outbound"}
        </span>
        <span className="text-[#0A0B0D]/30">/</span>
        <span className="text-[#0A0B0D]/60 truncate max-w-[200px]">
          {getTabTitle(activeTab)}
        </span>
      </div>

      {/* Right Controls & Status Badges */}
      <div className="flex items-center gap-3">
        <span className="px-2 py-0.5 rounded-[4px] bg-[#E6EAEC] text-[#0A0B0D] text-[11px] font-medium tracking-tight">
          Active Workspace
        </span>
        <span className="text-[#0A0B0D]/60 text-[11px] hidden sm:inline">
          CSV export enabled
        </span>

        {activeTab === "pipeline" && (
          <Button
            variant="primary"
            size="sm"
            onClick={onRunResearch}
            isLoading={isResearching}
            leftIcon={<Sparkle className="w-3.5 h-3.5" />}
          >
            Discover Signals
          </Button>
        )}

        {activeTab === "icp" && (
          <Button
            variant="primary"
            size="sm"
            onClick={onGenerateIcp}
            isLoading={isIcpGenerating}
            leftIcon={<Cpu className="w-3.5 h-3.5" />}
          >
            Synthesize ICP
          </Button>
        )}

        <UserProfileDropdown />
      </div>
    </header>
  );
}
