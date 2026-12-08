/* ==========================================================
   api/archive-page.js: Vercel serverless function
   URL: GET /archive  (via vercel.json rewrite)

   Serves templates/archive.html: the club-select dropdown with its
   JS-fetched list of recent puzzles, plus a plain-HTML "Play today's
   puzzle" block of links to every club page (crawlable internal links
   without JavaScript). There is no server-rendered list of past puzzle
   links: those pages are noindex, so the list added nothing for search.
   ========================================================== */

import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");

  let template;
  try {
    template = await readFile(join(ROOT, "templates", "archive.html"), "utf-8");
  } catch {
    return res.status(500).send("Template not found.");
  }

  const html = template;

  res.setHeader("Cache-Control", "public, max-age=1800");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
}
