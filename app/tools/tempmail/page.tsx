import TempmailApp from "@/components/tools/TempmailApp";
import JsonLd, { faqPage, graph, toolApp, toolsCrumb } from "@/components/seo/JsonLd";
import ToolGuide, { type GuideFaq, type GuideSection } from "@/components/seo/ToolGuide";
import { SITE_URL, pageMetadata } from "@/lib/seo/site";

const description =
  "Create a disposable email address for testing sign-ups. No signup. Messages are fetched for that inbox and are not stored by RunExe.";

export const metadata = pageMetadata({
  title: "Free Temporary Email Generator (No Signup) | RunExe",
  description,
  path: "/tools/tempmail",
});

const sections: GuideSection[] = [
  {
    heading: "Where it runs",
    body: "This is a server-assisted tool. RunExe creates a random inbox tag and asks Testmail.app for messages sent to that address. Message contents are not written into a RunExe database. The page sanitizes HTML in your browser before it is shown.",
  },
  {
    heading: "How long it lasts",
    body: "The on-screen countdown starts at 10 minutes. The inbox cookie lasts 2 hours and is limited to /api/tempmail. After it expires, this browser cannot read that tag. How long Testmail.app keeps the underlying mail is controlled by Testmail, not by this site.",
  },
  {
    heading: "Restrictions",
    list: [
      "Use it for testing and throwaway sign-ups you are allowed to make. Do not use it to impersonate someone, evade a ban, or receive mail you are not entitled to.",
      "The address is not a private mailbox. Anyone who knows the tag could try to use it, and the cookie is what ties the inbox to this browser.",
      "Attachment links are kept only when they are HTTPS links on testmail.app. Other download URLs are dropped.",
      "Requests are rate limited by a hash of the visitor IP.",
    ],
  },
];

const faq: GuideFaq[] = [
  {
    q: "Is temporary mail private?",
    a: "No. It is a disposable inbox processed by Testmail.app and then shown to the browser that holds the inbox cookie. Do not use it for passwords, payment mail, or anything you need to keep.",
  },
  {
    q: "Do you store the messages?",
    a: "RunExe does not save the inbox in its database. The message is fetched from Testmail.app when you refresh, then discarded with the request.",
  },
];

const appLd = toolApp("tempmail", {
  description,
  category: "DeveloperApplication",
  features: [
    "Generate a disposable email address without signing up",
    "Real inbox with refresh",
    "HTML and plain-text message views",
    "SPF and DKIM results per message",
    "Attachment and .eml downloads",
  ],
});

export default function TempmailPage() {
  return (
    <>
      <JsonLd data={graph(toolsCrumb("Temporary Email", "/tools/tempmail"), appLd, faqPage(`${SITE_URL}/tools/tempmail`, faq))} />
      <TempmailApp />
      <ToolGuide
        tool="tempmail"
        intro="A disposable inbox for testing. It is not a private email account."
        sections={sections}
        faq={faq}
      />
    </>
  );
}
