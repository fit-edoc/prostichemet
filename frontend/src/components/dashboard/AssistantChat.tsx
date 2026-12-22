"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, LoaderCircle, MessageCircle, Trash2, X } from "lucide-react";
import { researchApi } from "../../services/api";
import type { ICPProfile } from "../../types";

type Turn = { question: string; answer: string };

export function AssistantChat({ icp, remaining, refreshUsage }: {
  icp?: ICPProfile; remaining?: number; refreshUsage: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    if (!pending && dialog.current?.open) input.current?.focus();
  }, [pending, turns]);

  async function send() {
    const question = draft.trim();
    if (pending || !question || remaining === 0) return;
    setPending(question);
    setError("");
    setDraft("");
    try {
      const history = turns.slice(-2).map(turn => ({ ...turn, answer: turn.answer.slice(0, 600) }));
      const { answer } = await researchApi.chat({ question, history, icpId: icp?.id });
      setTurns(previous => [...previous, { question, answer }]);
    } catch (cause) {
      setDraft(question);
      setError(cause instanceof Error ? cause.message : "Could not reach the assistant.");
    } finally {
      setPending("");
      refreshUsage();
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); input.current?.focus(); }}
      className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-[var(--work-action)] px-4 py-3 text-[var(--work-action-ink)] shadow-lg">
      <MessageCircle size={19} /> Ask Prospail
    </button>
    <dialog ref={dialog} aria-label="Prospail assistant"
      className="workspace-paper workspace-ink fixed inset-auto right-3 bottom-3 m-0 h-[min(640px,92dvh)] w-[min(420px,94vw)] rounded-3xl p-0 shadow-2xl backdrop:bg-black/20 sm:right-6 sm:bottom-6">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 px-5 py-4">
          <MessageCircle size={21} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg">Ask Prospail</h2>
            <p className="workspace-muted truncate text-sm">{icp?.title || "All workspace leads"}</p>
          </div>
          <button type="button" aria-label="Clear conversation" disabled={!!pending}
            onClick={() => { setTurns([]); setError(""); setDraft(""); }} className="p-2"><Trash2 size={17} /></button>
          <button type="button" aria-label="Close chat" onClick={() => dialog.current?.close()} className="p-2"><X size={20} /></button>
        </header>
        <div ref={feed} role="log" className="workspace-canvas min-h-0 flex-1 space-y-4 overflow-y-auto p-4 whitespace-pre-wrap wrap-anywhere">
          {!turns.length && !pending && <div className="space-y-3">
            <p className="pt-3 text-xl leading-tight">What would you like to work on?</p>
            <p className="workspace-muted text-sm">Gemini sees your question, two recent exchanges, profile context, status counts and up to five lead examples. It can draft messages and explain scores. It cannot send or edit anything.</p>
            {["Who should I follow up with first?", "Summarize my pipeline by status.", "Draft an email for my highest-scoring lead."].map(text =>
              <button key={text} type="button" className="workspace-paper block rounded-2xl px-4 py-3 text-left shadow-sm"
                onClick={() => { setDraft(text); input.current?.focus(); }}>{text}</button>)}
          </div>}
          {turns.map(({ question, answer }, index) => <div key={index} className="space-y-3">
            <p className="ml-auto w-fit max-w-[90%] rounded-2xl bg-[var(--work-accent)] px-4 py-3">{question}</p>
            <p className="workspace-paper rounded-2xl px-4 py-3">{answer}</p>
          </div>)}
          {pending && <><p className="text-right">{pending}</p><p className="flex gap-2"><LoaderCircle className="animate-spin" size={18} /> Checking your workspace?</p></>}
          {error && <p role="alert">{error}</p>}
        </div>
        <form className="p-4" onSubmit={event => { event.preventDefault(); void send(); }}>
          <div className="flex items-end gap-2">
            <textarea ref={input} aria-label="Ask a question" placeholder="Ask about your leads?" rows={2} maxLength={600}
              className="workspace-canvas min-w-0 flex-1 resize-none rounded-2xl p-3" value={draft} disabled={!!pending}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }} />
            <button aria-label="Send question" disabled={!draft.trim() || !!pending || remaining === 0}
              className="rounded-full bg-[var(--work-action)] p-3 text-[var(--work-action-ink)] disabled:opacity-40"><ArrowUp size={20} /></button>
          </div>
          <p className="workspace-muted mt-2 text-xs">One AI request per message{remaining != null && ` ? ${remaining} left today`}</p>
        </form>
      </div>
    </dialog>
  </>;
}
