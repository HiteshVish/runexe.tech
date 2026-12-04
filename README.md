# runexe.tech (Next.js)

Next.js 15 App Router port of the RunExe Technology site and tools. Legacy HTML/PHP sources are preserved under [`legacy/`](legacy/) for reference.

## Develop

This project uses Node.js 24 (`.nvmrc` and `package.json` `engines`). Other projects on this machine are unaffected. On Vercel, `engines.node` is `24.x`, which selects the Node.js 24 function runtime.

```bash
cp .env.example .env.local   # GST, temp mail, Gemini, Cloudflare, and BLOG_ADMIN_SECRET
nvm use
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Routes

| Path | Description |
|------|-------------|
| `/` | Marketing home (GSAP, Lenis, Three.js) |
| `/tools/json-formatter` | Client-side JSON tool |
| `/tools/tempmail` | Temp mail UI + `/api/tempmail` |
| `/tools/invoice` | Invoice generator + `/api/invoice/*` |

## Environment

See [`.env.example`](.env.example). For GST lookup: `GST_LOOKUP_ENABLED=true`, `GST_RAPIDAPI_KEY`, optional `GST_RAPIDAPI_HOST`.

Optional GeoIP: `npm run update-geoip` writes `lib/invoice/data/dbip-country-lite.mmdb`.

## Deploy (Vercel)

- Set env vars in the Vercel project.
- Node.js 24.x is set in `package.json` and overrides the dashboard Node.js version for new deployments.
- PDF generation uses `@sparticuz/chromium-min` 158 with Puppeteer 25.19 on `/api/invoice/pdf` (see [`vercel.json`](vercel.json)). The function stays at 1024 MB and 60 seconds.

## Build

```bash
npm run build
npm run start
```