/* ==========================================================
   api/home-page.js — Vercel serverless function
   URL: GET /  (via vercel.json rewrite)

   The homepage never personalizes to one club server-side — the
   saved club lives only in the visitor's localStorage, and
   js/game.js always shows the picker on "/". So this adds one small
   server-rendered section right after the picker: the newest
   "Stories" (articles), each with a short summary, read from the card
   list in blog/index.html so it needs no separate upkeep. Nothing else
   in index.html is touched — the picker and hidden game shell are
   served exactly as before, so there is no hydration conflict.

   The old "Today's Club Ten challenges" list of ten questions was
   removed on purpose: it added no value for readers and made the page
   look thin to Google's content review.
   ========================================================== */

import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const STORY_COUNT = 4;

// Newest stories, parsed from the blog index cards (newest first).
async function renderStories() {
  let idx;
  try { idx = await readFile(join(ROOT, "blog", "index.html"), "utf-8"); } catch { return ""; }
  const cards = [...idx.matchAll(/<a class="blog-card" href="([^"]+)">\s*<span class="blog-card-date">([^<]+)<\/span>\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].slice(0, STORY_COUNT);
  if (!cards.length) return "";
  const items = cards.map(([, href, date, title, blurb]) => {
    const b = blurb.replace(/<[^>]+>/g, "").trim();
    return `
      <article class="story-item">
        <h3><a href="${href}">${title.trim()}</a></h3>
        <span class="story-date">${date}</span>
        <p>${b}</p>
      </article>`;
  }).join("");
  return `
  <section class="seo-section stories-section" id="latestStories">
    <h2>Latest Club Ten stories</h2>
    <div class="stories-list">${items}
    </div>
    <p class="stories-all"><a href="/blog">All stories</a></p>
  </section>
`;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");

  const section = await renderStories();

  let template;
  try {
    template = await readFile(join(ROOT, "templates", "index.html"), "utf-8");
  } catch {
    return res.status(500).send("Template not found.");
  }

  const anchor = `<p class="picker-hint">10 answers · 3 lives · New puzzle every day</p>\n  </div>`;
  const html = template.replace(anchor, anchor + "\n" + section);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
}
