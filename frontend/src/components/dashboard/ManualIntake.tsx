"use client";

import { ChoiceMenu } from "../ui/ChoiceMenu";
import { useState, type FormEvent } from "react";
import { crmApi } from "../../services/api";
import type { ICPProfile, ManualIntakeResult } from "../../types";
import { Button } from "../ui/Button";

const stateLabels: Record<string, string> = {
  preview: "Preview", saved: "Saved", duplicate: "Duplicate", no_evidence: "No evidence of a current need",
  quota_exhausted: "AI budget exhausted", failed: "Could not check", not_checked: "Waiting for a later run",
};

export function ManualIntake({ icp, onComplete }: { icp?: ICPProfile; onComplete: () => void }) {
  const [mode, setMode] = useState<"post" | "csv">("post");
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ManualIntakeResult>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!icp || busy) return;
    const form = new FormData(event.currentTarget);
    const save = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "save";
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      if (mode === "csv" && (!file || file.size > 20000)) throw new Error("Choose a CSV file under 20 KB.");
      const input = mode === "csv" ? { csv: await file!.text() } : {
        text: String(form.get("text") || ""),
        company: String(form.get("company") || ""),
        email: String(form.get("email") || ""),
        url: String(form.get("url") || ""),
      };
      setResult(await crmApi.intake({ icpId: icp.id, save, ...input }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not check the input.");
    } finally {
      setBusy(false);
      onComplete();
    }
  }

  const inputClass = "w-full rounded-md workspace-canvas px-3 py-2";
  return (
    <details className="workspace-paper border-y workspace-rule px-4 py-3">
      <summary className="cursor-pointer font-medium workspace-ink">Add leads manually</summary>
      {!icp ? <p className="mt-3 workspace-muted">Create an ICP to score submissions.</p> :
        <form onSubmit={submit} className="mt-4 space-y-4">
          <p className="workspace-muted">Scoring against {icp.title}</p>
          <label className="block">
            Input method
            <ChoiceMenu label="Input method" value={mode} disabled={busy} className="mt-2 w-full"
              onChange={(value) => setMode(value === "csv" ? "csv" : "post")}
              options={[{ value: "post", label: "Paste a post or enquiry" }, { value: "csv", label: "Upload CSV" }]} />
          </label>
          {mode === "post" ? <>
            <label className="block">Post or enquiry<textarea name="text" required maxLength={2500} rows={4} className={inputClass} /></label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>Company or requester<input name="company" maxLength={150} className={inputClass} /></label>
              <label>Contact email<input name="email" type="email" maxLength={250} className={inputClass} /></label>
              <label>Source URL<input name="url" type="url" maxLength={1000} className={inputClass} /></label>
            </div>
          </> : <label className="block">CSV with up to five rows and a text column. Optional columns are company, email and url.
            <input type="file" accept=".csv,text/csv" required onChange={(event) => setFile(event.target.files?.[0])} className={inputClass} />
          </label>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" disabled={busy}>Preview</Button>
            <Button type="submit" value="save" disabled={busy}>{busy ? "Checking…" : "Check and save"}</Button>
          </div>
          {error && <p role="alert">{error}</p>}
          {result && <div role="status" className="space-y-2">
            <p>{result.usage.requests_used} AI requests · {result.usage.input_tokens} input tokens · {result.usage.output_tokens} output tokens</p>
            {result.items.map((item) => <div key={item.row} className="border-t workspace-rule pt-2">
              <p className="font-medium">Row {item.row} · {stateLabels[item.status]} {item.score != null && `· ${item.score}/100`}</p>
              {item.message && <p>{item.message}</p>}
              {item.need && <>
                <p>{item.need.service}</p>
                <blockquote className="workspace-muted">“{item.need.evidence}”</blockquote>
                <p>{item.need.location} · {item.need.date || "Date unlisted"} · {item.need.budget || "Budget unlisted"}</p>
                <p className="workspace-muted">{item.reasons?.join(" · ")}</p>
              </>}
            </div>)}
          </div>}
        </form>}
    </details>
  );
}
