/* ==========================================================
   api/archive-page.js: Vercel serverless function
   URL: GET /archive  (via vercel.json rewrite)

   Serves templates/archive.html. The page is server-rendered with:
   - the default club's (Arsenal) list of recent puzzle numbers and
     dates, so the list exists without JavaScript. No question text is
     listed. The dropdown then swaps in the chosen club's list client-side;
   - the three newest blog posts, read from blog/index.html;
   - a plain-HTML "Play today's puzzle" block of club links.
   Archive replay pages are noindex, so they are not linked in the HTML.
   ========================================================== */

import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { londonToday, recentArchiveDates, loadPuzzle, puzzleNumber, esc } from "../lib/puzzle-meta.js";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const DEFAULT_CLUB = "arsenal";

function formatDate(iso) {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
  });
}

async function renderList(today) {
  const dates = await recentArchiveDates(ROOT, today);
  const has = await Promise.all(dates.map(async d => !!(await loadPuzzle(ROOT, DEFAULT_CLUB, d))));
  const rows = dates.filter((_, i) => has[i]).slice(0, 10);
  if (!rows.length) return "";
  return rows.map(d => `
    <div class="archive-entry">
      <div class="archive-entry-header" role="button" tabindex="0" aria-label="Play Puzzle #${puzzleNumber(d, DEFAULT_CLUB)}">
        <span class="archive-date">Puzzle #${puzzleNumber(d, DEFAULT_CLUB)} &middot; ${esc(formatDate(d))}</span>
        <span class="archive-toggle">▶ Play</span>
      </div>
    </div>`).join("");
}

// Newest three posts, parsed from the blog index cards so the list needs no
// separate upkeep.
async function renderBlog() {
  let idx;
  try { idx = await readFile(join(ROOT, "blog", "index.html"), "utf-8"); } catch { return ""; }
  const cards = [...idx.matchAll(/<a class="blog-card" href="([^"]+)">\s*<span class="blog-card-date">([^<]+)<\/span>\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].slice(0, 3);
  if (!cards.length) return "";
  const items = cards.map(([, href, date, title, blurb]) => {
    let b = blurb.replace(/<[^>]+>/g, "").trim();
    if (b.length > 170) b = b.slice(0, 170).replace(/\s+\S*$/, "") + "...";
    return `
      <div class="archive-blog-item">
        <h3><a href="${href}">${title.trim()}</a></h3>
        <span class="archive-blog-date">${date}</span>
        <p>${b}</p>
      </div>`;
  }).join("");
  return `<section class="seo-section archive-info">
    <h2>Latest from the Club Ten blog</h2>
    <div class="archive-blog-list">${items}
    </div>
    <p><a href="/blog">All blog posts</a></p>
  </section>`;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");

  let template;
  try {
    template = await readFile(join(ROOT, "templates", "archive.html"), "utf-8");
  } catch {
    return res.status(500).send("Template not found.");
  }

  const today = londonToday();
  const [list, blog] = await Promise.all([renderList(today), renderBlog()]);
  const html = template
    .replace("<!--ARCHIVE_SSR-->", list)
    .replace("<!--ARCHIVE_BLOG-->", blog);

  res.setHeader("Cache-Control", "public, max-age=1800");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
}
