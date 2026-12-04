"use client";

import { useEffect, useRef } from "react";
import homeBody from "@/lib/home/home-body";
import "@/styles/home.css";

// The markup is a constant string, so the server and the client always render
// the same HTML and the page is visible before any script has run.
const markup = { __html: homeBody };

export default function HomePage() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let cleanup: (() => void) | undefined;
    let cancelled = false;
    // GSAP is only needed for the intro and scroll scenes. Load it after the
    // preloader has painted so it does not compete with the first frame.
    import("@/lib/home/runexe-home")
      .then((mod) => {
        if (cancelled) return;
        try {
          cleanup = mod.initRunexeHome();
        } catch (err) {
          console.error("Home page animations failed to start", err);
        }
      })
      .catch((err) => {
        console.error("Home page animations failed to load", err);
      });

    return () => {
      cancelled = true;
      cleanup?.();
      // The script rewrites parts of the DOM (split text, marquee copies,
      // inline styles). Put the original markup back so a re-mount starts clean.
      root.innerHTML = homeBody;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      id="runexe-home-root"
      suppressHydrationWarning
      dangerouslySetInnerHTML={markup}
    />
  );
}
