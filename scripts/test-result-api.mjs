/* Local test for api/result.js and the end-card wording, using a tiny fake
 * Upstash REST server. Run: node scripts/test-result-api.mjs */
import http from "http";
import { readFileSync } from "fs";

const store = { hashes: {}, seen: new Set() };
const srv = http.createServer(async (q, r) => {
  let body = ""; for await (const c of q) body += c;
  const cmds = JSON.parse(body);
  const out = cmds.map(c => {
    const [op, key, a, b] = c;
    if (op === "SET") { if (store.seen.has(key)) return { result: null }; store.seen.add(key); return { result: "OK" }; }
    if (op === "HINCRBY") { const h = store.hashes[key] ||= {}; h[a] = (h[a] || 0) + Number(b); return { result: h[a] }; }
    if (op === "EXPIRE") return { result: 1 };
    if (op === "HGETALL") { const h = store.hashes[key] || {}; return { result: Object.entries(h).flatMap(([k, v]) => [k, String(v)]) }; }
    return { error: "unsupported " + op };
  });
  r.setHeader("content-type", "application/json"); r.end(JSON.stringify(out));
}).listen(0);
await new Promise(r => srv.on("listening", r));
process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${srv.address().port}`;
process.env.UPSTASH_REDIS_REST_TOKEN = "t";
const { default: handler } = await import("../api/result.js");
const { londonToday } = await import("../lib/puzzle-meta.js");

const call = async (body) => { let out; const res = { _s: 200, setHeader() {}, status(n) { this._s = n; return this; }, json(o) { out = { s: this._s, o }; return this; } }; await handler({ method: "POST", body }, res); return out; };
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL:", m); } else console.log("ok  :", m); };
const date = londonToday();
const send = (club, score, id) => call({ club, date, score, id });

let r = await send("tottenham", 7, "player0001");
ok(r.s === 200 && r.o.available && r.o.n === 1 && r.o.below === 0, "first player counted, n=1");
r = await send("tottenham", 7, "player0001");
ok(r.o.n === 1, "same id sent twice counts once");
for (let i = 2; i <= 12; i++) await send("tottenham", i % 11, "player" + String(i).padStart(4, "0"));
r = await send("tottenham", 9, "playerZZZZ");
ok(r.o.n === 13, "13 plays recorded");
ok(r.o.below === [7, 2, 3, 4, 5, 6, 8, 9, 10, 0, 1, 7].filter(s => s < 9).length, "below counts lower scores only");
r = await send("arsenal", 5, "playerARS1");
ok(r.o.n === 1, "clubs are counted separately");
r = await call({ club: "nope", date, score: 5, id: "playerBAD1" }); ok(r.s === 400, "unknown club rejected");
r = await call({ club: "arsenal", date, score: 11, id: "playerBAD2" }); ok(r.s === 400, "score 11 rejected");
r = await call({ club: "arsenal", date: "2020-01-01", score: 5, id: "playerBAD3" }); ok(r.s === 403, "old date rejected");
r = await call({ club: "arsenal", date, score: 5, id: "x" }); ok(r.s === 400, "bad id rejected");

// end-card wording, taken straight from js/game.js
const src = readFileSync(new URL("../js/game.js", import.meta.url), "utf8");
const m = src.match(/const PEER_MIN_COUNT[\s\S]*?function getPlayId/)[0].replace("function getPlayId", "");
const pm = src.match(/function peerMessage[\s\S]*?\n}\n/)[0];
const peerMessage = new Function(m + pm + "; return peerMessage;")();
const t = (d) => JSON.stringify(peerMessage({ equal: 0, perfect: 0, ...d }, "Spurs"));
ok(t({ n: 1, below: 0, score: 5 }).includes("one of the first"), "n=1 -> first");
ok(t({ n: 6, below: 4, score: 5 }).includes("more answers than 4 of the 5 other players"), "small count wording");
ok(t({ n: 6, below: 0, score: 1 }).includes("5 other players have finished"), "small, none below");
ok(t({ n: 101, below: 72, score: 6, equal: 10 }).includes("72% of today's Spurs players so far") && t({ n: 101, below: 72, score: 6, equal: 10 }).includes("10% found the same"), "percentage + tie note");
ok(t({ n: 101, below: 0, score: 0, equal: 20 }).includes("20% of today's Spurs players so far found the same"), "pct 0 with ties");
ok(t({ n: 101, below: 0, score: 0, equal: 0 }).includes("All 100 other players"), "everyone higher");
ok(t({ n: 50, below: 49, score: 10, perfect: 5 }).includes("Only 10%"), "perfect score wording");
srv.close();
console.log(fail ? `\n${fail} FAILED` : "\nall passed"); process.exit(fail ? 1 : 0);
