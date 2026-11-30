"use client";

import { useEffect, useState } from "react";
import { shareLinks } from "@/lib/blog/share";
import { LinkIcon } from "./icons";

export default function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const links = shareLinks(url, title);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <div className="ba-share">
      <span className="ba-share-label">Share</span>
      <a href={links.linkedin} target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn">
        in
      </a>
      <a href={links.x} target="_blank" rel="noopener noreferrer" aria-label="Share on X">
        X
      </a>
      <button type="button" onClick={copy} aria-label="Copy article link">
        <LinkIcon />
        <span role="status">{copied ? "Copied!" : "Copy Link"}</span>
      </button>
    </div>
  );
}
