import { apiClient } from './apiClient';
import { User, Workspace, BusinessProfile, ICPProfile, ProspectLead, ColdEmail, KnowledgeDocument, ScrapedCompanyProfile, ManualIntakeResult } from '../types';

export const authApi = {
  loginWithGoogle: (data: { idToken?: string; email?: string; name?: string; avatarUrl?: string; googleId?: string }) =>
    apiClient.post<{ token: string; user: User; workspace: Workspace }>('/auth/google', data),
  getMe: () => apiClient.get<{ user: User; workspace: Workspace; role: string }>('/auth/me'),
};

export const workspaceApi = {
  getWorkspaces: () => apiClient.get<Workspace[]>('/workspaces'),
  createWorkspace: (name: string) => apiClient.post<Workspace>('/workspaces', { name }),
};

export const profileApi = {
  getProfiles: () => apiClient.get<BusinessProfile[]>('/profiles'),
  getProfileById: (id: number) => apiClient.get<BusinessProfile>(`/profiles/${id}`),
  createProfile: (profile: Omit<BusinessProfile, 'id' | 'workspaceId' | 'createdAt'>) =>
    apiClient.post<BusinessProfile>('/profiles', profile),
  updateProfile: (id: number, profile: Partial<Omit<BusinessProfile, 'id' | 'workspaceId' | 'createdAt'>>) =>
    apiClient.put<BusinessProfile>(`/profiles/${id}`, profile),
};

export const ragApi = {
  scrapeAndIngest: (url: string, companyName?: string) =>
    apiClient.post<{ message: string; url: string; extractedData: ScrapedCompanyProfile; chunksIngested: number; chunks: KnowledgeDocument[] }>('/rag/scrape-and-ingest', { url, companyName }),
  scrapePreview: (url: string) =>
    apiClient.post<{ scrapedData: { title: string; description: string; headings: string[] }; profile: ScrapedCompanyProfile }>('/rag/scrape-preview', { url }),
  getKnowledge: () => apiClient.get<KnowledgeDocument[]>('/rag/knowledge'),
  deleteKnowledge: (id: number) => apiClient.delete<{ message: string; id: number }>(`/rag/knowledge/${id}`),
  queryKnowledge: (query: string, limit = 4) => apiClient.post<KnowledgeDocument[]>('/rag/query', { query, limit }),
};

export const icpApi = {
  getIcps: () => apiClient.get<ICPProfile[]>('/icps'),
  getIcpById: (id: number) => apiClient.get<ICPProfile>(`/icps/${id}`),
  generateIcp: (businessProfileId: number, autoDiscoverLeads = true, leadCount = 5) =>
    apiClient.post<{ icp: ICPProfile; discoveredLeads: ProspectLead[]; discoveryDeferred?: boolean }>('/icps/generate', {
      businessProfileId,
      autoDiscoverLeads,
      leadCount,
    }),
};

export const researchApi = {
  chat: (data: { question: string; icpId?: number; history: { question: string; answer: string }[] }) =>
    apiClient.post<{ answer: string }>('/research/chat', data),
  getUsage: () => apiClient.get<{ used: number; limit: number; remaining: number; tokensToday: number; discoveryMode?: "public" | "ai" }>('/usage'),
  runResearch: (icpId: number, leadCount = 5) =>
    apiClient.post<{
      leadsDiscovered: number;
      leads: ProspectLead[];
      research: { counts: { proposed: number; crawled: number; passed: number; saved: number } };
    }>('/research/run', {
      icpId,
      leadCount,
    }),
};

export const crmApi = {
  recordFeedback: (leadId: number, action: 'opened' | 'contacted' | 'replied' | 'won' | 'lost' | 'bad_fit') =>
    apiClient.post<{ action: string }>(`/crm/prospect/${leadId}/feedback`, { action }),
  intake: (data: { icpId: number; action?: "stage" | "browse" | "check"; text?: string; csv?: string; company?: string; email?: string; url?: string; save: boolean }) =>
    apiClient.post<ManualIntakeResult>('/crm/intake', data),
  getAllLeads: () => apiClient.get<ProspectLead[]>('/crm/leads'),
  getLeadsByIcp: (icpId: number) => apiClient.get<ProspectLead[]>(`/crm/icp/${icpId}`),
  updateLeadStatus: (id: number, status: ProspectLead['status']) =>
    apiClient.patch<ProspectLead>(`/crm/prospect/${id}/status`, { status }),
  deleteLead: (id: number) => apiClient.delete<{ deletedId: number }>(`/crm/prospect/${id}`),
  deleteAllLeads: () => apiClient.delete<{ deletedCount: number }>('/crm/leads'),
};

export const emailApi = {
  generateEmail: (prospectId: number, framework = 'PAS') =>
    apiClient.post<ColdEmail & { personalizedTrigger?: string }>('/emails/generate', {
      prospectId,
      framework,
    }),
  getEmailsForProspect: (prospectId: number) =>
    apiClient.get<ColdEmail[]>(`/emails/prospect/${prospectId}`),
};
