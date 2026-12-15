/* ==========================================================
   api/sitemap.js — dynamic sitemap generator
   URL: GET /sitemap.xml  (via vercel.json rewrite)

   Lists only the quality pages we want indexed: homepage, the
   six club pages, /how-to-play, /blog + posts, /archive, /about,
   /privacy and /contact.
   Thin dated puzzle pages (/{club}/{date}) are intentionally
   excluded — they are noindex,follow and reachable via /archive
   for crawling. The old /{club}-football-quiz and
   /football-top-10-quiz landing pages were merged into the club
   pages / homepage and now 301-redirect there (see vercel.json).
   ========================================================== */

import { POSTS, UPDATED } from "./blog-post.js";
import { VALID_CLUBS } from "../lib/puzzle-meta.js";

const BASE = "https://topclubten.com";

// Pages whose content is regenerated fresh every day — lastmod is always
// "today" rather than a fixed date.
const DAILY = [
  { loc: "/",                              priority: "1.0" },
  { loc: "/archive",                       priority: "0.6" },
];

// Static informational pages — lastmod is the date each file was actually
// last edited (from git history), not a value that drifts out of sync.
const STATIC = [
  { loc: "/how-to-play", changefreq: "monthly", priority: "0.5", lastmod: "2026-10-14" },
  { loc: "/blog",        changefreq: "weekly",  priority: "0.7", lastmod: "2026-11-10" },
  { loc: "/author/nathan-sherzer", changefreq: "monthly", priority: "0.5", lastmod: "2026-12-16" },
  { loc: "/about",       changefreq: "monthly", priority: "0.6", lastmod: "2026-10-14" },
  { loc: "/privacy",     changefreq: "monthly", priority: "0.3", lastmod: "2026-10-14" },
  { loc: "/contact",     changefreq: "monthly", priority: "0.3", lastmod: "2026-10-14" },
];

function londonToday() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/London" });
}

function urlTag({ loc, changefreq, priority, lastmod }) {
  return [
    "  <url>",
    `    <loc>${BASE}${loc}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : "",
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    "  </url>"
  ].filter(Boolean).join("\n");
}

export default async function handler(req, res) {
  const today = londonToday();

  // Club pages come from the live club list, so a new club enters the sitemap on its start date.
  const clubEntries = [...VALID_CLUBS].map(c => ({ loc: `/${c}`, priority: "0.9" }));
  const dailyUrls = [DAILY[0], ...clubEntries, ...DAILY.slice(1)].map(p => urlTag({ ...p, changefreq: "daily", lastmod: today }));
  const staticUrls = STATIC.map(p => urlTag(p));

  const blogUrls = Object.entries(POSTS)
    .filter(([, date]) => date <= today)
    .map(([slug, date]) => urlTag({
      loc:        `/blog/${slug}`,
      lastmod:    UPDATED[slug] || date,
      changefreq: "monthly",
      priority:   "0.7"
    }));

  // Dated puzzle pages (/{club}/{date}) are deliberately NOT listed here.
  // They are thin, near-duplicate archive stubs and are served with
  // noindex,follow (see api/puzzle-page.js). Google still reaches them by
  // crawling through /archive and the puzzle-nav links to honour the
  // noindex; we just don't actively submit ~400 low-value URLs. Only the
  // quality pages (home, clubs, how-to-play, blog, archive) belong here.

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...dailyUrls,
    ...staticUrls,
    ...blogUrls,
    "</urlset>"
  ].join("\n");

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  return res.status(200).send(xml);
}
