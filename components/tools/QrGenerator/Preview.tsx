"use client";

import { RefObject } from "react";

type Props = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  ready: boolean;
  errors: string[];
  warnings: string[];
  previewBg?: string;
  meta?: string;
};

export default function Preview({ canvasRef, ready, errors, warnings, previewBg, meta }: Props) {
  const statusClass = errors.length ? "err" : ready ? "ok" : undefined;
  const statusText = errors.length
    ? errors[0]
    : warnings.length
      ? warnings[0]
      : ready
        ? "Scan-ready"
        : "Fill required fields.";

  return (
    <div className="qr-preview-panel">
      <div className="qr-preview-head">
        <p className="qr-section-title">Live preview</p>
        {meta ? <span className="qr-preview-meta">{meta}</span> : null}
      </div>
      <p aria-live="polite" className={`dt-status qr-preview-status${statusClass ? ` ${statusClass}` : ""}`}>
        {statusText}
      </p>
      <div
        className={`qr-preview-box${ready ? " is-ready" : ""}`}
        style={ready && previewBg ? { backgroundColor: previewBg } : undefined}
      >
        {!ready ? (
          <p className="qr-preview-empty">
            {errors.length
              ? errors.join(" ")
              : "Enter the details on the left. The QR appears here when the payload is valid."}
          </p>
        ) : null}
        <canvas
          ref={canvasRef}
          aria-label="QR code preview"
          role="img"
          className={ready ? "is-visible" : "is-hidden"}
        />
      </div>
    </div>
  );
}
