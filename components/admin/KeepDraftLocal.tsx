"use client";

import { useEffect } from "react";
import {
  readDraftCoverHandoff,
  readDraftHandoff,
  saveDraftCoverHandoff,
  saveDraftHandoff,
} from "@/lib/blog/draft-handoff";
import type { BlogPost } from "@/lib/blog/types";

type Props = { slug: string; post?: BlogPost };

/** Copies a draft into localStorage so Preview can open it in another tab. */
export default function KeepDraftLocal({ slug, post }: Props) {
  useEffect(() => {
    const stored = readDraftHandoff(slug);
    const source = post ?? stored;
    if (source) saveDraftHandoff(source);
    if (readDraftCoverHandoff(slug) || !source?.cover.startsWith("/media/blog/")) return;
    void fetch(source.cover)
      .then(async (response) => {
        if (!response.ok) return;
        const blob = await response.blob();
        if (blob.size > 1_500_000) return;
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () => reject(reader.error ?? new Error("cover read failed"));
          reader.readAsDataURL(blob);
        });
        saveDraftCoverHandoff(slug, dataUrl);
      })
      .catch(() => undefined);
  }, [slug, post]);

  return null;
}
