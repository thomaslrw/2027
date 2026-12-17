// Pulls recent posts for each Instagram creator in data/inspiration.json from
// Scrape Creators, ranks them by views and writes data/top-posts.json.
// Runs weekly in GitHub Actions with the SCRAPE_CREATORS_API_KEY secret.
import { readFileSync, writeFileSync } from "node:fs";

const KEY = process.env.SCRAPE_CREATORS_API_KEY;
if (!KEY) { console.log("No SCRAPE_CREATORS_API_KEY secret set, skipping."); process.exit(0); }

const insp = JSON.parse(readFileSync("data/inspiration.json", "utf8"));
const handles = insp.groups.flatMap((g) => g.creators)
  .map((c) => (c.url || "").match(/instagram\.com\/([\w.]+)/i)?.[1])
  .filter(Boolean);

const num = (...v) => { for (const x of v) if (typeof x === "number") return x; return 0; };
const since = Date.now() - 45 * 864e5;
const out = [];

for (const handle of handles) {
  try {
    const r = await fetch(`https://api.scrapecreators.com/v2/instagram/user/posts?handle=${encodeURIComponent(handle)}`, { headers: { "x-api-key": KEY } });
    if (!r.ok) { console.log(`${handle}: HTTP ${r.status}`); continue; }
    const j = await r.json();
    const list = j.items || j.posts || j.data?.items || [];
    for (const p of list) {
      const code = p.code || p.shortcode;
      if (!code) continue;
      const ts = p.created_at ? Date.parse(p.created_at) : num(p.taken_at, p.taken_at_timestamp) * 1000;
      if (ts && ts < since) continue;
      out.push({
        handle, code,
        date: ts ? new Date(ts).toISOString() : null,
        views: num(p.play_count, p.ig_play_count, p.video_play_count, p.view_count, p.video_view_count),
        likes: num(p.like_count, p.edge_liked_by?.count, p.likes),
        comments: num(p.comment_count, p.edge_media_to_comment?.count, p.comments),
        caption: String(p.caption?.text ?? p.caption ?? "").slice(0, 400),
      });
    }
    console.log(`${handle}: ${list.length} posts`);
  } catch (e) { console.log(`${handle}: ${e.message}`); }
}

out.sort((a, b) => b.views - a.views || b.likes - a.likes);
if (!out.length) { console.log("Nothing fetched, keeping the old file."); process.exit(0); }
writeFileSync("data/top-posts.json", JSON.stringify({ updated: new Date().toISOString(), posts: out.slice(0, 60) }, null, 2) + "\n");
console.log(`Saved ${Math.min(out.length, 60)} posts.`);
