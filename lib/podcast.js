/* ==========================================================
   lib/podcast.js: featured podcast episode block for club pages.

   Data lives in data/podcasts.json:
     { "<club>": { show, channelUrl, episodes: [{ start, videoId, title }] } }
   The newest episode whose `start` date (London) has passed is shown.
   A club with no entry gets no block. To rotate the video, add an
   episode line and push; no code change.

   The block is a click-to-play thumbnail. The YouTube player (served
   from youtube-nocookie.com) is only created when a visitor presses
   play, so nothing from YouTube loads or sets cookies before that.
   ========================================================== */

import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { esc } from "./puzzle-meta.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export async function podcastBlock(club, today) {
  let all;
  try {
    all = JSON.parse(await readFile(join(ROOT, "data", "podcasts.json"), "utf-8"));
  } catch { return ""; }
  const p = all[club];
  if (!p || !Array.isArray(p.episodes)) return "";

  const ep = p.episodes
    .filter(e => e && /^[\w-]{11}$/.test(e.videoId || "") && e.start <= today)
    .sort((a, b) => (a.start < b.start ? 1 : -1))[0];
  if (!ep) return "";

  const id = ep.videoId;
  return `
  <section class="seo-section podcast-block" id="podcastBlock" data-video="${esc(id)}">
    <h2>Featured podcast: ${esc(p.show)}</h2>
    <p class="podcast-sub">Latest episode from <a href="${esc(p.channelUrl)}" target="_blank" rel="noopener">${esc(p.show)}</a>:</p>
    <button type="button" class="podcast-play" id="podcastPlay" aria-label="Play video: ${esc(ep.title)}">
      <img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">
      <span class="podcast-icon" aria-hidden="true"></span>
    </button>
    <p class="podcast-title">${esc(ep.title)}</p>
    <p class="podcast-sub"><a href="${esc(p.channelUrl)}" target="_blank" rel="noopener">More from ${esc(p.show)} on YouTube</a></p>
  </section>
  <script>
  (function () {
    var b = document.getElementById("podcastPlay");
    if (!b) return;
    b.addEventListener("click", function () {
      var id = document.getElementById("podcastBlock").getAttribute("data-video");
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
      f.title = "Podcast video";
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.className = "podcast-frame";
      b.parentNode.replaceChild(f, b);
      try { if (typeof gtag === "function") gtag("event", "podcast_play", { video_id: id, club: ${JSON.stringify(club)} }); } catch (e) {}
    });
  })();
  </script>
`;
}
