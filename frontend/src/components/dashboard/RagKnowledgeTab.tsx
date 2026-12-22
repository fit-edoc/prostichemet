"use client";

import { LineIcon } from "../common/LineIcon";

import * as React from "react";
import { Button } from "../ui/Button";
import { KnowledgeDocument, BusinessProfile } from "../../types";

interface RagKnowledgeTabProps {
  knowledgeDocs: KnowledgeDocument[];
  isLoadingKnowledge: boolean;
  isRagIngesting: boolean;
  ragSuccessMessage: string | null;
  scrapeUrlInput: string;
  setScrapeUrlInput: (val: string) => void;
  ragSearchQuery: string;
  setRagSearchQuery: (val: string) => void;
  ragSearchResults: any[] | null;
  isTestingQuery: boolean;
  activeProfile: BusinessProfile | null;
  profiles: BusinessProfile[];
  region: string;
  onScrapeAndIngestUrl: (e: React.FormEvent) => void;
  onTestRagSearch: (e: React.FormEvent) => void;
  onDeleteKnowledgeDoc: (id: number) => void;
  onRefreshKnowledge: () => void;
}

export function RagKnowledgeTab({
  knowledgeDocs,
  isLoadingKnowledge,
  isRagIngesting,
  ragSuccessMessage,
  scrapeUrlInput,
  setScrapeUrlInput,
  ragSearchQuery,
  setRagSearchQuery,
  ragSearchResults,
  isTestingQuery,
  activeProfile,
  profiles,
  region,
  onScrapeAndIngestUrl,
  onTestRagSearch,
  onDeleteKnowledgeDoc,
  onRefreshKnowledge,
}: RagKnowledgeTabProps) {
  const currentTerritory =
    activeProfile?.region || (profiles.length > 0 ? profiles[0].region : region || "Global");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-normal tracking-tight workspace-ink">
          Workspace knowledge
        </h2>
        <p className="text-sm workspace-muted mt-1 font-normal tracking-tight max-w-2xl leading-relaxed">
          Add reference pages for target profiles and outreach. Search the stored documents to see which context the workspace can retrieve.
        </p>
      </div>

      {/* 1. Live Scraping Tool Card */}
      <div className="p-5 rounded-md workspace-paper space-y-4">
        <div>
          <h3 className="text-sm font-medium workspace-ink uppercase tracking-tight flex items-center gap-1.5">
            <LineIcon name="globe-1" className="w-3.5 h-3.5 workspace-text" />
            <span>Add a reference website</span>
          </h3>
          <p className="text-sm workspace-muted mt-0.5">
            Save a public page so its content can be retrieved when the app needs relevant context.
          </p>
        </div>

        <form onSubmit={onScrapeAndIngestUrl} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <LineIcon name="globe-1" className="w-3.5 h-3.5 workspace-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              placeholder="https://acme-systems.io or competitor domain"
              value={scrapeUrlInput}
              onChange={(e) => setScrapeUrlInput(e.target.value)}
              className="w-full workspace-canvas rounded-lg py-2 pl-8 pr-3 text-sm workspace-ink focus:outline-none font-normal"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isRagIngesting}
            leftIcon={<LineIcon name="globe-1" className="w-3.5 h-3.5" />}
          >
            Import page
          </Button>
        </form>

        {ragSuccessMessage && (
          <div className="p-2.5 rounded workspace-canvas text-sm workspace-text flex items-center gap-2">
            <LineIcon name="check" className="w-3.5 h-3.5 workspace-text shrink-0" />
            <span>{ragSuccessMessage}</span>
          </div>
        )}
      </div>

      {/* 2. RAG Metrics & Semantic Vector Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded workspace-paper space-y-1">
          <span className="text-sm workspace-muted uppercase tracking-tight block">Stored documents</span>
          <p className="text-lg font-medium workspace-ink tracking-tight">{knowledgeDocs.length}</p>
          </div>

        <div className="p-3.5 rounded workspace-paper space-y-1">
          <span className="text-sm workspace-muted uppercase tracking-tight block">Scraped Web Docs</span>
          <p className="text-lg font-medium workspace-text tracking-tight">
            {knowledgeDocs.filter((d) => d.category === "scraped_web").length}
          </p>
          </div>

        <div className="p-3.5 rounded workspace-paper space-y-1">
          <span className="text-sm workspace-muted uppercase tracking-tight block">Sales Frameworks</span>
          <p className="text-lg font-medium text-purple-600 tracking-tight">
            {knowledgeDocs.filter((d) => d.category === "framework").length}
          </p>
          </div>

        <div className="p-3.5 rounded workspace-paper space-y-1">
          <span className="text-sm workspace-muted uppercase tracking-tight block">Territory Grounding</span>
          <p className="text-sm font-medium text-green-700 tracking-tight truncate mt-1">
            {currentTerritory}
          </p>
          <span className="text-sm workspace-muted">Active Territory Filter</span>
        </div>
      </div>

      {/* 3. Live RAG Semantic Search Tester */}
      <div className="p-4 rounded-md workspace-paper space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium workspace-ink tracking-tight">
            Test RAG Semantic Retrieval (Cosine Similarity)
          </span>
          <span className="text-sm workspace-muted">128-dim Vector Matcher</span>
        </div>

        <form onSubmit={onTestRagSearch} className="flex gap-2">
          <div className="relative flex-1">
            <LineIcon name="search-1" className="w-3.5 h-3.5 workspace-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="e.g. Series A hiring London or PAS framework or SaaS objections..."
              value={ragSearchQuery}
              onChange={(e) => setRagSearchQuery(e.target.value)}
              className="w-full workspace-canvas rounded-lg py-1.5 pl-8 pr-2.5 text-sm workspace-ink focus:outline-none font-normal"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            isLoading={isTestingQuery}
          >
            Search knowledge
          </Button>
        </form>

        {ragSearchResults && (
          <div className="p-3 rounded workspace-canvas space-y-2 mt-2">
            <span className="text-sm workspace-muted uppercase tracking-tight block">
              Top Retrieved Context Passages ({ragSearchResults.length} matches):
            </span>
            <div className="space-y-2">
              {ragSearchResults.map((doc: any, i: number) => (
                <div key={i} className="p-2.5 rounded workspace-paper text-sm space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium workspace-ink">{doc.title}</span>
                    <span className="text-sm bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-mono">
                      Similarity: {(Number(doc.similarity || 0.85) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="workspace-text text-sm line-clamp-3 leading-relaxed">
                    {doc.content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4. Active Ingested Knowledge Base Table */}
      <div className="workspace-paper rounded-md overflow-hidden space-y-0">
        <div className="p-4 border-b workspace-rule flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium workspace-ink tracking-tight">
              Ingested RAG Knowledge Documents ({knowledgeDocs.length})
            </h3>
            <p className="text-sm workspace-muted mt-0.5">
              Grounding corpus utilized by Research Agent and Email Copywriter
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefreshKnowledge}
            isLoading={isLoadingKnowledge}
            leftIcon={<LineIcon name="refresh-circle-1-clockwise" className="w-3 h-3" />}
          >
            Refresh Corpus
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm font-normal tracking-tight border-collapse">
            <thead className="workspace-canvas border-b workspace-rule workspace-muted uppercase text-sm">
              <tr>
                <th className="py-3 px-4 font-normal">Source document</th>
                <th className="py-3 px-4 font-normal">Category</th>
                <th className="py-3 px-4 font-normal">Content Excerpt</th>
                <th className="py-3 px-4 font-normal">Ingested Date</th>
                <th className="py-3 px-4 font-normal text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {knowledgeDocs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm workspace-muted">
                    No knowledge documents loaded yet. Click &quot;Refresh Corpus&quot; or scrape a website above.
                  </td>
                </tr>
              ) : (
                knowledgeDocs.map((doc) => {
                  const isScraped = doc.category === "scraped_web";
                  const isFramework = doc.category === "framework";

                  return (
                    <tr key={doc.id} className="workspace-hover transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium workspace-ink">{doc.title}</div>
                        {doc.metadata?.url && (
                          <a
                            href={doc.metadata.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm workspace-text hover:underline flex items-center gap-1 mt-0.5"
                          >
                            <LineIcon name="globe-1" className="w-2.5 h-2.5" />
                            <span>{doc.metadata.url.replace(/^https?:\/\//, "").split("/")[0]}</span>
                          </a>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`rounded-[2px] border-0 py-[2px] px-2 text-sm font-normal tracking-tight inline-block ${
                            isScraped
                              ? "workspace-canvas workspace-text"
                              : isFramework
                              ? "bg-purple-700/10 text-purple-600"
                              : "bg-zinc-700/10 workspace-text"
                          }`}
                        >
                          {isScraped ? "Scraped Web" : isFramework ? "Copywriting Framework" : "Market Intelligence"}
                        </span>
                      </td>

                      <td className="py-3 px-4 max-w-sm">
                        <p className="workspace-text text-sm line-clamp-2 leading-relaxed">
                          {doc.content}
                        </p>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-sm workspace-muted">
                        {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : "Built-in Core"}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        {doc.workspaceId ? (
                          <button
                            type="button"
                            onClick={() => onDeleteKnowledgeDoc(doc.id)}
                            className="p-1 workspace-muted hover:text-rose-600 transition-colors cursor-pointer"
                            title="Delete Document"
                          >
                            <LineIcon name="trash-3" className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-sm workspace-muted">Protected</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
