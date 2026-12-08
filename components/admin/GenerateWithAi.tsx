"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveDraftCoverHandoff, saveDraftHandoff } from "@/lib/blog/draft-handoff";
import type { BlogPost } from "@/lib/blog/types";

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
  post?: BlogPost;
  warning?: string;
  warnings?: string[];
  researchStatus?: string;
  qualityStatus?: string;
  qualityScore?: number;
  error?: string;
  code?: string;
  canRetryWithoutResearch?: boolean;
  closestDuplicate?: { title: string; similarity: number } | null;
  coverDataUrl?: string;
};

async function rememberCover(slug: string, cover: string): Promise<void> {
  if (!cover.startsWith("/media/blog/")) return;
  const response = await fetch(cover);
  if (!response.ok) return;
  const blob = await response.blob();
  if (blob.size > 1_500_000) return;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("cover read failed"));
    reader.readAsDataURL(blob);
  });
  if (dataUrl.startsWith("data:image/")) saveDraftCoverHandoff(slug, dataUrl);
}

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
  const [showAdvanced, setShowAdvanced] = useState(false);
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
      if (data.post) {
        try {
          if (data.coverDataUrl) saveDraftCoverHandoff(data.slug, data.coverDataUrl);
          else await rememberCover(data.slug, data.post.cover);
          saveDraftHandoff(data.post);
        } catch {
          // Quota / private mode — remote DB sync is the backup.
        }
      }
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
    <section id="adm-generate" className="adm-card adm-gen" aria-labelledby="adm-gen-title">
      <div className="adm-gen-head">
        <div>
          <p className="adm-kicker">AI writer</p>
          <h2 id="adm-gen-title" className="adm-gen-title">
            Generate a researched draft
          </h2>
          <p className="adm-hint">
            Researches the topic, writes the article, fact-checks it, then creates a cover. Always saved as a{" "}
            <strong>draft</strong> — you publish manually.
          </p>
        </div>
        <ul className="adm-gen-badges" aria-label="Pipeline stages">
          <li>Research</li>
          <li>Write</li>
          <li>Fact-check</li>
          <li>Cover</li>
        </ul>
      </div>

      <form
        className="adm-gen-form"
        onSubmit={(e) => {
          e.preventDefault();
          void runGenerate(false);
        }}
      >
        <div className="adm-field adm-field--lg">
          <label htmlFor="ai-topic">What should this post be about?</label>
          <input
            id="ai-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Leave blank to let AI pick a fresh topic, or type e.g. AI workflow vs AI agent for SMEs"
            maxLength={300}
            disabled={busy}
          />
        </div>

        <div className="adm-row adm-row--2">
          <div className="adm-field">
            <label htmlFor="ai-angle">Angle (optional)</label>
            <input
              id="ai-angle"
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              placeholder="Use if a similar post already exists"
              maxLength={300}
              disabled={busy}
            />
          </div>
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
        </div>

        <button
          type="button"
          className="adm-gen-toggle"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((v) => !v)}
          disabled={busy}
        >
          {showAdvanced ? "Hide" : "Show"} advanced options
        </button>

        {showAdvanced ? (
          <div className="adm-gen-advanced">
            <div className="adm-row adm-row--3">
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
              <div className="adm-field">
                <label htmlFor="ai-cover-pref">Cover style</label>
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
            </div>
            <div className="adm-field">
              <label htmlFor="ai-cover-prompt">Custom cover prompt</label>
              <input
                id="ai-cover-prompt"
                value={customCoverPrompt}
                onChange={(e) => setCustomCoverPrompt(e.target.value)}
                placeholder="Describe the visual metaphor (no text in the image)"
                disabled={busy}
              />
            </div>
            <label className="adm-check">
              <input
                type="checkbox"
                checked={allowWithoutResearch}
                onChange={(e) => setAllowWithoutResearch(e.target.checked)}
                disabled={busy}
              />
              Allow draft if live web research is unavailable (recommended)
            </label>
          </div>
        ) : (
          <label className="adm-check adm-check--compact">
            <input
              type="checkbox"
              checked={allowWithoutResearch}
              onChange={(e) => setAllowWithoutResearch(e.target.checked)}
              disabled={busy}
            />
            Allow draft if live research is unavailable
          </label>
        )}

        <div className="adm-gen-footer">
          <button type="submit" className="adm-btn adm-btn--primary adm-btn--lg" disabled={busy}>
            {busy ? "Generating…" : "Generate researched draft"}
          </button>
          <p className="adm-hint">Usually 30–90 seconds. Keep this tab open.</p>
        </div>

        {busy ? (
          <div className="adm-progress" role="status" aria-live="polite">
            <div className="adm-progress-track">
              <div
                className="adm-progress-fill"
                style={{ width: `${Math.max(8, ((stageIdx + 1) / STAGES.length) * 100)}%` }}
              />
            </div>
            <p className="adm-hint">
              <strong>{STAGES[stageIdx]}</strong> — step {stageIdx + 1} of {STAGES.length}
            </p>
          </div>
        ) : null}
        {summary ? <p className="adm-note">{summary}</p> : null}
        {error ? (
          <div className="adm-err" role="alert">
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
    </section>
  );
}
