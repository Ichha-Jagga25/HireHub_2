# HireHub — Skills-First Early-Career Job & Preparation Platform

HireHub connects college students and early-career job seekers with recruiters through skill-based job discovery, eligibility checks, application tracking, and interview preparation.

**Live production app:** [https://hire-hub-2.vercel.app](https://hire-hub-2.vercel.app)

## Features

- **Public discovery:** searchable job listings, filters, skill matching, and detailed role pages.
- **Job seeker workspace:** profile editor, printable resume preview, private PDF resume upload, saved jobs, applications, and interview preparation.
- **Recruiter workspace:** job management, public company-logo uploads, candidate review, application stages, interview scheduling, and private hiring notes.
- **Google sign-in:** Supabase Auth OAuth flow with role onboarding and Google-verified account status.
- **Access control:** PostgreSQL Row Level Security scopes profile, job, application, and Storage access by account and role.
- **Demo mode:** browser-backed sample accounts and workspace data when Supabase environment variables are not configured.

## Architecture

- **Frontend:** React 18, Vite 6, React Router v7, and Lucide React.
- **Authentication:** Supabase Auth with email/password and Google OAuth.
- **Database:** Supabase PostgreSQL stores profiles, jobs, applications, saved jobs, notifications, and preparation progress. RLS policies enforce user/recruiter access.
- **Storage:** `company-logos` is a public-read bucket for validated PNG/JPG/WebP logos (up to 2 MB). `resumes` is private; PDF uploads are limited to 5 MB and readable by the owner and recruiters handling their applications. The app stores a private Storage reference in `profiles.resume_url` and creates short-lived signed links when a recruiter opens an applicant profile.
- **Deployment/routing:** Vercel serves the Vite build from `dist`; [`vercel.json`](./vercel.json) rewrites SPA routes to `index.html`.

## Demo Accounts

All seeded demo accounts use the password: **`HireHubDemo2026!`**

| Role | Name | Email | Focus / Company |
| :--- | :--- | :--- | :--- |
| Job Seeker | Riya Sharma | `riya.sharma@demo.hirehub.in` | CSE · Frontend (`React`, `JS`, `SQL`) |
| Job Seeker | Aman Verma | `aman.verma@demo.hirehub.in` | IT · Data/Backend (`Python`, `SQL`, `Excel`) |
| Job Seeker | Neha Kulkarni | `neha.kulkarni@demo.hirehub.in` | ECE · Product/UX (`Research`, `Figma`) |
| Recruiter | Ananya Rao | `ananya.rao@demo.hirehub.in` | Aarambh Careers |
| Recruiter | Vikram Mehta | `vikram.mehta@demo.hirehub.in` | Cloudcraft Systems |
| Recruiter | Sneha Kapoor | `sneha.kapoor@demo.hirehub.in` | Pixelwave Labs |

With Supabase configured, demo-account sign-in uses Supabase Auth. Without Supabase configuration, demo activity stays in browser storage.

## Run Locally

Prerequisites: Node.js 20+ and npm.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Set the following values in the root `.env` file to use the live Supabase project:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
```

Restart Vite after changing environment values. `.env` and `.env.local` are ignored by Git. Use only the Supabase publishable/anon key in the browser; never expose a service-role key.

To initialize a Supabase project, run [`supabase/schema.sql`](./supabase/schema.sql) in **Supabase Dashboard → SQL Editor**. It creates the application tables, RLS policies, Storage buckets, and Storage policies. Run [`supabase/seed.sql`](./supabase/seed.sql) optionally to add sample jobs.

### Google OAuth setup

1. Enable Google under **Supabase Dashboard → Authentication → Providers** and configure the Google OAuth client credentials.
2. In Google Cloud, add the Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) to the OAuth client's authorized redirect URIs.
3. In **Supabase Dashboard → Authentication → URL Configuration**, set the production Site URL to `https://hire-hub-2.vercel.app` and add these redirect URLs:
   - `https://hire-hub-2.vercel.app/onboarding`
   - `https://hire-hub-2.vercel.app/login`
   - `http://localhost:5173/onboarding`
   - `http://localhost:5173/login`

Google sign-in returns to `/onboarding`; password-reset emails return to `/login`.

Without both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, the app uses local demo mode. Google sign-in and Supabase Storage uploads require Supabase configuration.

## Build and Preview

```bash
npm run build
npm run preview
```

## Deploy to Vercel

1. Import the GitHub repository into Vercel and set the project Root Directory to the repository root.
2. Use **Build Command** `npm run build` and **Output Directory** `dist` (Vite).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Vercel **Environment Variables** for the environments you deploy (Production, Preview, and Development as needed).
4. Confirm the production URL and local URLs are allow-listed in Supabase Auth URL Configuration as described above.
5. Deploy. The root [`vercel.json`](./vercel.json) provides the SPA rewrite needed for direct navigation and refreshes on nested routes.
