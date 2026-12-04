import sanitizeHtml from "sanitize-html";

const MAX_HTML_CHARS = 200_000;

/**
 * Email HTML is rendered in the temp-mail page. Only formatting tags survive.
 * Scripts, event handlers, and non-https images are removed.
 */
export function sanitizeEmailHtml(input: unknown): string {
  if (typeof input !== "string" || !input) return "";
  return sanitizeHtml(input.slice(0, MAX_HTML_CHARS), {
    allowedTags: [
      "a", "b", "blockquote", "br", "code", "div", "em", "h1", "h2", "h3", "h4",
      "hr", "i", "img", "li", "ol", "p", "pre", "span", "strong", "table", "tbody",
      "td", "th", "thead", "tr", "u", "ul",
    ],
    allowedAttributes: {
      a: ["href", "title"],
      img: ["src", "alt", "width", "height"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
  });
}

export function plainEmailText(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.slice(0, MAX_HTML_CHARS);
  return text.length ? text : null;
}
