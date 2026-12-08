/* ==========================================================
   api/archive.js — Vercel serverless function
   URL: GET /api/archive

   Returns a JSON list of past puzzle dates (never today or future).
   The archive page uses this list to populate its date picker.

   Response: { "dates": ["2026-07-13", "2026-07-12", ...] }
             sorted newest-first.
   ========================================================== */

import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { londonToday, puzzleNumber, recentArchiveDates, loadPuzzle, VALID_CLUBS } from "../lib/puzzle-meta.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const today = londonToday();
  let dates = await recentArchiveDates(ROOT, today);

  // Optional ?club=: only list dates on which that club actually has a
  // puzzle, so a club added later (e.g. Newcastle) shows no navigation to
  // dates before it launched, and numbers its own puzzles from #1.
  const club = req.query && req.query.club;
  if (club) {
    if (!VALID_CLUBS.has(club)) return res.status(400).json({ error: "Unknown club." });
    const has = await Promise.all(dates.map(async d => !!(await loadPuzzle(ROOT, club, d))));
    dates = dates.filter((_, i) => has[i]);
  }

  const puzzles = dates.map(date => ({ date, puzzleNumber: puzzleNumber(date, club) }));

  res.setHeader("Cache-Control", "public, max-age=3600");
  return res.status(200).json({ puzzles });
}
