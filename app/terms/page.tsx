import JsonLd, { breadcrumbList, graph } from "@/components/seo/JsonLd";
import { EMAIL, ORG_ID, PHONES, SITE_NAME, SITE_URL, WEBSITE_ID, pageMetadata } from "@/lib/seo/site";
import "@/styles/legal.css";

const description =
  "Terms for using the RunExe Technology website and free tools, including acceptable use, availability, and tool limits.";

export const metadata = pageMetadata({
  title: "Terms of Service | RunExe Technology",
  description,
  path: "/terms",
});

const ld = graph(breadcrumbList([
  { name: "Home", path: "/" },
  { name: "Terms of Service", path: "/terms" },
]), {
  "@type": "WebPage",
  "@id": `${SITE_URL}/terms#page`,
  url: `${SITE_URL}/terms`,
  name: "Terms of Service",
  description,
  isPartOf: { "@id": WEBSITE_ID },
  publisher: { "@id": ORG_ID },
});

export default function TermsPage() {
  return (
    <article className="legal-page">
      <JsonLd data={ld} />
      <p className="legal-kicker">Legal</p>
      <h1>Terms of Service</h1>
      <p className="legal-lead">
        These terms cover the public website and the free tools on runexe.tech. They are not a client contract for
        custom software work. A paid project is governed by the written agreement for that project, when there is one.
      </p>
      <p className="legal-meta">Last updated 4 December 2026.</p>
      <p className="legal-review">
        <strong>Not a lawyer’s opinion.</strong> Sections marked “Review needed” still need a decision from the
        business owner, and a lawyer should review the page before it is treated as final. Publishing this text does
        not mean every privacy or consumer law has been cleared.
      </p>

      <h2>The site and the free tools</h2>
      <p>
        {SITE_NAME} provides the site and the tools as free utilities. You do not need an account to use them. The
        tools directory marks each one as running in your browser or as server-assisted. Server-assisted tools are the
        invoice generator, temporary email, and the speed test.
      </p>
      <p>
        You keep the files and text you process. Sending an invoice for preview or PDF rendering gives us permission
        to process that request only to return the document. It does not transfer ownership of your invoice to us.
      </p>

      <h2>Acceptable use</h2>
      <p>Use the site in line with the law that applies to you, and without harming other people or the service. In particular:</p>
      <ul>
        <li>Do not send invoices, QR codes, or other output that misrepresent who you are.</li>
        <li>Do not use temporary email to impersonate someone, to take over an account, or to receive mail you are not allowed to receive.</li>
        <li>Do not use the speed test to flood the host. Transfers are capped and requests are rate limited.</li>
        <li>Do not probe, scan, or disrupt the site, the admin area, or another visitor’s inbox.</li>
        <li>Do not submit malware or content you do not have the right to process.</li>
      </ul>
      <p>We may refuse a request that hits a rate limit or that the security checks reject. That is an operational control, not a promise to monitor every use.</p>

      <h2>Prohibited activities</h2>
      <ul>
        <li>Breaking into the site, the blog admin, or another person’s mailbox.</li>
        <li>Bypassing rate limits or trying to read an inbox tag that is not yours.</li>
        <li>Using the tools to commit fraud, to send unlawful threats, or to infringe someone else’s rights.</li>
        <li>Reselling the free tools as a hosted service of your own without permission.</li>
        <li>Presenting tool output, including tax totals or a signature image, as a government filing or a certified signature.</li>
      </ul>

      <h2>Availability</h2>
      <p>
        The free tools are provided as available. Hosting, third-party lookups, Testmail.app, and ipapi.co can fail or
        change. There is no uptime guarantee and no support entitlement for the free tools. A client support commitment
        exists only if a separate written agreement says so.
      </p>
      <p className="legal-review">
        <strong>Review needed.</strong> The owner should decide whether any maintenance window, status page, or support
        hours will be promised. None are promised here.
      </p>

      <h2>Intellectual property</h2>
      <p>
        The site design, the RunExe name, the logo, and the text RunExe publishes (including blog posts) belong to
        their owners. You may not copy the branding or republish the blog as your own. Tool ideas and layouts are not
        a licence to clone the product.
      </p>
      <p>
        Your inputs stay yours. Browser-only tools never need to receive a licence beyond what your own browser does
        locally. For the invoice tool, you grant a limited permission to process the submission in memory to produce
        the preview or PDF.
      </p>
      <p className="legal-review">
        <strong>Review needed.</strong> The legal owner of the brand and of the site code (individual, partnership, or
        company) is not identified beyond the name {SITE_NAME}. The owner should confirm that name before relying on
        this clause.
      </p>

      <h2>Third-party services</h2>
      <p>Some features call other services. Their terms apply to that call:</p>
      <ul>
        <li>Testmail.app for temporary email.</li>
        <li>Razorpay’s public IFSC API, the Postal PIN API, and the EU VIES service for invoice lookups.</li>
        <li>A GST lookup provider, only when that option is configured.</li>
        <li>ipapi.co for the speed test’s ISP line.</li>
        <li>Vercel and Cloudflare for hosting and, when configured, rate-limit storage and blog storage.</li>
      </ul>
      <p>
        Google Gemini and Cloudflare Workers AI are used by the blog editors, not by the public tools. Links to
        Instagram, Facebook, and Google leave this site.
      </p>

      <h2>Tool accuracy and limits</h2>
      <ul>
        <li>
          Invoice tax totals are arithmetic from the rates you enter. India GST uses a rounded split so CGST and SGST
          match. The tool is not tax advice and it does not file a return.
        </li>
        <li>
          The JWT decoder does not verify signatures. A decoded token can be forged. Verify tokens on your own server.
        </li>
        <li>
          PDF Studio can merge, split, rotate, reorder, add text and images, draw a signature image, watermark, crop
          the visible box, and compress. Whiteout does not erase hidden text. It does not apply a certificate
          signature. Raster compression can make text unselectable.
        </li>
        <li>
          The password generator uses the browser’s cryptographic random source. The strength number is an estimate of
          the pool, not proof that a site will accept the password.
        </li>
        <li>
          The speed test measures the path to this site, with the caps described in the <a href="/privacy">Privacy Policy</a>.
          It is not a guaranteed line speed.
        </li>
        <li>Temporary email is disposable and is not a private mailbox.</li>
      </ul>

      <h2>Disclaimers</h2>
      <p>
        The free tools are provided “as is” and “as available”. To the extent the law allows, {SITE_NAME} disclaims
        warranties of accuracy, fitness for a particular purpose, and uninterrupted operation. Some laws do not allow
        a disclaimer to remove rights you already have, and those rights stay in place.
      </p>
      <p className="legal-review">
        <strong>Review needed.</strong> No liability cap, indemnity, or governing law is stated. Choosing a cap, a
        court, or the law of a country needs the owner and a lawyer. Do not assume a particular court or statute
        applies because of this page.
      </p>
      <p className="legal-review">
        <strong>Review needed.</strong> No minimum age is stated. If the owner wants to exclude children from the
        tools or from temporary email, that rule has to be added after review.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms by changing this page. The date at the top is the date of the current text. A paid
        client contract does not change because this page changes.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Phone:{" "}
        {PHONES.map((p) => p.display).join(" and ")}. How personal information is handled is described in the{" "}
        <a href="/privacy">Privacy Policy</a>.
      </p>
    </article>
  );
}
