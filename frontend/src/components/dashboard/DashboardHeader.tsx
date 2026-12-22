"use client";

import { UserProfileDropdown } from "../common/UserProfileDropdown";
import type { DashboardTab } from "./DashboardSidebar";

const titles: Record<DashboardTab, string> = {
  overview: "Overview",
  profile: "Company profile",
  icp: "Target profiles",
  pipeline: "CRM",
  research: "Research",
  rag: "Knowledge",
};

export function DashboardHeader({ activeTab, workspaceName }: { activeTab: DashboardTab; workspaceName?: string }) {
  return (
    <header className="flex min-h-20 shrink-0 items-center justify-between gap-4 px-5 sm:px-7 lg:px-9">
      <div className="min-w-0">
        <p className="workspace-muted truncate text-sm">{workspaceName || "Workspace"}</p>
        <h1 className="truncate text-2xl tracking-tight font-semibold">{titles[activeTab]}</h1>
      </div>
      <UserProfileDropdown />
    </header>
  );
}
