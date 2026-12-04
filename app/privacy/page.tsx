import JsonLd, { breadcrumbList, graph } from "@/components/seo/JsonLd";
import CookiePreferences from "@/components/legal/CookiePreferences";
import { EMAIL, ORG_ID, PHONES, SITE_NAME, SITE_URL, WEBSITE_ID, pageMetadata } from "@/lib/seo/site";
import "@/styles/legal.css";

const description =
  "How RunExe Technology handles visitor data, browser tools, invoices, temporary email, the speed test, cookies, and admin sign-in on runexe.tech.";

export const metadata = pageMetadata({
  title: "Privacy Policy | RunExe Technology",
  description,
  path: "/privacy",
});

const ld = graph(breadcrumbList([
  { name: "Home", path: "/" },
  { name: "Privacy Policy", path: "/privacy" },
]), {
  "@type": "WebPage",
  "@id": `${SITE_URL}/privacy#page`,
  url: `${SITE_URL}/privacy`,
  name: "Privacy Policy",
  description,
  isPartOf: { "@id": WEBSITE_ID },
  publisher: { "@id": ORG_ID },
});

export default function PrivacyPage() {
  return (
    <article className="legal-page">
      <JsonLd data={ld} />
      <p className="legal-kicker">Legal</p>
      <h1>Privacy Policy</h1>
      <p className="legal-lead">
        This page describes what {SITE_NAME} actually does with information on runexe.tech. It is not a legal opinion
        and it does not promise compliance with every privacy law.
      </p>
      <p className="legal-meta">Last updated 4 December 2026.</p>

      <nav className="legal-toc" aria-label="On this page">
        <strong>On this page</strong>
        <ol>
          <li><a href="#who">Who we are</a></li>
          <li><a href="#visitors">Information from visitors</a></li>
          <li><a href="#tools">Browser-only tools</a></li>
          <li><a href="#invoice">Invoice generator</a></li>
          <li><a href="#tempmail">Temporary email</a></li>
          <li><a href="#speed">Speed test and rate limits</a></li>
          <li><a href="#cookies">Cookies and preferences</a></li>
          <li><a href="#analytics">Analytics and other services</a></li>
          <li><a href="#retention">Retention and deletion</a></li>
          <li><a href="#rights">Privacy rights</a></li>
          <li><a href="#contact">Contact</a></li>
        </ol>
      </nav>

      <h2 id="who">Who we are</h2>
      <p>
        The site is published by {SITE_NAME}. The public contact address is{" "}
        <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. The phone numbers shown on the site are{" "}
        {PHONES.map((p) => p.display).join(" and ")}. A registered company number, tax number, and postal address are
        not published on this page. Do not treat a sample invoice in the invoice tool as those details.
      </p>

      <h2 id="visitors">Information from visitors</h2>
      <p>Ordinary browsing does not ask for an account. The site can still receive:</p>
      <ul>
        <li>Technical data a browser sends with a request, such as IP address, user agent, and the page URL.</li>
        <li>Hosting headers that may include an approximate city, region, or country. The speed test can display those.</li>
        <li>Whatever you type into a tool that is processed on the server, described below.</li>
        <li>Admin sign-in details, which are only for people operating the blog.</li>
      </ul>
      <p>
        There is no public contact form and no working newsletter. Mail sent to {EMAIL} is ordinary email, handled by
        whatever mailbox receives that address. This site does not show or store those messages.
      </p>
      <p>
        Public pages may be read by search and AI crawlers. The robots file allows that for page content and blocks
        /api/ and /admin.
      </p>

      <h2 id="tools">Browser-only tools</h2>
      <p>
        These tools run in your browser. Their inputs are not uploaded to RunExe for processing: JSON formatter,
        Base64 encoder, JWT decoder, UUID generator, hash generator, image compressor, QR code generator, password
        generator, word counter, and PDF Studio.
      </p>
      <ul>
        <li>Passwords use <code>crypto.getRandomValues</code>. They are not saved in local storage or the address bar.</li>
        <li>The JWT decoder reads the header and payload. It does not check the signature.</li>
        <li>
          PDF Studio keeps the file in the tab. Whiteout is not secure redaction. A drawn signature is an image, not a
          certificate signature. Encrypted PDFs and some damaged files cannot be edited.
        </li>
        <li>Image compression uses the canvas in the tab and removes EXIF by re-encoding. Files are not uploaded.</li>
        <li>QR codes, including Wi-Fi and UPI codes, are drawn locally and are not stored.</li>
      </ul>
      <p>The tools directory labels each tool “Runs in your browser” or “Server-assisted”.</p>

      <h2 id="invoice">Invoice generator</h2>
      <p>
        The form stays in the browser until you request a preview or a PDF. That request sends the invoice, including
        a logo or signature if you added one, to the server so it can render the document. The invoice is not written
        to a database. The response is sent with a cache policy that tells browsers and shared caches not to store it.
      </p>
      <p>Lookups happen only when you use them:</p>
      <ul>
        <li>IFSC codes are requested from Razorpay’s public IFSC service.</li>
        <li>Indian PIN codes are requested from the Postal PIN API at api.postalpincode.in.</li>
        <li>EU VAT numbers are checked with the European Commission VIES service.</li>
        <li>A GSTIN is sent to a lookup provider only when that feature is configured and turned on.</li>
      </ul>
      <p>
        A country guess for the form can be made from your IP with a local GeoIP database. That result is not saved as
        a profile. Tax totals are a calculation in the tool, not tax advice.
      </p>
      <p>
        If you tick “Remember on this device”, the business profile is stored in this browser under{" "}
        <code>runexe-invoice-profile</code>. The last invoice number may be stored as{" "}
        <code>runexe-invoice-last-number</code>. You can remove both below.
      </p>

      <h2 id="tempmail">Temporary email</h2>
      <p>
        Temporary mail is server-assisted. RunExe creates a random tag and asks Testmail.app for mail sent to that
        address. Messages are not saved in a RunExe database. HTML is sanitized before it is shown. Attachment links
        are kept only when they are HTTPS links on testmail.app.
      </p>
      <p>
        The page countdown starts at 10 minutes. A separate HttpOnly cookie, <code>tempmail_inbox</code>, lasts 2
        hours, is limited to <code>/api/tempmail</code>, and is marked SameSite=Lax. In production it is also marked
        Secure. It is what proves this browser may read that tag. How long Testmail.app keeps the mail is up to
        Testmail. Do not use the inbox for private, financial, or account-recovery mail.
      </p>

      <h2 id="speed">Speed test and rate limits</h2>
      <p>
        The speed test transfers data with this site. Downloads are capped at 15 MB and upload reading stops at 2.5
        MB. Results depend on the path to the host, the browser, and the network, so they are approximate.
      </p>
      <p>
        The info request shows your IP address back to you and sends that IP to ipapi.co for an ISP or network name.
        City and country, when present, come from hosting headers. Results are not stored as a history.
      </p>
      <p>
        Public APIs, including the speed test, invoice routes, and temporary mail, are rate limited. Production stores
        a SHA-256 hash of the limit name and the IP address in Cloudflare D1, not the raw IP as the row key. Counters
        older than about two hours are deleted. If that database is not configured, production refuses the request
        instead of falling back to an in-memory counter. Local development uses memory. Admin login failures are
        counted separately and are not a public visitor profile.
      </p>

      <h2 id="cookies">Cookies and preferences</h2>
      <p>
        The public site does not load an analytics or advertising script, and it does not set a cookie for marketing.
        A consent banner is not shown because there is no non-essential tracker to block. Essential storage is:
      </p>
      <ul>
        <li>
          <code>blog_admin_session</code> — set only after a successful admin login. HttpOnly, SameSite=Lax, Secure in
          production, and it expires after 7 days. It is not set for ordinary visitors.
        </li>
        <li>
          <code>tempmail_inbox</code> — set only after you generate a temporary address. See above.
        </li>
        <li>
          <code>runexe-theme</code> in local storage — light or dark, and only after you choose a theme. Until then the
          page follows the system setting.
        </li>
        <li>Invoice local storage keys, only if you use “Remember on this device” or download an invoice.</li>
      </ul>
      <p>
        Admin draft handoff uses <code>sessionStorage</code> in the browser that is editing a post. It is not a public
        visitor cookie.
      </p>
      <h3>Change what this browser saved</h3>
      <p>
        These buttons affect only this browser. They cannot delete the HttpOnly admin or temporary-mail cookies. Sign
        out of the admin to clear the admin cookie. The temporary-mail cookie expires on its own, or you can clear
        cookies for runexe.tech in the browser settings.
      </p>
      <CookiePreferences />

      <h2 id="analytics">Analytics and other services</h2>
      <p>
        There is no Google Analytics, Tag Manager, advertising pixel, or similar visitor tracker in the application.
        Search-engine verification meta tags are not analytics. Fonts are included with the site build and are not
        requested from Google on each page view.
      </p>
      <p>The site is built to run on Vercel. Production rate limits use Cloudflare D1 when that database is configured. The blog database can be synced to Cloudflare storage for the operators of the site. Visitors do not get an account there.</p>
      <p>
        Blog drafts can be generated by the admin with Google Gemini, and cover images can be generated with a
        Cloudflare Workers AI model. That processing is for RunExe’s own editorial workflow. It is not applied to text
        you type into the public tools.
      </p>
      <p>
        Outbound links to Instagram, Facebook, and Google leave this site. Those sites set their own cookies after you
        open them. This site does not embed their tracking pixels.
      </p>

      <h2 id="retention">Retention and deletion</h2>
      <ul>
        <li>Invoice, preview, and PDF payloads are not stored as invoices after the response is sent.</li>
        <li>Temporary-mail messages are not copied into a RunExe database.</li>
        <li>Speed-test results are not stored as a history.</li>
        <li>Rate-limit rows are hashes and are eligible for deletion after about two hours.</li>
        <li>The admin session cookie lasts up to 7 days. The temporary-mail cookie lasts 2 hours.</li>
        <li>Theme and invoice local storage stay until you clear them or your browser deletes them.</li>
        <li>Blog posts and their images stay published until an editor changes or removes them.</li>
      </ul>
      <p>
        Server and host logs may still record IP addresses and request paths for security and operations. This
        application does not define how long Vercel or Cloudflare keep those logs.
      </p>

      <h2 id="rights">Privacy rights</h2>
      <p>
        Depending on where you live, including India, the UK, and the EEA, you may have rights to access, correct, or
        delete personal information, or to object to certain uses. This page does not decide whether a particular
        statute applies to you. Email {EMAIL} and describe the request. We can act on data this site actually holds.
        We cannot delete mail that Testmail.app or ipapi.co holds under their own rules, and we cannot see HttpOnly
        cookies from a normal email.
      </p>
      <p>
        Browser-only tool data never reaches us, so the way to delete it is to close the tab or use the buttons above
        for the local storage keys.
      </p>

      <h2 id="contact">Contact</h2>
      <p>
        Privacy questions: <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. You can also use the phone numbers published in the
        footer. See the <a href="/terms">Terms of Service</a> for how the free tools may be used.
      </p>
    </article>
  );
}
