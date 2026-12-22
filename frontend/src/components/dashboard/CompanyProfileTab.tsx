"use client";

import { ChoiceMenu } from "../ui/ChoiceMenu";
import { LineIcon } from "../common/LineIcon";

import * as React from "react";
import { Button } from "../ui/Button";
import { SMB_INDUSTRY_CATEGORIES, SMB_COMPANY_SCALE_OPTIONS } from "./dashboardUtils";

interface CompanyProfileTabProps {
  companyName: string;
  setCompanyName: (val: string) => void;
  industry: string;
  setIndustry: (val: string) => void;
  valueProposition: string;
  setValueProposition: (val: string) => void;
  productDescription: string;
  setProductDescription: (val: string) => void;
  targetAudience: string;
  setTargetAudience: (val: string) => void;
  typicalCustomer: string;
  setTypicalCustomer: (val: string) => void;
  typicalDealSize: string;
  setTypicalDealSize: (val: string) => void;
  region: string;
  setRegion: (val: string) => void;
  companyWebsiteUrl: string;
  setCompanyWebsiteUrl: (val: string) => void;
  isScrapingProfile: boolean;
  isRagIngesting: boolean;
  scrapeProfileNotice: string | null;
  isProfileLoading: boolean;
  isIcpGenerating: boolean;
  onScrapeAndUpdateProfile: () => void;
  onSaveProfile: (e: React.FormEvent) => void;
  onSaveAndDiscoverLeads: (e: React.FormEvent) => void;
}

export function CompanyProfileTab({
  companyName,
  setCompanyName,
  industry,
  setIndustry,
  valueProposition,
  setValueProposition,
  productDescription,
  setProductDescription,
  targetAudience,
  setTargetAudience,
  typicalCustomer,
  setTypicalCustomer,
  typicalDealSize,
  setTypicalDealSize,
  region,
  setRegion,
  companyWebsiteUrl,
  setCompanyWebsiteUrl,
  isScrapingProfile,
  isRagIngesting,
  scrapeProfileNotice,
  isProfileLoading,
  isIcpGenerating,
  onScrapeAndUpdateProfile,
  onSaveProfile,
  onSaveAndDiscoverLeads,
}: CompanyProfileTabProps) {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-normal tracking-tight workspace-ink">
          Company & Product Profile
        </h2>
        <p className="text-sm workspace-muted mt-1 font-normal tracking-tight">
          Define your company offerings, target geographic territory, and ideal decision-makers to ground the autonomous RAG discovery pipeline.
        </p>
      </div>

      {/* Scraping RAG Fast-Filler */}
      <div className="p-4 rounded-md workspace-paper space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-medium workspace-ink">
            <LineIcon name="database-2" className="w-3.5 h-3.5 workspace-text" />
            <span>Scrape Company Website into RAG</span>
          </div>
          <span className="text-sm workspace-canvas workspace-text px-1.5 py-0.5 rounded">
            Auto-Fill & Vector Ground
          </span>
        </div>
        <p className="text-sm workspace-muted leading-normal">
          Enter your company domain to live-scrape value propositions, offerings, and location signals, automatically populating the form and indexing vector chunks into RAG.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <div className="relative flex-1">
            <LineIcon name="globe-1" className="w-3.5 h-3.5 workspace-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              placeholder="https://yourcompany.com"
              value={companyWebsiteUrl}
              onChange={(e) => setCompanyWebsiteUrl(e.target.value)}
              className="w-full workspace-canvas rounded-lg py-1.5 pl-8 pr-3 text-sm workspace-ink focus:outline-none font-normal"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onScrapeAndUpdateProfile}
            isLoading={isScrapingProfile || isRagIngesting}
            leftIcon={<LineIcon name="globe-1" className="w-3.5 h-3.5 workspace-text" />}
          >
            Scrape & Sync RAG
          </Button>
        </div>
        {scrapeProfileNotice && (
          <div className="p-2 rounded workspace-canvas text-sm workspace-text flex items-center gap-1.5">
            <LineIcon name="check" className="w-3 h-3 workspace-text shrink-0" />
            <span>{scrapeProfileNotice}</span>
          </div>
        )}
      </div>

      {/* Company Profile Form */}
      <div className="p-6 rounded-md workspace-paper space-y-4">
        <form onSubmit={onSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
                Company Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight"
              />
            </div>
            <div>
              <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
                Industry <span className="text-rose-500">*</span>
              </label>
              <div className="space-y-1.5">
                <ChoiceMenu label="Industry" value={industry} onChange={setIndustry}
                  className="w-full"
                  options={[...SMB_INDUSTRY_CATEGORIES.flatMap(({ group, options }) => options.map((value) => ({ group, value }))), { value: "Custom", label: "Custom niche" }]} />
                <input
                  type="text"
                  placeholder="Or refine custom industry..."
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full workspace-paper rounded-lg py-1.5 px-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
              Core Value Proposition & Outcome <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={valueProposition}
              onChange={(e) => setValueProposition(e.target.value)}
              className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
              What you offer
            </label>
            <textarea
              rows={2}
              value={productDescription}
              onChange={(e) => setProductDescription(e.target.value)}
              className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight leading-relaxed"
            />
          </div>

          {/* Territory & Target Audience - Key RAG Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded workspace-canvas">
            <div>
              <label className="block text-sm font-medium tracking-tight workspace-ink mb-1">
                Target region <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <LineIcon name="map-marker-1" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="e.g. London, UK or Berlin, Germany or Austin, TX or India"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full workspace-paper rounded-lg py-2 pl-8 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
                />
              </div>
              <p className="text-sm workspace-muted mt-1">
                All generated leads will be strictly located in this territory.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium tracking-tight workspace-ink mb-1">
                Target Decision-Makers & Audience <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <LineIcon name="target-user" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Founders, VP of Sales, CTOs, Agency Owners"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="w-full workspace-paper rounded-lg py-2 pl-8 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
                />
              </div>
              <p className="text-sm workspace-muted mt-1">
                Contact names and job titles will strictly target this persona.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
                Target company size
              </label>
              <div className="space-y-1.5">
                <ChoiceMenu label="Company size" value={typicalCustomer} onChange={setTypicalCustomer}
                  className="w-full"
                  options={[...SMB_COMPANY_SCALE_OPTIONS.map((value) => ({ value })), { value: "Custom", label: "Custom scale" }]} />
                <input
                  type="text"
                  placeholder="Or describe target customer size..."
                  value={typicalCustomer}
                  onChange={(e) => setTypicalCustomer(e.target.value)}
                  className="w-full workspace-paper rounded-lg py-1.5 px-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-normal tracking-tight workspace-text mb-1.5">
                Typical Deal Size ($)
              </label>
              <input
                type="text"
                value={typicalDealSize}
                onChange={(e) => setTypicalDealSize(e.target.value)}
                className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal tracking-tight"
              />
            </div>
          </div>

          <div className="pt-3 border-t workspace-rule flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-sm workspace-muted">
              Territory: <strong className="workspace-ink">{region}</strong>
            </span>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                isLoading={isProfileLoading}
              >
                Save Profile
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onSaveAndDiscoverLeads}
                isLoading={isProfileLoading || isIcpGenerating}
                rightIcon={<LineIcon name="arrow-right" className="w-3.5 h-3.5" />}
              >
                Save & Discover Territory Leads
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
