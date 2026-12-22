"use client";

import { ChoiceMenu } from "../../components/ui/ChoiceMenu";
import { LineIcon } from "../../components/common/LineIcon";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "../../hooks/useRedux";
import { createBusinessProfile } from "../../store/slices/profileSlice";
import { generateIcpWithRAG } from "../../store/slices/icpSlice";
import { scrapeAndIngest } from "../../store/slices/ragSlice";
import { Button } from "../../components/ui/Button";
import { UserProfileDropdown } from "../../components/common/UserProfileDropdown";
import { SMB_INDUSTRY_CATEGORIES, SMB_COMPANY_SCALE_OPTIONS } from "../../components/dashboard/dashboardUtils";

export default function OnboardingPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, token } = useAppSelector((state) => state.auth);
  const { isLoading: isProfileLoading } = useAppSelector((state) => state.profile);
  const { isIngesting: isScrapingIngesting } = useAppSelector((state) => state.rag);

  // Form State
  const [companyName, setCompanyName] = React.useState("");
  const [industry, setIndustry] = React.useState("Commercial HVAC, Mechanical & Trades");
  const [customIndustry, setCustomIndustry] = React.useState("");
  const [companyScale, setCompanyScale] = React.useState("Small Business (1 - 25 employees)");
  const [valueProposition, setValueProposition] = React.useState("");
  const [productDescription, setProductDescription] = React.useState("");
  const [targetAudience, setTargetAudience] = React.useState("Owners, General Contractors, Property Managers");
  const [typicalDealSize, setTypicalDealSize] = React.useState("$15,000 - $60,000 / yr");
  const [region, setRegion] = React.useState("Austin, TX & Regional");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Scraping RAG state
  const [websiteUrl, setWebsiteUrl] = React.useState("");
  const [siteSummary, setSiteSummary] = React.useState("");
  const [scrapeNotice, setScrapeNotice] = React.useState<string | null>(null);

  // Protect route
  React.useEffect(() => {
    const savedToken =
      typeof window !== "undefined"
        ? localStorage.getItem("prospail_token") || localStorage.getItem("postrichly_token") || localStorage.getItem("postrichment_token")
        : null;

    if (!savedToken && !token && !user) {
      router.push("/login");
    }
  }, [token, user, router]);

  const handleScrapeAndFill = async () => {
    if (!websiteUrl.trim()) return;
    setScrapeNotice(null);
    try {
      const resultAction = await dispatch(scrapeAndIngest({ url: websiteUrl.trim() }));
      if (scrapeAndIngest.fulfilled.match(resultAction)) {
        const data = resultAction.payload;
        if (data && data.extractedData) {
          const profile = data.extractedData;
          setSiteSummary(profile.siteSummary || "");
          if (profile.companyName) setCompanyName(profile.companyName);
          if (profile.industry) setIndustry(profile.industry);
          if (profile.valueProposition) setValueProposition(profile.valueProposition);
          if (profile.productDescription) setProductDescription(profile.productDescription);
          if (profile.targetAudience) setTargetAudience(profile.targetAudience);
          if (profile.region) setRegion(profile.region);
          if (profile.typicalDealSize) setTypicalDealSize(profile.typicalDealSize);
          setScrapeNotice(`Scraped ${data.url} & ingested ${data.chunksIngested} vector knowledge chunks into RAG!`);
        }
      } else {
        setScrapeNotice("Could not parse website. You can still fill out the form manually.");
      }
    } catch {
      setScrapeNotice("Scraping connection error. You can continue manually.");
    }
  };

  const handleApplyTemplate = (type: "hvac" | "agency" | "msp" | "saas") => {
    if (type === "hvac") {
      setCompanyName("Casa Mechanical & HVAC");
      setIndustry("Commercial HVAC, Mechanical & Trades");
      setCompanyScale("Small Business (1 - 25 employees)");
      setValueProposition("Prevent commercial equipment downtime with 24/7 preventative maintenance and prompt emergency HVAC service.");
      setProductDescription("Commercial rooftop unit repairs, chiller maintenance, and preventative HVAC service contracts.");
      setTargetAudience("Property Managers, Facilities Directors, General Contractors");
      setTypicalDealSize("$15,000 - $60,000 / yr");
      setRegion("Austin, TX & Regional");
    } else if (type === "agency") {
      setCompanyName("Apex Outbound Partners");
      setIndustry("AI Outbound & Sales Development Agencies");
      setCompanyScale("Growing SMB (25 - 100 employees)");
      setValueProposition("Book 15-25 qualified SMB and enterprise sales meetings per month on a pure pay-per-meeting basis.");
      setProductDescription("Done-for-you AI prospect research, real-time trigger tracking, and automated multichannel cold outreach.");
      setTargetAudience("Founders, VP of Sales, CROs at Growing SMBs");
      setTypicalDealSize("$3,500 - $8,000 / mo");
      setRegion("North America & UK");
    } else if (type === "msp") {
      setCompanyName("IT GOAT Solutions");
      setIndustry("IT Managed Service Providers (MSP) & Cloud Support");
      setCompanyScale("Small Business (1 - 25 employees)");
      setValueProposition("Complete cybersecurity, cloud management, and 24/7 helpdesk support for small and medium businesses.");
      setProductDescription("Managed IT services, Microsoft 365 cloud migration, network security, and compliance monitoring.");
      setTargetAudience("Managing Partners, CEOs, Directors of Operations, Office Managers");
      setTypicalDealSize("$2,000 - $6,500 / mo");
      setRegion("Regional & North America");
    } else {
      setCompanyName("ScaleAgent AI");
      setIndustry("B2B SaaS & Tech Startups");
      setCompanyScale("Growing SMB (25 - 100 employees)");
      setValueProposition("Automate manual account research by 70% and increase cold outreach reply rates from 1.8% to 6.4%.");
      setProductDescription("Autonomous AI SDR agents that continuously monitor buying signals (funding rounds, hiring spikes) and draft personalized outreach.");
      setTargetAudience("VP Sales, Heads of Demand Gen, SDR Team Leads");
      setTypicalDealSize("$12,000 - $48,000 / yr");
      setRegion("Global");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !valueProposition.trim()) return;

    const finalIndustry = industry === "Other Commercial & Local Niche" && customIndustry.trim()
      ? customIndustry.trim()
      : industry;

    setIsSubmitting(true);
    try {
      const resultAction = await dispatch(
        createBusinessProfile({
          companyName: companyName.trim(),
          websiteUrl: websiteUrl.trim() ? (/^https?:\/\//i.test(websiteUrl.trim())
            ? websiteUrl.trim() : `https://${websiteUrl.trim()}`) : undefined,
          siteSummary,
          industry: finalIndustry,
          valueProposition: valueProposition.trim(),
          productDescription: productDescription.trim() || valueProposition.trim(),
          targetAudience,
          typicalCustomer: companyScale,
          typicalDealSize,
          region,
        })
      );

      if (createBusinessProfile.fulfilled.match(resultAction)) {
        const createdProfile = resultAction.payload;
        await dispatch(
          generateIcpWithRAG({
            profileId: createdProfile.id,
            autoDiscover: true,
            leadCount: 5,
          })
        );
      }

      router.push("/dashboard");
    } catch (err) {
      console.error("Onboarding setup error:", err);
      router.push("/dashboard");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="workspace-ui min-h-screen w-full flex flex-col font-normal tracking-tight selection:bg-zinc-900 selection:text-white">
      {/* Top Header */}
      <header className="w-full border-b workspace-rule workspace-paper backdrop-blur-md sticky top-0 z-40 px-6 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <Image
              src="/prospail.svg"
              alt="Prospail"
              width={24}
              height={24}
              className="w-6 h-6 rounded object-contain transition-transform group-hover:scale-105"
              priority
            />
            <span className="text-sm font-normal workspace-ink">Prospail</span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="text-sm workspace-muted hidden sm:inline-block">
              Welcome, <strong className="workspace-ink">{user?.name || "Founder"}</strong>
            </span>
            <UserProfileDropdown />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-5xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14 flex-1 space-y-9">
        <div>
          <h1 className="text-2xl sm:text-3xl font-normal tracking-tight workspace-ink">
            Set up your company profile
          </h1>
          <p className="text-sm workspace-muted mt-1 max-w-xl font-normal leading-relaxed">
            Describe what you sell and who you want to reach. Your profile guides the target segments and lead research.
          </p>
        </div>

        {/* 1. NEW: Scraping RAG Bar */}
        <div className="p-5 sm:p-7 rounded-xl workspace-paper space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-medium workspace-ink">
              <LineIcon name="database-2" className="w-3.5 h-3.5 workspace-text" />
              <span>Company website</span>
            </div>
          </div>
          <p className="text-sm workspace-muted leading-normal">
            Use your own company website to fill in its public details, or enter them below.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="relative flex-1">
              <LineIcon name="globe-1" className="w-3.5 h-3.5 workspace-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                placeholder="https://yourcompany.com"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="w-full workspace-canvas rounded-lg py-1.5 pl-8 pr-3 text-sm workspace-ink focus:outline-none font-normal"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleScrapeAndFill}
              isLoading={isScrapingIngesting}
              leftIcon={<LineIcon name="bolt-2" className="w-3.5 h-3.5 workspace-text" />}
            >
              Import website details
            </Button>
          </div>
          {scrapeNotice && (
            <div className="p-2 rounded workspace-canvas text-sm workspace-text flex items-center gap-1.5">
              <LineIcon name="check" className="w-3 h-3 workspace-text shrink-0" />
              <span>{scrapeNotice}</span>
            </div>
          )}
        </div>

        {/* Quick Template Presets for SMB & Mid-Market */}
        <div className="space-y-3">
          <p className="text-sm workspace-muted font-medium">
            Start with a template
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => handleApplyTemplate("hvac")}
              className="p-4 rounded-xl workspace-paper workspace-hover transition-all text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium workspace-ink">
                  Commercial HVAC
                </span>
                <LineIcon name="buildings-1" className="w-3.5 h-3.5 workspace-text" />
              </div>
              <p className="text-sm workspace-muted line-clamp-2">
                Mechanical services &amp; facilities contracts.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleApplyTemplate("agency")}
              className="p-4 rounded-xl workspace-paper workspace-hover transition-all text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium workspace-ink">
                  Outbound Agency
                </span>
                <LineIcon name="target-user" className="w-3.5 h-3.5 workspace-text" />
              </div>
              <p className="text-sm workspace-muted line-clamp-2">
                Done-for-you pipeline &amp; meeting booking.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleApplyTemplate("msp")}
              className="p-4 rounded-xl workspace-paper workspace-hover transition-all text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium workspace-ink">
                  IT &amp; MSP Services
                </span>
                <LineIcon name="shield-2-check" className="w-3.5 h-3.5 workspace-text" />
              </div>
              <p className="text-sm workspace-muted line-clamp-2">
                Managed IT &amp; cloud support for SMBs.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleApplyTemplate("saas")}
              className="p-4 rounded-xl workspace-paper workspace-hover transition-all text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium workspace-ink">
                  B2B AI SaaS
                </span>
                <LineIcon name="bolt-2" className="w-3.5 h-3.5 workspace-text" />
              </div>
              <p className="text-sm workspace-muted line-clamp-2">
                Outbound research automation for sales leaders.
              </p>
            </button>
          </div>
        </div>

        {/* The Intake Form */}
        <div className="p-5 sm:p-8 rounded-xl workspace-paper space-y-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* 1. Company Name & Industry */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Company name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LineIcon name="buildings-1" className="w-3.5 h-3.5 workspace-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Casa Mechanical Services"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full workspace-paper rounded-lg py-2 pl-8 pr-3 text-sm workspace-ink focus:outline-none transition-all font-normal"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Industry <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LineIcon name="briefcase-1" className="w-3.5 h-3.5 workspace-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <ChoiceMenu label="Industry" value={industry} onChange={setIndustry}
                  className="w-full pl-8"
                  options={SMB_INDUSTRY_CATEGORIES.flatMap(({ group, options }) => options.map((value) => ({ group, value })))} />
                </div>
              </div>

              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Target Business Scale <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <ChoiceMenu label="Company size" value={companyScale} onChange={setCompanyScale}
                  className="w-full"
                  options={SMB_COMPANY_SCALE_OPTIONS.map((value) => ({ value }))} />
                </div>
                <p className="text-sm workspace-muted mt-1">Grounds leads to Small &amp; Mid-Market</p>
              </div>
            </div>

            {industry === "Other Commercial & Local Niche" && (
              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Custom industry
                </label>
                <input
                  type="text"
                  placeholder="e.g. Solar Engineering & Commercial Roof Panels"
                  value={customIndustry}
                  onChange={(e) => setCustomIndustry(e.target.value)}
                  className="w-full workspace-paper rounded-lg py-2 px-3 text-sm workspace-ink focus:outline-none font-normal"
                />
              </div>
            )}

            {/* 2. Value Proposition */}
            <div>
              <label className="block text-sm font-normal workspace-text mb-1.5">
                Core Value Proposition & Outcome <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="We automate B2B lead research and increase cold reply rates by 3x using live growth signals."
                value={valueProposition}
                onChange={(e) => setValueProposition(e.target.value)}
                className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal leading-relaxed"
              />
            </div>

            {/* 3. What you offer */}
            <div>
              <label className="block text-sm font-normal workspace-text mb-1.5">
                Product & Service Summary
              </label>
              <textarea
                rows={2}
                placeholder="Autonomous AI platform that monitors hiring spikes and drafts evidence-grounded cold emails."
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                className="w-full workspace-paper rounded-lg p-2.5 text-sm workspace-ink focus:outline-none transition-all font-normal leading-relaxed"
              />
            </div>

            {/* 4. Target Audience, Deal Size & Territory */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Target Decision-Makers <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LineIcon name="target-user" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Founders, VP Sales, CTOs"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="w-full workspace-paper rounded-lg py-1.5 pl-7 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
                  />
                </div>
                <p className="text-sm workspace-muted mt-1">Leads will strictly target these roles</p>
              </div>

              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Target region <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LineIcon name="map-marker-1" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. London, UK or Berlin, Germany or Austin, TX"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full workspace-paper rounded-lg py-1.5 pl-7 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
                  />
                </div>
                <p className="text-sm workspace-muted mt-1">Leads will strictly be in this location</p>
              </div>

              <div>
                <label className="block text-sm font-normal workspace-text mb-1.5">
                  Typical Deal Size ($)
                </label>
                <div className="relative">
                  <LineIcon name="dollar-circle" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="$10k to $50k per year"
                    value={typicalDealSize}
                    onChange={(e) => setTypicalDealSize(e.target.value)}
                    className="w-full workspace-paper rounded-lg py-1.5 pl-7 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
                  />
                </div>
                <p className="text-sm workspace-muted mt-1">Expected annual contract value</p>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-3 border-t workspace-rule flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-sm workspace-muted">
                <LineIcon name="check" className="w-3.5 h-3.5 text-green-600" />
                <span>RAG pipeline grounds ICP & leads to your territory</span>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSubmitting || isProfileLoading}
                rightIcon={<LineIcon name="arrow-right" className="w-3.5 h-3.5" />}
              >
                Launch GTM Workspace
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
