import Link from "next/link";
import ArticleToc from "@/components/blog/ArticleToc";
import ShareBar from "@/components/blog/ShareBar";
import { CheckIcon } from "@/components/blog/icons";
import DiagramRenderer from "@/lib/blog/diagrams/renderer";
import { shareLinks } from "@/lib/blog/share";
import { formatPostDate, type Block, type BlogPost } from "@/lib/blog/types";

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "p":
      return <p>{block.text}</p>;
    case "quote":
      return (
        <figure className="ba-quote">
          <blockquote>“{block.text}”</blockquote>
          <figcaption>{block.cite}</figcaption>
        </figure>
      );
    case "list":
      return (
        <ul className="ba-list">
          {block.items.map((it, i) => (
            <li key={`list-${i}-${it.lead.slice(0, 24)}`}>
              <CheckIcon />
              <span>
                <strong>{it.lead}</strong> {it.text}
              </span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <div className="ba-steps">
          {block.items.map((it, i) => (
            <div className="ba-step" key={`step-${i}-${it.title.slice(0, 24)}`}>
              <span>STEP {String(i + 1).padStart(2, "0")}</span>
              <h3>{it.title}</h3>
              <p>{it.text}</p>
            </div>
          ))}
        </div>
      );
  }
}

function sectionClass(id: string): string {
  if (id === "key-takeaways") return "ba-section ba-section--takeaways";
  if (id === "practical-checklist") return "ba-section ba-section--checklist";
  if (id === "next-step") return "ba-section ba-section--next";
  return "ba-section";
}

/**
 * Header, cover, table of contents and body of an article.
 * Shared by the public page and the admin draft preview so both always look the same.
 * `url` is the public address of the article, used by the share links.
 */
export default function ArticleView({ post, url }: { post: BlogPost; url: string }) {
  const share = shareLinks(url, post.title);
  const primaryCta =
    post.internalLinks?.find((l) => l.url === "/#contact" || l.url === "/#services") ||
    post.internalLinks?.[0];

  return (
    <>
      <header className="bl-wrap ba-head">
        <div className="ba-crumbs-row">
          <nav aria-label="Breadcrumb" className="ba-crumbs">
            <Link href="/">Home</Link>
            <span className="sep">/</span>
            <Link href="/blog">Blog</Link>
            <span className="sep">/</span>
            <span aria-current="page">{post.category}</span>
          </nav>
          <span className="ba-badge">{post.category}</span>
        </div>

        <h1 className="ba-title">{post.title}</h1>
        {post.excerpt ? <p className="ba-deck">{post.excerpt}</p> : null}

        <div className="ba-bar">
          <div className="bl-meta">
            <span className="ba-author">{post.author}</span>
            <span className="sep">|</span>
            <time dateTime={post.date}>{formatPostDate(post.date)}</time>
            <span className="sep">|</span>
            <span>{post.readMinutes} min read</span>
          </div>
          <ShareBar url={url} title={post.title} />
        </div>

        <div className="ba-hero bl-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.cover}
            alt={post.coverAlt}
            width={1376}
            height={768}
            loading="eager"
            decoding="async"
            fetchPriority="high"
          />
          <div className="ba-hero-fade" aria-hidden="true" />
        </div>
      </header>

      <div className="bl-wrap ba-layout">
        <aside className="ba-aside">
          <ArticleToc sections={post.sections.map(({ id, title }) => ({ id, title }))} />
          <div className="ba-share-card">
            <b>Share this insight</b>
            <p>Send this breakdown to your operations or product team.</p>
            <div>
              <a href={share.linkedin} target="_blank" rel="noopener noreferrer">
                LinkedIn
              </a>
              <a href={share.x} target="_blank" rel="noopener noreferrer">
                X / Twitter
              </a>
            </div>
          </div>
        </aside>

        <article className="ba-body">
          <p className="ba-intro">{post.intro}</p>
          {post.sections.map((s, i) => (
            <section key={s.id} id={s.id} className={sectionClass(s.id)}>
              <h2>
                <span>{`${String(i + 1).padStart(2, "0")} //`}</span>
                {s.title}
              </h2>
              {s.blocks.map((b, j) => (
                <BlockView key={j} block={b} />
              ))}
              {post.educationalVisuals
                ?.filter(
                  (v) =>
                    v.diagramSpec &&
                    (!v.placementAfterSection ||
                      v.placementAfterSection === s.id ||
                      v.placementAfterSection === s.title),
                )
                .map((v, vi) => (
                  <DiagramRenderer key={`${s.id}-diagram-${vi}`} spec={v.diagramSpec} alt={v.alt} />
                ))}
            </section>
          ))}

          {post.educationalVisuals
            ?.filter((v) => v.diagramSpec && !v.placementAfterSection)
            .map((v, vi) => (
              <DiagramRenderer key={`diagram-end-${vi}`} spec={v.diagramSpec} alt={v.alt} />
            ))}

          {primaryCta ? (
            <aside className="ba-inline-cta" aria-label="Next step">
              <span className="ba-inline-cta-kicker">RunExe</span>
              <h2>Ready to turn this into a working system?</h2>
              <p>
                {primaryCta.reason ||
                  "Talk through scope, architecture and delivery with the engineering team."}
              </p>
              <Link href={primaryCta.url} className="bl-btn bl-btn--primary">
                {primaryCta.url === "/#contact" ? "Start a project" : "Explore next step"}
              </Link>
            </aside>
          ) : null}

          {post.references && post.references.length > 0 && (
            <div className="ba-refs">
              <b>Source references</b>
              <ol>
                {post.references.map((r, i) => (
                  <li key={`${r.title}-${i}`}>
                    <span>[{i + 1}]</span>
                    <span>
                      {r.source} —{" "}
                      {r.url && /^https:\/\//i.test(r.url) ? (
                        <a href={r.url} target="_blank" rel="noopener noreferrer">
                          <em>{r.title}</em>
                        </a>
                      ) : (
                        <em>{r.title}</em>
                      )}
                      , {r.year}.
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </article>
      </div>
    </>
  );
}
