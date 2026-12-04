"use client";

import { useEffect, useState, type ComponentType } from "react";
import type { PdfStudioAppProps } from "./PdfStudioApp";

const DEFAULT_TITLE = "Free Online PDF Editor";
const DEFAULT_LEAD = "Edit, merge, split and sign PDFs in your browser. Files stay on this device.";

export default function PdfStudioClient(props: PdfStudioAppProps) {
  const [App, setApp] = useState<ComponentType<PdfStudioAppProps> | null>(null);

  useEffect(() => {
    let live = true;
    void import("./PdfStudioApp").then((mod) => {
      if (live) setApp(() => mod.default);
    });
    return () => {
      live = false;
    };
  }, []);

  // The editor itself cannot be server-rendered. This heading is in the first HTML
  // response so the page has one h1 before the editor loads.
  if (!App) {
    return (
      <div className="tool-page">
        <div className="ps-page">
          <h1 className="ps-hero-title">{props.headerTitle ?? DEFAULT_TITLE}</h1>
          <p className="ps-hero-lead">{props.headerLead ?? DEFAULT_LEAD}</p>
          <p>Loading PDF Studio…</p>
        </div>
      </div>
    );
  }

  return <App {...props} />;
}
