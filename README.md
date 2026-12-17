# 2027

Thomas Whitehead's brand dashboard: the positioning and contrarian view, the ICP, the content system, a pre-publish checklist, inspiration, opportunities and (soon) post ideas.

It's a static site hosted free on GitHub Pages, styled to feel warm and calm: dark espresso, lamp-light glow and film grain.

## Sections

- **Brand:** the contrarian view, beliefs, what I'm against and for, tone of voice, colours, type and the look of the videos.
- **ICP:** Sam, the person every video is for: the four types, pains, desires, objections, where they are and the Sam test.
- **Content:** pillars and how often each appears, formats, the anatomy of a breakdown video, and where the content is going.
- **Checklist:** tick every box before a piece goes out. Ticks save in this browser.
- **Inspiration:** reels from the creators you study, embedded so you can watch here instead of the feed, plus what to take and what to leave from each creator.
- **Opportunities:** brand-deal rules, brands that fit, the media kit and the opportunity map.
- **Ideas:** your own ideas (type them in) plus ready-to-make post ideas with a To make, Filmed, Posted status.

## Editing

Everything the dashboard shows lives in `data/`, one JSON file per section. Change the text there and the site updates on the next deploy. No code changes needed.

## Deploying

`.github/workflows/deploy.yml` publishes the site on every push to `main`, after checking every data file is valid JSON. In the repo's **Settings > Pages**, set the source to **GitHub Actions**.

To run it locally: `python3 -m http.server`, then open `http://localhost:8000`.

## Syncing your ideas and reels (Supabase, free)

Your own ideas, saved reels and post progress save in the browser. To sync them between phone and laptop:

1. In Supabase, open **SQL Editor**, paste in all of `supabase/brand.sql` and press **Run**.
2. In **Authentication > URL Configuration**, add this site's address (e.g. `https://thomaslrw.github.io/2027/`) under **Redirect URLs**.
3. On the dashboard, press **Sign in to sync** and use the magic link.

## Jobs

The job search lives at `jobs/`, behind the **Jobs** button in the top bar, so the main dashboard stays about content and income. It has the application pipeline, job leads (`data/job-leads.json`, refreshed by a scheduled task following `JOBS.md` and `tools/scan_boards.py`), the interview trainer, and the job emails inbox. It uses the same Supabase project and sign-in as the main dashboard. Its tables are set up by `supabase/applications.sql`, `supabase/inbox.sql` and `supabase/tracker_auto.sql`.
