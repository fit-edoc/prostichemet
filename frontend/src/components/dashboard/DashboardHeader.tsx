"use client";

import * as React from "react";
import { Button } from "../ui/Button";
import { UserProfileDropdown } from "../common/UserProfileDropdown";
import { MagnifyingGlassIcon, CpuChipIcon } from "@heroicons/react/24/outline";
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
        return "Overview";
      case "profile":
        return "Company Profile";
      case "icp":
        return "ICP Engine";
      case "pipeline":
        return "Leads";
      case "research":
        return "Signal Research";
      case "rag":
        return "Knowledge Base";
      default:
        return "Dashboard";
    }
  };

  return (
    <header className="h-14 px-5 border-b border-zinc-200/70 bg-white flex items-center justify-between shrink-0 sticky top-0 z-20 select-none">
      <div className="flex items-center gap-2 text-sm min-w-0">
        <span className="font-medium text-zinc-950 truncate">
          {workspaceName || "Workspace"}
        </span>
        <span className="text-zinc-300">/</span>
        <h1 className="font-medium text-zinc-600 truncate">
          {getTabTitle(activeTab)}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        {activeTab === "pipeline" && (
          <Button
            variant="primary"
            size="sm"
            onClick={onRunResearch}
            isLoading={isResearching}
            leftIcon={<MagnifyingGlassIcon className="w-3.5 h-3.5" />}
          >
            Find Leads
          </Button>
        )}

        {activeTab === "icp" && (
          <Button
            variant="primary"
            size="sm"
            onClick={onGenerateIcp}
            isLoading={isIcpGenerating}
            leftIcon={<CpuChipIcon className="w-3.5 h-3.5" />}
          >
            Generate ICP
          </Button>
        )}

        <UserProfileDropdown />
      </div>
    </header>
  );
}
