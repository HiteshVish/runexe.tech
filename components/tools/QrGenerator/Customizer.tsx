"use client";

import { ECC_LEVELS, OUTPUT_SIZES } from "@/lib/qr/constants";
import type { EccLevel, QrCustomize } from "@/lib/qr/types";

const PRESET_CLASSIC = { fgColor: "#000000", bgColor: "#ffffff" } as const;
/** Matches site --crimson */
const PRESET_BRAND = { fgColor: "#8B1A1A", bgColor: "#F8EEEE" } as const;
const PRESET_NAVY = { fgColor: "#0B1C39", bgColor: "#FFFFFF" } as const;

type Props = {
  custom: QrCustomize;
  hasLogo: boolean;
  onChange: (patch: Partial<QrCustomize>) => void;
  onLogo: (file: File | null) => void;
  contrastWarnings: string[];
};

function isPreset(custom: QrCustomize, preset: { fgColor: string; bgColor: string }): boolean {
  return (
    custom.fgColor.toLowerCase() === preset.fgColor.toLowerCase() &&
    custom.bgColor.toLowerCase() === preset.bgColor.toLowerCase()
  );
}

export default function Customizer({ custom, hasLogo, onChange, onLogo, contrastWarnings }: Props) {
  return (
    <div className="dt-stack">
      <p className="qr-section-title">Style &amp; export</p>
      <div className="qr-chips" role="group" aria-label="Quick color presets">
        <button
          type="button"
          className="qr-chip"
          aria-pressed={isPreset(custom, PRESET_CLASSIC)}
          onClick={() => onChange({ ...PRESET_CLASSIC })}
        >
          Classic B&amp;W
        </button>
        <button
          type="button"
          className="qr-chip"
          aria-pressed={isPreset(custom, PRESET_BRAND)}
          onClick={() => onChange({ ...PRESET_BRAND })}
        >
          Brand red
        </button>
        <button
          type="button"
          className="qr-chip"
          aria-pressed={isPreset(custom, PRESET_NAVY)}
          onClick={() => onChange({ ...PRESET_NAVY })}
        >
          Deep Navy
        </button>
      </div>
      <div className="qr-row2">
        <label className="dt-field">
          Foreground
          <input
            type="color"
            className="dt-input"
            value={custom.fgColor}
            onChange={(e) => onChange({ fgColor: e.target.value })}
          />
        </label>
        <label className="dt-field">
          Background
          <input
            type="color"
            className="dt-input"
            value={custom.bgColor}
            onChange={(e) => onChange({ bgColor: e.target.value })}
          />
        </label>
      </div>
      <p className="qr-hint">
        Use a light background with darker modules. If contrast is too low, we slightly adjust colors so scanners still
        read the code.
      </p>
      {contrastWarnings.map((w) => (
        <p key={w} className="qr-note-warn">
          {w}
        </p>
      ))}
      <div className="qr-style-grid">
        <label className="dt-field">
          Output size
          <select
            className="dt-input"
            value={custom.size}
            onChange={(e) => onChange({ size: parseInt(e.target.value, 10) })}
          >
            {OUTPUT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} px
              </option>
            ))}
          </select>
        </label>
        <label className="dt-field">
          Quiet zone
          <input
            className="dt-input"
            type="number"
            min={0}
            max={10}
            value={custom.margin}
            onChange={(e) => onChange({ margin: parseInt(e.target.value, 10) || 0 })}
          />
        </label>
        <label className="dt-field">
          Error correction
          <select
            className="dt-input"
            value={hasLogo ? "H" : custom.ecc}
            disabled={hasLogo}
            onChange={(e) => onChange({ ecc: e.target.value as EccLevel })}
          >
            {ECC_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          {hasLogo ? (
            <span className="qr-hint">Raised to H when a logo is added — better for overlay scanning.</span>
          ) : null}
        </label>
      </div>
      <label className="dt-field">
        Center logo (optional)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="dt-input"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            onLogo(f);
          }}
        />
        <span className="qr-hint">
          Shown at up to 20% of the QR. Logos reduce scan reliability — test before printing.
        </span>
      </label>
    </div>
  );
}
