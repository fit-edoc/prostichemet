"use client";

import Link from "next/link";
import { useState } from "react";
import { PixelLogo } from "../common/PixelLogo";
import { LineIcon } from "../common/LineIcon";

export type DashboardTab = "overview" | "profile" | "icp" | "pipeline" | "research" | "rag";

const navigation: { id: DashboardTab; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "bar-chart-4" },
  { id: "pipeline", label: "CRM", icon: "briefcase-1" },
  { id: "research", label: "Research", icon: "search-1" },
  { id: "profile", label: "Company", icon: "buildings-1" },
  { id: "icp", label: "Target profiles", icon: "target-user" },
  { id: "rag", label: "Knowledge", icon: "books-2" },
];

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  setActiveTab: (tab: DashboardTab) => void;
  onLogout: () => void;
}

export function DashboardSidebar({ activeTab, setActiveTab, onLogout }: DashboardSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`workspace-sidebar shrink-0 rounded-3xl m-3 md:mr-0 md:flex md:flex-col md:overflow-y-auto ${collapsed ? "md:w-[80px]" : "md:w-[224px]"}`}>
      <div className={`flex min-h-16 items-center justify-between px-4 ${collapsed ? "md:flex-col md:pt-4" : "md:px-5"}`}>
        <Link href="/" aria-label="Prospail home" className="flex items-center gap-2.5 font-semibold">
          <PixelLogo size={23} />
          {!collapsed && <span className="text-lg">Prospail</span>}
        </Link>
        <button type="button" className="workspace-icon-button hidden md:inline-flex" onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
          <LineIcon name={collapsed ? "arrow-right" : "chevron-left"} />
        </button>
      </div>
      <nav aria-label="Workspace" className="flex gap-1 overflow-x-auto px-3 pb-2 md:flex-col md:overflow-visible md:px-3.5 md:py-5">
        {navigation.map(({ id, label, icon }) => (
          <button key={id} type="button" onClick={() => setActiveTab(id)} aria-current={activeTab === id ? "page" : undefined}
            title={label} className={`workspace-nav-button shrink-0 ${collapsed ? "md:justify-center" : ""}`}>
            <LineIcon name={icon} />
            <span className={collapsed ? "md:sr-only" : ""}>{label}</span>
          </button>
        ))}
      </nav>
      <div className="mt-auto hidden p-3.5 md:block">
        <button type="button" onClick={onLogout} title="Sign out" className={`workspace-nav-button w-full ${collapsed ? "justify-center" : ""}`}>
          <LineIcon name="exit" />
          <span className={collapsed ? "sr-only" : ""}>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
