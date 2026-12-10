"use client";

import * as React from "react";
import Link from "next/link";
import { PixelLogo } from "../common/PixelLogo";
import {
  Squares2X2Icon,
  BuildingOffice2Icon,
  ViewfinderCircleIcon,
  UsersIcon,
  CpuChipIcon,
  CircleStackIcon,
  ArrowRightStartOnRectangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";

export type DashboardTab = "overview" | "profile" | "icp" | "pipeline" | "research" | "rag";

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  setActiveTab: (tab: DashboardTab) => void;
  profilesCount: number;
  icpsCount: number;
  leadsCount: number;
  knowledgeDocsCount: number;
  companyName?: string;
  onLogout: () => void;
}

export function DashboardSidebar({
  activeTab,
  setActiveTab,
  profilesCount,
  icpsCount,
  leadsCount,
  knowledgeDocsCount,
  companyName,
  onLogout,
}: DashboardSidebarProps) {
  const [collapsed, setCollapsed] = React.useState(false);

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    count?: number | string;
  }> = [
    { id: "overview", label: "Overview", icon: Squares2X2Icon },
    { id: "pipeline", label: "Leads", icon: UsersIcon, count: leadsCount > 0 ? leadsCount : undefined },
    { id: "profile", label: "Company", icon: BuildingOffice2Icon, count: profilesCount > 0 ? profilesCount : undefined },
    { id: "icp", label: "ICP", icon: ViewfinderCircleIcon, count: icpsCount > 0 ? `v${icpsCount}` : undefined },
    { id: "research", label: "Research", icon: CpuChipIcon },
    { id: "rag", label: "Knowledge", icon: CircleStackIcon, count: knowledgeDocsCount > 0 ? knowledgeDocsCount : undefined },
  ];

  return (
    <aside
      className={`w-full ${
        collapsed ? "md:w-16" : "md:w-56"
      } bg-[#FAFAFA] border-b md:border-b-0 md:border-r border-zinc-200/70 flex flex-col justify-between shrink-0 z-30 select-none transition-all duration-200`}
    >
      <div>
        <div className="h-14 px-3.5 border-b border-zinc-200/70 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <PixelLogo size={22} />
            {!collapsed && (
              <span className="text-sm font-medium tracking-tight text-zinc-950 truncate">
                Prospail
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex items-center justify-center w-7 h-7 rounded-md bg-white text-zinc-600 hover:text-zinc-950 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? (
              <ChevronRightIcon className="w-4 h-4" />
            ) : (
              <ChevronLeftIcon className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="p-2.5 space-y-1 text-xs">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  collapsed ? "justify-center px-2" : "justify-between px-2.5"
                } py-2 rounded-md transition-all text-left cursor-pointer ${
                  isActive
                    ? "bg-white text-zinc-950 font-medium shadow-xs"
                    : "text-zinc-600 font-medium hover:bg-zinc-200/50 hover:text-zinc-950"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && item.count !== undefined && (
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-md font-medium leading-none ${
                      isActive ? "bg-zinc-100 text-zinc-900" : "bg-zinc-200/70 text-zinc-700"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-2.5 border-t border-zinc-200/70 space-y-2 text-xs">
        {!collapsed && (
          <div className="px-2.5 py-2 rounded-md bg-white shadow-xs">
            <p className="text-xs text-zinc-900 font-medium truncate">
              {companyName || "Workspace"}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? "Sign Out" : undefined}
          className={`w-full flex items-center ${
            collapsed ? "justify-center px-2" : "justify-start gap-2 px-2.5"
          } py-2 rounded-md text-xs text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/50 transition-colors cursor-pointer font-medium`}
        >
          <ArrowRightStartOnRectangleIcon className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}
