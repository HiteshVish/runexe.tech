"use client";

import { useEffect, useState } from "react";
import { getLenis } from "@/lib/site/site-chrome";

const OFFSET = 110;

export default function ArticleToc({ sections }: { sections: { id: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = OFFSET + window.innerHeight * 0.2;
      const current = els.filter((el) => el.getBoundingClientRect().top <= line).pop() ?? els[0];
      if (current) setActive(current.id);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [sections]);

  const go = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    // The site-wide hash handler in site-chrome would otherwise re-scroll with its own offset.
    e.nativeEvent.stopImmediatePropagation();
    setActive(id);
    const lenis = getLenis();
    const y = el.getBoundingClientRect().top + window.scrollY - OFFSET + 10;
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y, behavior: "smooth" });
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <nav className="ba-toc" aria-label="Table of contents">
      <div className="ba-toc-head">
        Table of contents
        <small>{sections.length} sections</small>
      </div>
      <ol>
        {sections.map((s, i) => (
          <li key={s.id}>
            <a href={`#${s.id}`} aria-current={active === s.id ? "true" : undefined} onClick={(e) => go(e, s.id)}>
              <span>{String(i + 1).padStart(2, "0")}.</span>
              {s.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
