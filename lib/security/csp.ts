/**
 * Enforced policy for the existing site.
 * The theme boot script and Next.js runtime scripts are inline, and several tools set style attributes.
 * PDF.js loads /pdf.worker.min.mjs and may fall back to a blob worker.
 * Invoice, QR, and image tools draw data and blob images in the browser.
 * There is no Three.js and no browser WebAssembly.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
].join("; ");
