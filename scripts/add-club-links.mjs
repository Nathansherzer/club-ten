/**
 * add-club-links.mjs: expose a new club in the static pages on launch day.
 *
 * The pages for a club (template, puzzles, APIs) are built ahead of time and
 * stay invisible until the club's CLUB_START date (lib/puzzle-meta.js). This
 * script adds the club to the places that are plain HTML: the club picker and
 * "choose another club" links in every template, and the archive filter.
 *
 * Usage:  node scripts/add-club-links.mjs <slug> "<Label>" <Letter> <#colour> <#lightcolour>
 * e.g.    node scripts/add-club-links.mjs everton "Everton" E "#2f5fd6" "#8fb0f5"
 *
 * Idempotent: does nothing for a template that already links the club.
 * It inserts after the last club already listed (the Spurs entry, or the
 * previous new club), so run it once per club in launch order.
 */
import { readFileSync, writeFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const [slug, label, letter, colour, light] = process.argv.slice(2);
if (!slug || !label || !letter || !colour || !light) { console.error("usage: add-club-links.mjs <slug> <Label> <Letter> <#colour> <#light>"); process.exit(1); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(ROOT, "templates");
const btn = ind => `${ind}<a class="clubbtn" data-club="${slug}" href="/${slug}"><span class="badge" aria-hidden="true"><svg viewBox="0 0 40 44"><path d="M20 2 L36 8 V20 C36 31 29 39 20 42 C11 39 4 31 4 20 V8 Z" fill="${colour}" fill-opacity="0.22" stroke="${colour}" stroke-width="2"/><text x="20" y="27" text-anchor="middle" font-size="16" font-weight="700" fill="${light}" font-family="-apple-system,sans-serif">${letter}</text></svg></span><span class="name">${label}</span></a>\n`;
let changed = 0;
for (const f of readdirSync(dir).filter(n => n.endsWith(".html"))) {
  let s = readFileSync(join(dir, f), "utf8"); const o = s;
  if (!s.includes(`data-club="${slug}" href="/${slug}"`)) {
    // picker button: after the LAST clubbtn anchor in the picker grid
    s = s.replace(/((?:^[ \t]*<a class="clubbtn" data-club="[^"]+" href="\/[^"]+">.*<\/a>\n)+)/m, (m) => m + btn((m.match(/^([ \t]*)/) || ["", "      "])[1]));
  }
  // "Choose another club" links: only inside the club-switch-links block, never the footer nav.
  if (!s.includes(`<a href="/${slug}">`)) {
    s = s.replace(/(<div class="club-switch-links">\n)((?:[ \t]*<a href="\/[a-z-]+">[^<]+<\/a>\n)+)/, (m, open, links) => open + links + `${(links.match(/^([ \t]*)/) || ["", "        "])[1]}<a href="/${slug}">${label}</a>\n`);
  }
  if (f === "archive.html" && !s.includes(`<option value="${slug}">`)) {
    s = s.replace(/((?:^[ \t]*<option value="[a-z-]+">[^<]+<\/option>\n)+)/m, (m) => m + `${(m.match(/^([ \t]*)/) || ["", "      "])[1]}<option value="${slug}">${label}</option>\n`);
  }
  if (s !== o) { writeFileSync(join(dir, f), s); changed++; }
}
console.log(`${slug}: updated ${changed} template(s)`);
