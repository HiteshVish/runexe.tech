import type { GuideFaq, GuideSection } from "@/components/seo/ToolGuide";

export const SPEED_TEST_DESCRIPTION =
  "Measure download, upload and latency against RunExe servers. Free Internet Speed Test — no signup.";

export const speedTestSections: GuideSection[] = [
  {
    heading: "What it does",
    body: "RunExe Internet Speed Test measures idle ping, then streams multi-connection download and upload transfers against runexe.tech API endpoints. It shows your download speed prominently, plus upload and unloaded/loaded latency.",
  },
  {
    heading: "Who it is for",
    list: [
      "Anyone who wants a quick, clear Mbps reading",
      "Developers checking network quality before demos or remote work",
      "People who care about latency under load, not just headline speed",
    ],
  },
  {
    heading: "How to use it",
    ordered: true,
    list: [
      "Open the tool — the test starts automatically.",
      "Watch download Mbps update live, then upload and latency appear.",
      "Press the circular button (or Space) to stop or run again.",
    ],
  },
  {
    heading: "How speed is measured",
    list: [
      "Ping: ten sequential requests; the first is discarded as warmup. Idle ping uses the minimum; jitter is the mean absolute difference between consecutive samples.",
      "Download: four parallel streams of incompressible random bytes for about eight seconds. Early TCP slow-start samples are excluded from the final average.",
      "Upload: three parallel 2 MB chunk posts for about eight seconds, timed with upload progress events.",
      "Loaded latency pings run during download and upload to estimate delay under load.",
    ],
  },
  {
    heading: "Privacy",
    body: "The test downloads and uploads data against this site, so it uses your connection and the hosting provider’s bandwidth. Download transfers are capped at 15 MB and upload reading stops at 2.5 MB. Your IP address is taken from the request, shown back to you, and sent to ipapi.co for an ISP and network name. City and country, when shown, come from hosting headers such as Vercel or Cloudflare. Results are not saved as a history. The same IP is hashed for short-lived rate-limit counters.",
  },
  {
    heading: "Limitations",
    list: [
      "Results reflect the path to RunExe’s hosting region, not every ISP peering path or a CDN edge near you.",
      "Browser, VPN, Wi-Fi congestion and CPU load can change numbers between runs.",
      "Upload chunk size is capped for serverless payload limits; extremely fast links may be constrained by that design.",
      "The ISP line depends on ipapi.co and may be empty on localhost or when that lookup times out. Numbers are approximate, not a guaranteed line rate.",
    ],
  },
];

export const speedTestFaq: GuideFaq[] = [
  {
    q: "What unit is shown?",
    a: "Megabits per second (Mbps), the standard network marketing unit. Divide by 8 for approximate megabytes per second (MB/s).",
  },
  {
    q: "Why do results vary by server?",
    a: "Throughput and latency depend on routing to the specific host that serves this site. A test against a distant region or a congested path will differ from a nearby CDN speed test.",
  },
  {
    q: "What is loaded latency?",
    a: "Loaded latency is ping measured while download or upload is running. A large gap versus unloaded ping often means bufferbloat — excess delay when the link is busy.",
  },
  {
    q: "Do you store my IP or results on servers?",
    a: "No permanent result store. IP/geo headers are only used for the live client line under the metrics.",
  },
  {
    q: "Is this tool free?",
    a: "Yes. No signup required. The measurement API is part of the free RunExe tools set.",
  },
];
