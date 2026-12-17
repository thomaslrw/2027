# 2027

Thomas's all-in dashboard: content, opportunities, inspiration, AI news and analytics, with the foundations (ICP, brand, pillars, checklist) in a dropdown.

Live at https://thomaslrw.github.io/2027/

## How it updates
- **AI News** (`data/news.json`) and **Analytics** (`data/analytics.json`, from Buffer) are refreshed by a daily Claude scheduled task that pushes to main.
- **Top posts** (`data/top-posts.json`) refresh weekly through the GitHub Action `Refresh top posts`, which needs the repo secret `SCRAPE_CREATORS_API_KEY`.
- Your own ideas, opportunities and saved reels save in the browser, and in Supabase (`brand_items`, see `supabase/brand.sql`) once signed in. Supabase redirect URL: https://thomaslrw.github.io/2027/

## Files
`index.html`, `styles.css`, `app.js`, `orb.js` (the WebGL glass orb), `data/*.json`, `tools/top-posts.mjs`.
