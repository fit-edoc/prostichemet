"use client";

import * as React from "react";
import Link from "next/link";
import { PixelLogo } from "../common/PixelLogo";
import {
  SquaresFour,
  Buildings,
  Target,
  Users,
  Cpu,
  Database,
  SignOut,
} from "@phosphor-icons/react";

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
  return (
    <aside className="w-full md:w-60 bg-[#F4F6F7] border-b md:border-b-0 md:border-r border-[#E6EAEC] flex flex-col justify-between shrink-0 z-30 select-none">
      <div>
        {/* Brand Header */}
        <div className="p-4 border-b border-[#E6EAEC] flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <PixelLogo size={24} />
            <div>
              <span className="text-sm font-medium tracking-tight text-[#0A0B0D] block leading-tight">
                Prospail
              </span>
              <span className="text-[10px] text-[#0A0B0D]/50 font-normal tracking-tight">
                B2B Research Workspace
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Section */}
        <div className="p-2 space-y-1">
          <div className="px-2.5 pt-2 pb-1 text-[10px] font-medium text-[#0A0B0D]/50 uppercase tracking-wider">
            Navigation
          </div>

          <nav className="space-y-0.5 text-xs">
            {/* GTM Overview */}
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "overview"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <SquaresFour className="w-4 h-4 shrink-0" />
                <span>Overview</span>
              </div>
            </button>

            {/* Leads / CRM Intelligence (matches hero preview active style) */}
            <button
              type="button"
              onClick={() => setActiveTab("pipeline")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "pipeline"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 shrink-0" />
                <span>Leads</span>
              </div>
              {leadsCount > 0 && (
                <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium leading-none ${
                  activeTab === "pipeline" ? "bg-[#FFFFFF] text-[#0A0B0D]" : "bg-[#E6EAEC] text-[#0A0B0D]/70"
                }`}>
                  {leadsCount}
                </span>
              )}
            </button>

            {/* Company Profile */}
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "profile"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Buildings className="w-4 h-4 shrink-0" />
                <span>Company Profile</span>
              </div>
              {profilesCount > 0 && (
                <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium leading-none ${
                  activeTab === "profile" ? "bg-[#FFFFFF] text-[#0A0B0D]" : "bg-[#E6EAEC] text-[#0A0B0D]/70"
                }`}>
                  {profilesCount}
                </span>
              )}
            </button>

            {/* AI ICP Discovery */}
            <button
              type="button"
              onClick={() => setActiveTab("icp")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "icp"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 shrink-0" />
                <span>ICP Engine</span>
              </div>
              {icpsCount > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium leading-none ${
                  activeTab === "icp" ? "bg-[#FFFFFF] text-[#0A0B0D]" : "text-[#0A0B0D]/50"
                }`}>
                  v{icpsCount}.0
                </span>
              )}
            </button>

            {/* Signal Research Agent */}
            <button
              type="button"
              onClick={() => setActiveTab("research")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "research"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 shrink-0" />
                <span>Signal Research</span>
              </div>
            </button>

            {/* Web Scraping & RAG */}
            <button
              type="button"
              onClick={() => setActiveTab("rag")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] transition-all text-left cursor-pointer ${
                activeTab === "rag"
                  ? "bg-[#B9E4E8] text-[#0A0B0D] font-medium"
                  : "text-[#0A0B0D]/80 hover:bg-[#E6EAEC]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 shrink-0" />
                <span>RAG Knowledge</span>
              </div>
              {knowledgeDocsCount > 0 && (
                <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium leading-none ${
                  activeTab === "rag" ? "bg-[#FFFFFF] text-[#0A0B0D]" : "bg-[#E6EAEC] text-[#0A0B0D]/70"
                }`}>
                  {knowledgeDocsCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[#E6EAEC] space-y-2.5 text-xs">
        {/* Human Checkpoint Gate Status (Matching hero preview) */}
        <div className="text-[11px] text-[#0A0B0D]/70 flex items-center gap-1.5 px-1 font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B9E4E8]" aria-hidden="true" />
          <span>Human gate: Active</span>
        </div>

        {/* Company Profile Context Card */}
        <div className="p-2.5 rounded-[6px] bg-[#FFFFFF] border border-[#E6EAEC] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[#0A0B0D]/50 uppercase tracking-tight font-medium">Workspace Context</span>
            <span className="text-[10px] text-[#0A0B0D]/50">Live</span>
          </div>
          <p className="text-xs text-[#0A0B0D] font-medium tracking-tight truncate">
            {companyName || "Acme Outbound"}
          </p>
        </div>

        {/* Sign out action */}
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs text-[#0A0B0D]/60 hover:text-[#0A0B0D] hover:bg-[#E6EAEC] transition-all cursor-pointer font-normal"
        >
          <SignOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
