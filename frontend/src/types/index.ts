// Core TypeScript Data Models

export interface User {
  id: number;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  googleId?: string | null;
}

export interface Workspace {
  id: number;
  name: string;
  ownerId?: number | null;
  role?: string;
  createdAt?: string;
}

export interface BusinessProfile {
  id: number;
  workspaceId: number;
  companyName: string;
  industry?: string | null;
  valueProposition: string;
  productDescription: string;
  targetAudience?: string | null;
  typicalCustomer?: string | null;
  typicalDealSize?: string | null;
  region?: string | null;
  createdAt?: string;
  websiteUrl?: string | null;
  siteSummary?: string | null;
}

export interface ICPProfile {
  id: number;
  workspaceId: number;
  businessProfileId: number;
  title: string;
  targetIndustries: string[];
  targetRoles: string[];
  companySize: string[];
  painPoints: string[];
  criteria?: any;
  createdAt?: string;
}

export type IcpProfile = ICPProfile;

export interface LeadEvidence {
  manual?: ManualNeed & { sourceUrl: string | null };
  industry?: { url: string; quote: string };
  trigger?: string;
  painPointMatch?: string;
  matched_criteria?: string[];
  reason?: string;
  companyLinkedin?: string | null;
  quotes?: Array<{ criterion?: string; quote: string; source_url?: string }>;
}

export interface ManualNeed {
  service: string;
  evidence: string;
  date: string | null;
  location: string;
  budget: string | null;
}

export interface ManualIntakeResult {
  items: Array<{ row: number; status: string; payload?: { text: string; company: string; url: string; email: string }; need?: ManualNeed; score?: number; reasons?: string[]; message?: string }>;
  usage: { requests_used: number; input_tokens: number; output_tokens: number };
}

export interface ProspectLead {
  id: number;
  workspaceId: number;
  icpProfileId: number;
  companyName: string;
  ownerName?: string | null;
  companySize?: string | null;
  industry?: string | null;
  location?: string | null;
  websiteLink?: string | null;
  contactName?: string | null;
  contactTitle?: string | null;
  contactEmail?: string | null;
  contactLinkedin?: string | null;
  evidence?: LeadEvidence | null;
  signals?: string[] | null;
  status: 'New' | 'Contacted' | 'Qualified' | 'Meeting Booked' | 'Replied' | 'Unresponsive' | 'Won' | 'Bad Fit';
  score: number;
  source?: 'gemini' | 'scraper' | string | null;
  domain?: string | null;
  emailVerified?: boolean | null;
  domainHasMx?: boolean | null;
  noEmail?: boolean;
  icpScore?: number | null;
  crawledAt?: string | null;
  lastVerifiedAt?: string | null;
  freshnessStatus?: string | null;
  signalDetails?: Array<{ type: string; text: string; source_url: string; detected_at: string; expires_at: string }> | null;
  createdAt?: string;
  fitScore?: number | null;
  fitReasons?: string[] | null;
}

export interface ColdEmail {
  id: number;
  workspaceId: number;
  prospectId: number;
  icpProfileId?: number | null;
  subject: string;
  body: string;
  framework: string;
  status: 'Draft' | 'Approved' | 'Sent' | 'Replied';
  sentAt?: string | null;
  createdAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  meta?: any;
  error?: {
    code: string;
    message: string;
    details?: any[];
  };
}

export interface KnowledgeDocument {
  id: number;
  workspaceId?: number | null;
  category: string;
  title: string;
  content: string;
  metadata?: any;
  createdAt: string;
}

export interface ScrapedCompanyProfile {
  companyName: string;
  industry: string;
  valueProposition: string;
  productDescription: string;
  targetAudience: string;
  region: string;
  typicalDealSize?: string;
  keyOfferings?: string[];
  evidenceQuotes?: string[];
  siteSummary?: string;
}

