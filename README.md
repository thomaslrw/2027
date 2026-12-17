# Jobs Dashboard

A personal dashboard for the job search: applications, job leads, an interview trainer and job emails.

It's a static site hosted free on GitHub Pages. Data syncs through Supabase's free tier, or saves in the browser until you sign in.

## Sections

- **Jobs:** tracks job and apprenticeship applications: status, deadlines, follow-ups and interviews, with a "Needs attention" list. Three tabs:
  - **Pipeline:** your applications.
  - **Job leads:** roles found by the twice-weekly scheduled task, from `data/job-leads.json`. The brief it follows is in `JOBS.md`.
  - **Interview trainer:** practice questions.
- **Inbox:** job emails added by a scheduled task that reads Gmail (read-only).

## Setting up sync (Supabase, free)

1. In the Supabase SQL Editor, run `supabase/applications.sql` (applications) and `supabase/inbox.sql` (inbox), then the private one-line `inbox_writer` setup.
2. In **Authentication > URL Configuration**, set **Site URL** to this site's GitHub Pages address (e.g. `https://thomaslrw.github.io/job-dashboard/`) and add it under **Redirect URLs** too. Update this whenever the repo is renamed, or sign-in links will point at the old address.
3. In **Project Settings > API**, copy the **Project URL** and the **anon / publishable key** into `config.js`.

Never put the `service_role` or secret key in this repo. The anon key is meant to be public, and the security rules in the SQL files make sure only you can read or change your data. The writer token for the inbox is never stored in this repo.

## Deploying

`.github/workflows/deploy.yml` publishes the site to GitHub Pages on every push to `main`. It checks that every data file is valid JSON first, so a broken file can't take the site down. In the repo's **Settings > Pages**, the source should be **GitHub Actions**.

To run it locally, serve the folder with any static server, e.g. `python3 -m http.server`, and open `http://localhost:8000`.
