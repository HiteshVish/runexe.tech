import Link from "next/link";
import { formatPostDate, type BlogPost } from "@/lib/blog/types";
import { ArrowIcon } from "./icons";

export default function PostCard({ post, compact = false }: { post: BlogPost; compact?: boolean }) {
  return (
    <Link href={`/blog/${post.slug}`} className="bl-card" data-spot>
      <span className="bl-glow" aria-hidden="true" />
      <div className="bl-cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={post.cover} alt={post.coverAlt} width={1376} height={768} loading="lazy" decoding="async" />
      </div>
      <div className="bl-card-body">
        <div className="bl-card-text">
          <span className="bl-cat">{post.category}</span>
          <h3>{post.title}</h3>
          {!compact && <p>{post.excerpt}</p>}
        </div>
        <div className="bl-card-foot">
          <span className="bl-meta">
            {compact ? (
              `${post.readMinutes} min read`
            ) : (
              <>
                <time dateTime={post.date}>{formatPostDate(post.date)}</time>
                <span className="sep">•</span>
                {post.readMinutes} min read
              </>
            )}
          </span>
          <span className="bl-arrow">
            {!compact && "Read article"} <ArrowIcon />
          </span>
        </div>
      </div>
    </Link>
  );
}
