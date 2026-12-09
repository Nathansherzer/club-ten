/* ==========================================================
   api/club-page.js — Vercel serverless function
   URL: GET /arsenal  (and the other 5 club slugs, via vercel.json rewrite)
        GET /arsenal?date=2026-07-01  (archive replay, still noindex)

   Serves the SAME interactive game page as the static {club}.html
   file, but with today's real puzzle number, club label, question
   and note server-rendered into the page — so the raw HTML response
   (no JS execution required) already contains the actual content,
   instead of the empty shell + client-side fetch this replaces.

   The static {club}.html file is read as the template and only the
   specific dynamic spots are substituted; everything else (markup,
   CSS classes, script tags, nav) is served byte-identical to before.
   Client-side game.js still runs exactly as before and re-fetches
   /api/puzzle — it re-sets the same text it finds already there
   (hydration), it does not need to change.

   Answers, accept-string variants and anything else that could help
   solve the live puzzle are never read into this function at all —
   only clubLabel/question/note/type are pulled off the puzzle object.
   ========================================================== */

import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { podcastBlock } from "../lib/podcast.js";
import {
  VALID_CLUBS, CLUB_NAMES,
  londonToday, puzzleNumber, capitalize, esc, loadPuzzle, loadTodayPuzzle,
  isDateServable
} from "../lib/puzzle-meta.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function isValidDate(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// SEO experiment (started 2026-11-11, review 2026-11-25): these four clubs
// get a stable, club-branded <title> instead of one that changes with every
// day's question, so Google has a consistent signal of what the page is
// about. Arsenal and Tottenham are deliberately left on the original
// per-question title as the comparison group — do not add them here without
// Nathan's sign-off, that would destroy the experiment's control group.
const STABLE_TITLES = {
  "liverpool":           "Liverpool FC Quiz & Daily Football Trivia | Club Ten",
  "chelsea":             "Chelsea FC Quiz & Daily Football Trivia | Club Ten",
  "manchester-city":     "Manchester City Quiz & Daily Football Trivia | Club Ten",
  "manchester-united":   "Manchester United Quiz & Daily Football Trivia | Club Ten",
};
// Description stays club-specific and still carries the real, live puzzle
// number — only the <title> is fully stabilized.
const STABLE_DESCRIPTIONS = {
  "liverpool":         puzzleLabel => `Play Liverpool ${puzzleLabel} today! Test your knowledge of Liverpool legends and football history. Ten answers, three lives, and a new quiz every day.`,
  "chelsea":           puzzleLabel => `Play Chelsea ${puzzleLabel} today! Test your knowledge of Chelsea legends and football history. Ten answers, three lives, and a new quiz every day.`,
  "manchester-city":   puzzleLabel => `Play Man City ${puzzleLabel} today! Test your knowledge of Man City legends and football history. Ten answers, three lives, and a new quiz every day.`,
  "manchester-united": puzzleLabel => `Play Man United ${puzzleLabel} today! Test your knowledge of Man United legends and football history. Ten answers, three lives, and a new quiz every day.`,
};

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");

  const { club } = req.query;
  if (!club || !VALID_CLUBS.has(club)) return res.status(400).send("Unknown club.");

  const today = londonToday();
  const rawDate = req.query.date;
  // An invalid or future date is silently ignored in favour of today rather
  // than erroring — the ?date= param is a client-side archive-play switch,
  // not something this render needs to be strict about.
  const isArchive = isValidDate(rawDate) && rawDate < today;
  const date = isArchive ? rawDate : today;

  // A date outside the rolling archive window is sent to today's puzzle
  // rather than rendered — the full history isn't browsable forever just
  // by hand-editing the URL. Partner/UTM params (e.g. the TPP embed link,
  // which always carries an explicit &date=) are preserved on the bounce
  // so attribution survives even when that specific day has aged out.
  if (isArchive && !(await isDateServable(ROOT, date, today))) {
    const params = new URLSearchParams(req.query);
    params.delete("date");
    params.delete("club");
    const qs = params.toString();
    return res.redirect(302, `/${club}${qs ? `?${qs}` : ""}`);
  }

  let template;
  try {
    template = await readFile(join(ROOT, "templates", `${club}.html`), "utf-8");
  } catch {
    return res.status(500).send("Template not found.");
  }

  // Archive replays (explicit ?date=) never fall back — a missing archive
  // date stays an honest "unavailable" state. Only today's page (no
  // ?date=) falls back to BACKUP_DATE if today's file is missing.
  let data, servedDate, isBackup;
  if (isArchive) {
    data = await loadPuzzle(ROOT, club, date);
    servedDate = date;
    isBackup = false;
  } else {
    ({ data, date: servedDate, isBackup } = await loadTodayPuzzle(ROOT, club, today));
  }

  let html;
  if (!data) {
    // Explicit unavailable state — never a "Puzzle #1" or otherwise
    // fabricated fallback standing in for real content.
    html = template
      .replace(
        `<div id="puzzleLabel"></div>`,
        `<div id="puzzleLabel">Puzzle unavailable</div>`
      )
      .replace(
        `<span class="club" id="clubName"></span>`,
        `<span class="club" id="clubName">${esc(CLUB_NAMES[club])}:</span>`
      )
      .replace(
        `<span id="questionText"></span>`,
        `<span id="questionText">Today's puzzle isn't available right now. Please check back soon.</span>`
      )
      .replace(`<link rel="canonical"`, `<meta name="robots" content="noindex,follow">\n  <link rel="canonical"`);
  } else {
    const num          = puzzleNumber(servedDate, club);
    const question     = data.question;
    const capQuestion  = capitalize(question);
    const clubShort    = data.clubShort || CLUB_NAMES[club];
    const puzzleLabel  = isBackup ? "Bonus puzzle" : `Puzzle #${num}`;
    const note         = isBackup
      ? `Bonus puzzle: today's regular puzzle wasn't ready, so here's an archive favourite instead. ${data.note || ""}`
      : (data.note || "");

    const newTitle       = esc(STABLE_TITLES[club] || `${clubShort} ${puzzleLabel}: ${capQuestion} | Club Ten`);
    const newDescription = esc(
      STABLE_DESCRIPTIONS[club]
        ? STABLE_DESCRIPTIONS[club](puzzleLabel)
        : `Play Club Ten ${puzzleLabel} for ${clubShort} fans: ${question}. ` +
          `A new football top-10 quiz every day, free, no sign-up needed.`
    );

    // <title> and the three meta *-title tags share one old string; same
    // for description/og:description/twitter:description — replaceAll
    // catches every occurrence in one pass rather than four separate edits.
    const oldTitleMatch = template.match(/<title>([^<]*)<\/title>/);
    const oldDescMatch  = template.match(/<meta name="description" content="([^"]*)">/);

    html = template;
    if (oldTitleMatch) html = html.replaceAll(oldTitleMatch[1], newTitle);
    if (oldDescMatch)  html = html.replaceAll(oldDescMatch[1], newDescription);

    html = html
      .replace(
        `<div id="puzzleLabel"></div>`,
        `<div id="puzzleLabel">${esc(puzzleLabel)}</div>`
      )
      .replace(
        `<span class="club" id="clubName"></span>`,
        `<span class="club" id="clubName">${esc(data.clubLabel)}</span>`
      )
      .replace(
        `<span id="questionText"></span>`,
        `<span id="questionText">${esc(question)}</span>`
      )
      .replace(
        `<span class="note" id="questionNote"></span>`,
        `<span class="note" id="questionNote">${esc(note)}</span>`
      );

    // Noindex both archive replays and the backup fallback — a backup day
    // temporarily mirrors content that already lives at its own archive
    // URL, so the live URL shouldn't compete with it in search results.
    if (isArchive || isBackup) {
      html = html.replace(`<link rel="canonical"`, `<meta name="robots" content="noindex,follow">\n  <link rel="canonical"`);
    }
  }

  // Featured podcast episode (data/podcasts.json), live page only.
  if (!isArchive) {
    const block = await podcastBlock(club, londonToday());
    if (block) html = html.replace(`<section class="seo-section club-switch">`, block + `\n  <section class="seo-section club-switch">`);
  }

  // Same rationale as api/puzzle.js: today's page changes at London
  // midnight on the same URL, so it must never be cached; an archive
  // replay at a fixed past date never changes and can cache hard.
  res.setHeader("Cache-Control", isArchive ? "public, max-age=86400, immutable" : "no-store");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
}
