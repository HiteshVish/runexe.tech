"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const STAGES = [
  "Starting",
  "Researching",
  "Building brief",
  "Writing",
  "Fact checking",
  "Creating visual",
  "Saving draft",
] as const;

type GenerateResponse = {
  slug?: string;
  warning?: string;
  warnings?: string[];
  researchStatus?: string;
  qualityStatus?: string;
  qualityScore?: number;
  error?: string;
  code?: string;
  canRetryWithoutResearch?: boolean;
  closestDuplicate?: { title: string; similarity: number } | null;
};

/** Asks the server to run the research-first editorial pipeline and open the draft. */
export default function GenerateWithAi() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [angle, setAngle] = useState("");
  const [audience, setAudience] = useState("");
  const [region, setRegion] = useState("india");
  const [researchDepth, setResearchDepth] = useState<"standard" | "deep">("standard");
  const [coverPreference, setCoverPreference] = useState("auto");
  const [customCoverPrompt, setCustomCoverPrompt] = useState("");
  const [allowWithoutResearch, setAllowWithoutResearch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [error, setError] = useState("");
  const [canRetryWithoutResearch, setCanRetryWithoutResearch] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  async function runGenerate(forceWithoutResearch: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    setCanRetryWithoutResearch(false);
    setSummary(null);
    setStageIdx(1);

    const tick = window.setInterval(() => {
      setStageIdx((i) => (i < STAGES.length - 2 ? i + 1 : i));
    }, 8000);

    const allow = forceWithoutResearch || allowWithoutResearch;

    try {
      const res = await fetch("/api/admin/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          angle: angle || undefined,
          targetAudience: audience || undefined,
          region: region || undefined,
          researchDepth,
          coverPreference: coverPreference === "custom" ? "custom" : coverPreference,
          customCoverPrompt: customCoverPrompt || undefined,
          allowWithoutResearch: allow,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as GenerateResponse;
      window.clearInterval(tick);
      if (!res.ok || !data.slug) {
        setError(data.error ?? "The blog could not be generated. Try again.");
        setCanRetryWithoutResearch(Boolean(data.canRetryWithoutResearch));
        if (data.canRetryWithoutResearch) setAllowWithoutResearch(true);
        setBusy(false);
        setStageIdx(0);
        return;
      }
      setStageIdx(STAGES.length - 1);
      const bits = [
        data.researchStatus ? `Research: ${data.researchStatus}` : null,
        data.qualityStatus ? `Quality: ${data.qualityStatus}${data.qualityScore != null ? ` (${data.qualityScore})` : ""}` : null,
        data.closestDuplicate
          ? `Closest post: ${data.closestDuplicate.title} (${Math.round(data.closestDuplicate.similarity * 100)}%)`
          : null,
        data.warnings?.length ? `${data.warnings.length} warning(s)` : null,
      ].filter(Boolean);
      setSummary(bits.join(" · ") || "Draft saved.");
      router.push(
        `/admin/posts/${data.slug}/edit?generated=${data.warning || data.warnings?.length ? "warning" : "1"}`,
      );
      router.refresh();
    } catch {
      window.clearInterval(tick);
      setError("Network error. If the request was still running, check the list below for a new draft.");
      setBusy(false);
      setStageIdx(0);
    }
  }

  return (
    <form
      className="adm-card adm-gen adm-gen--accent"
      onSubmit={(e) => {
        e.preventDefault();
        void runGenerate(false);
      }}
    >
      <div>
        <h2 className="adm-gen-title">Generate a researched draft</h2>
        <p className="adm-hint">
          Researches the topic when Search is available, writes a structured article, fact-checks it, then creates a
          cover. Always saved as a draft — nothing goes live until you publish.
        </p>
      </div>

      <div className="adm-row adm-row--2">
        <div className="adm-field">
          <label htmlFor="ai-topic">Topic (optional)</label>
          <input
            id="ai-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. AI workflow vs AI agent for SMEs"
            maxLength={300}
            disabled={busy}
          />
        </div>
        <div className="adm-field">
          <label htmlFor="ai-angle">Angle (optional)</label>
          <input
            id="ai-angle"
            value={angle}
            onChange={(e) => setAngle(e.target.value)}
            placeholder="Distinct angle if the topic already exists"
            maxLength={300}
            disabled={busy}
          />
        </div>
      </div>

      <div className="adm-row adm-row--3">
        <div className="adm-field">
          <label htmlFor="ai-audience">Audience</label>
          <input
            id="ai-audience"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            placeholder="Founders, ops leaders…"
            disabled={busy}
          />
        </div>
        <div className="adm-field">
          <label htmlFor="ai-region">Region</label>
          <select id="ai-region" value={region} onChange={(e) => setRegion(e.target.value)} disabled={busy}>
            <option value="india">India</option>
            <option value="global">Global</option>
            <option value="custom">Custom / other</option>
          </select>
        </div>
        <div className="adm-field">
          <label htmlFor="ai-depth">Research depth</label>
          <select
            id="ai-depth"
            value={researchDepth}
            onChange={(e) => setResearchDepth(e.target.value as "standard" | "deep")}
            disabled={busy}
          >
            <option value="standard">Standard</option>
            <option value="deep">Deep</option>
          </select>
        </div>
      </div>

      <div className="adm-row adm-row--2">
        <div className="adm-field">
          <label htmlFor="ai-cover-pref">Cover preference</label>
          <select
            id="ai-cover-pref"
            value={coverPreference}
            onChange={(e) => setCoverPreference(e.target.value)}
            disabled={busy}
          >
            <option value="auto">Auto</option>
            <option value="editorial-concept">Editorial concept</option>
            <option value="workflow">Workflow</option>
            <option value="before-after">Before / after</option>
            <option value="custom">Custom prompt</option>
          </select>
        </div>
        <div className="adm-field">
          <label htmlFor="ai-cover-prompt">Custom cover prompt</label>
          <input
            id="ai-cover-prompt"
            value={customCoverPrompt}
            onChange={(e) => setCustomCoverPrompt(e.target.value)}
            placeholder="Primary visual instruction (optional)"
            disabled={busy}
          />
        </div>
      </div>

      <label className="adm-check">
        <input
          type="checkbox"
          checked={allowWithoutResearch}
          onChange={(e) => setAllowWithoutResearch(e.target.checked)}
          disabled={busy}
        />
        Allow draft if live web research is unavailable (recommended — still fact-checked and never auto-published)
      </label>

      <div className="adm-gen-row">
        <button type="submit" className="adm-btn adm-btn--primary" disabled={busy}>
          {busy ? "Generating…" : "Generate researched draft"}
        </button>
      </div>

      {busy ? (
        <p className="adm-hint" role="status">
          {STAGES[stageIdx]}… This usually takes 30–90 seconds. Keep this page open.
        </p>
      ) : null}
      {summary ? <p className="adm-hint">{summary}</p> : null}
      {error ? (
        <div className="adm-err" role="alert" style={{ marginBottom: 0 }}>
          <p style={{ margin: 0 }}>{error}</p>
          {canRetryWithoutResearch ? (
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              style={{ marginTop: 12 }}
              disabled={busy}
              onClick={() => void runGenerate(true)}
            >
              Generate draft without live research
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
