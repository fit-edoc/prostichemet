"use client";

import { useEffect, useRef, useState } from "react";
import { crmApi } from "../../services/api";
import type { ProspectLead } from "../../types";
import { LineIcon } from "../common/LineIcon";
import { Button } from "../ui/Button";
import { getAvatarColor, getCompanyInitials } from "./dashboardUtils";

interface ColdEmailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lead: ProspectLead | null;
  selectedFramework: string;
  onSelectFramework: (framework: string) => void;
  isGeneratingEmail: boolean;
  activeColdEmail: { subject: string; body: string } | null;
  onOutcome: () => void;
}

const frameworks = [
  { value: "PAS", label: "Problem, agitation, solution" },
  { value: "Observation-Insight-Value", label: "Observation, insight, value" },
];

export function ColdEmailDrawer({
  isOpen, onClose, lead, selectedFramework, onSelectFramework,
  isGeneratingEmail, activeColdEmail, onOutcome,
}: ColdEmailDrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element || !isOpen) return;
    element.showModal();
    return () => element.close();
  }, [isOpen, lead?.id]);

  if (!isOpen || !lead) return null;

  async function recordOutcome(action: "won" | "lost") {
    if (!lead || saving) return;
    setSaving(true);
    try {
      await crmApi.recordFeedback(lead.id, action);
      setFeedback("Marked as " + action + ".");
      onOutcome();
    } catch {
      setFeedback("Could not save the outcome. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function copyEmail() {
    if (!activeColdEmail) return;
    try {
      await navigator.clipboard.writeText(["Subject: " + activeColdEmail.subject, activeColdEmail.body].join("\n\n"));
      setCopyMessage("Copied");
    } catch {
      setCopyMessage("Copy failed");
    }
  }

  const mailStatus = lead.domainHasMx === true ? "Domain can receive mail"
    : lead.domainHasMx === false ? "No MX record" : "Domain unchecked";

  return (
    <dialog ref={dialog} aria-labelledby="email-heading" onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="email-drawer workspace-accent rounded-3xl">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 px-5 py-4">
          <span className="workspace-paper workspace-ink grid size-11 place-items-center rounded-2xl text-xl">
            <LineIcon name="envelope-1" />
          </span>
          <h2 id="email-heading" className="flex-1 text-xl font-semibold tracking-tight">Cold email</h2>
          <button type="button" aria-label="Close email" onClick={onClose} className="workspace-icon-button workspace-paper">
            <LineIcon name="xmark" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <section className="workspace-paper space-y-4 rounded-3xl p-5">
            <div className="flex items-center gap-3">
              <span className={getAvatarColor(lead.id || lead.companyName)}>
                {getCompanyInitials(lead.contactName || lead.companyName)}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold break-words">{lead.contactName || lead.companyName}</h3>
                <p className="workspace-muted text-sm">{[lead.contactTitle, lead.contactName && lead.companyName].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="text-sm tabular-nums">{lead.fitScore ?? lead.score ?? 0}/100</span>
            </div>
            <div className="workspace-canvas flex items-center gap-3 rounded-2xl p-3 text-sm">
              <LineIcon name="envelope-1" />
              <div className="min-w-0">
                <p className="break-all">{lead.contactEmail || "No email listed"}</p>
                {lead.contactEmail && <p className="workspace-muted">{mailStatus}</p>}
              </div>
            </div>
            {!!lead.fitReasons?.length && <details className="workspace-text text-sm">
              <summary className="cursor-pointer font-medium">Score breakdown</summary>
              <ul className="mt-2 space-y-1">{lead.fitReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            </details>}
          </section>

          <section className="workspace-paper rounded-3xl p-5">
            <h3 className="mb-3 font-semibold">Email framework</h3>
            <div className="grid grid-cols-2 gap-2">
              {frameworks.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={selectedFramework === value}
                  disabled={isGeneratingEmail}
                  onClick={() => {
                    if (selectedFramework === value) return;
                    setCopyMessage("");
                    onSelectFramework(value);
                  }}
                  className={`rounded-2xl p-3 text-left text-sm cursor-pointer disabled:cursor-wait ${selectedFramework === value ? "workspace-accent" : "workspace-canvas workspace-text"}`}>
                  <span className="mb-1 flex items-center justify-between font-semibold">
                    {value === "PAS" ? "PAS" : "OIV"}
                    {selectedFramework === value && <LineIcon name="check" />}
                  </span>
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section aria-live="polite" className="workspace-paper rounded-3xl p-5">
            {isGeneratingEmail ? (
              <p className="workspace-muted flex items-center justify-center gap-2 py-8">
                <LineIcon name="spinner-3" className="animate-spin" /> Drafting email…
              </p>
            ) : activeColdEmail ? <>
              <h3 className="workspace-muted mb-1 text-sm">Subject</h3>
              <p className="font-semibold break-words">{activeColdEmail.subject}</p>
              <p className="workspace-text mt-5 whitespace-pre-wrap break-words leading-relaxed">{activeColdEmail.body}</p>
            </> : <p className="workspace-muted">The email draft is unavailable.</p>}
          </section>

          <section className="workspace-paper rounded-3xl p-5">
            <h3 className="mb-3 font-semibold">Outcome</h3>
            <div className="flex flex-wrap gap-2">
              <Button disabled={saving} variant="secondary" leftIcon={<LineIcon name="check-circle-1" />} onClick={() => recordOutcome("won")}>Mark won</Button>
              <Button disabled={saving} variant="secondary" leftIcon={<LineIcon name="xmark-circle" />} onClick={() => recordOutcome("lost")}>Mark lost</Button>
            </div>
            {feedback && <p role="status" className="mt-3 text-sm">{feedback}</p>}
          </section>
        </div>
        <footer className="flex items-center justify-between gap-3 p-4">
          <Button variant="secondary" onClick={copyEmail} disabled={isGeneratingEmail || !activeColdEmail}
            leftIcon={<LineIcon name={copyMessage === "Copied" ? "check" : "file-multiple"} />}>
            {copyMessage || "Copy email"}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </footer>
      </div>
    </dialog>
  );
}
