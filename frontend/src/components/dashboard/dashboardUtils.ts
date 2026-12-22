export const getAvatarColor = (seed: number | string) => {
  const str = String(seed ?? "0");
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return `workspace-avatar workspace-avatar-${Math.abs(hash) % 8}`;
};

export const getCompanyInitials = (name?: string) => {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export const SMB_INDUSTRY_CATEGORIES = [
  {
    group: "Small Business & Commercial Trades",
    options: [
      "Commercial HVAC, Mechanical & Trades",
      "Commercial Cleaning & Facility Services",
      "Construction, Architecture & General Contracting",
      "Commercial Real Estate & Property Management",
      "Landscaping & Exterior Maintenance",
    ],
  },
  {
    group: "Professional & Business Services",
    options: [
      "Accounting, CPA & Financial Advisory",
      "Legal Practices & Corporate Counsel",
      "Staffing, HR & Executive Search",
      "Management & Strategy Consulting",
      "Commercial Insurance & Risk Advisory",
    ],
  },
  {
    group: "Agencies & Marketing",
    options: [
      "Digital Marketing, SEO & Performance Agencies",
      "AI Outbound & Sales Development Agencies",
      "Creative, Branding & Media Production",
      "Public Relations & Communications",
    ],
  },
  {
    group: "IT & Technology",
    options: [
      "IT Managed Service Providers (MSP) & Cloud Support",
      "B2B SaaS & Tech Startups",
      "Cybersecurity, Compliance & Infrastructure",
      "Developer Tools & Software Engineering",
      "Telecommunications & VoIP Services",
    ],
  },
  {
    group: "Industrial, Manufacturing & Logistics",
    options: [
      "Manufacturing & Precision Industrial Goods",
      "Logistics, Freight, Warehousing & 3PL",
      "Wholesale Distribution & B2B Supply",
      "Automotive & Fleet Services",
    ],
  },
  {
    group: "Healthcare & Specialized",
    options: [
      "Healthcare Practices, Clinics & Dental Groups",
      "BioTech & Life Sciences",
      "Hospitality, Catering & Commercial Foodservice",
      "Other Commercial & Local Niche",
    ],
  },
];

export const SMB_COMPANY_SCALE_OPTIONS = [
  "Small Business (1 - 25 employees)",
  "Growing SMB (25 - 100 employees)",
  "Medium-Sized Business (100 - 500 employees)",
  "All Small & Medium Businesses (1 - 500 employees)",
  "Mid-Market to Enterprise (500+ employees)",
];

