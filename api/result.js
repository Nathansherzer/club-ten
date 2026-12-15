/* ==========================================================
   api/result.js — "how did you do compared with other players"

   POST /api/result
     body: { club, date, score, id }
       club   a valid club slug
       date   the puzzle date being finished (London date; today or yesterday)
       score  integer 0..10, answers found
       id     random per-play id made in the browser. It makes the call
              idempotent: sending the same play twice counts it once.

   Returns { available: true, n, below, equal, perfect, score } where
     n       finished plays recorded for this club + date (including this one)
     below   plays with a LOWER score than this one
     equal   OTHER plays with the same score
     perfect plays that found all ten (including this one if score is 10)

   Storage: one Redis hash per club + date ("ct:res:<club>:<date>") holding
   a counter per score. No user data, IP address or cookie is stored, only
   anonymous counts. Keys expire after 60 days.

   Redis is reached over the Upstash REST API (no extra npm package). If the
   environment variables are missing the endpoint answers
   { available: false } and the game simply shows nothing.
   ========================================================== */

import { VALID_CLUBS, londonToday } from "../lib/puzzle-meta.js";

// Use a matched URL + token pair. The STORAGE_-prefixed pair (the Vercel
// integration's connection name) wins, so a stale unprefixed variable from an
// older database can never be mixed in.
const PAIRS = [
  [process.env.STORAGE_KV_REST_API_URL, process.env.STORAGE_KV_REST_API_TOKEN],
  [process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN],
  [process.env.KV_REST_API_URL, process.env.KV_REST_API_TOKEN]
];
const [URL_, TOKEN] = PAIRS.find(([u, t]) => u && t) || [];

const DAY = 86400;

async function redis(commands) {
  const r = await fetch(URL_.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands)
  });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

function londonYesterday() {
  const d = new Date(londonToday() + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function summarise(flat, score) {
  const counts = Array(11).fill(0);
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const s = Number(flat[i]);
    if (s >= 0 && s <= 10) counts[s] = Number(flat[i + 1]) || 0;
  }
  const n = counts.reduce((a, b) => a + b, 0);
  let below = 0;
  for (let s = 0; s < score; s++) below += counts[s];
  return { n, below, equal: Math.max(0, counts[score] - 1), perfect: counts[10], score };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!URL_ || !TOKEN) return res.status(200).json({ available: false });

  const b = req.body || {};
  const club = String(b.club || "");
  const date = String(b.date || "");
  const score = Number(b.score);
  const id = String(b.id || "");

  if (!VALID_CLUBS.has(club))                               return res.status(400).json({ error: "Unknown club." });
  if (!Number.isInteger(score) || score < 0 || score > 10)  return res.status(400).json({ error: "Bad score." });
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id))                    return res.status(400).json({ error: "Bad id." });
  if (date !== londonToday() && date !== londonYesterday()) return res.status(403).json({ error: "Only recent puzzles are compared." });

  const hash = `ct:res:${club}:${date}`;
  const seen = `ct:seen:${club}:${date}:${id}`;
  try {
    const [first] = await redis([["SET", seen, "1", "NX", "EX", String(2 * DAY)]]);
    const cmds = [];
    if (first === "OK") {
      cmds.push(["HINCRBY", hash, String(score), "1"], ["EXPIRE", hash, String(60 * DAY)]);
    }
    cmds.push(["HGETALL", hash]);
    const out = await redis(cmds);
    const flat = out[out.length - 1] || [];
    return res.status(200).json({ available: true, ...summarise(flat, score) });
  } catch (e) {
    console.error("[club-ten] result api:", e.message, e.cause && (e.cause.code || e.cause.message), "url:", String(URL_).replace(/\/\/[^@/]*@/, "//***@").slice(0, 40));
    return res.status(200).json({ available: false });
  }
}
