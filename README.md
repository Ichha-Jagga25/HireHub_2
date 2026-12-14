# HireHub — Skills-First Early-Career Job & Preparation Platform

HireHub is a responsive React web application connecting college students and early-career job seekers with recruiters through skill-based discovery, eligibility checks, application tracking, and structured interview preparation.

## Core Features

### Public Discovery
- **Landing & Job Board (`/`, `/jobs`, `/jobs/:jobId`)**: Searchable job listings across technical and non-technical roles with 8 filter dimensions, active removable filter chips, sorting (*Newest first*, *Best skill match*, *Deadline soonest*), and full role detail pages.
- **Up Skill Overview (`/up-skill`)**: Guided learning philosophy connecting job skill requirements with practical milestones.

### Job Seeker Workspace (`/job-seeker/*`)
- **Career Overview Dashboard**: Personalized skill-match recommendations, application summary cards, recently posted roles, skill gap suggestions, and upcoming interviews.
- **Profile & Printable Resume Preview**: Full academic and project profile editor with completeness indicator and a formatted **Print / Save PDF** resume preview modal.
- **Apply & Application Tracking**: Apply confirmation modal showing matched vs. missing skills and an optional cover note, visual status timeline, scheduled interview badges, and one-click application withdrawal.
- **Up Skill & Interview Prep Hub**: Interactive per-job preparation workspace with skill gap analysis, practice flashcards with saved answers, progress checklists, and skill learning-path modals.

### Recruiter Workspace (`/recruiter/*`)
- **Hiring Desk & Job Management**: Create, edit, pause, or publish roles with custom company branding and logo uploads.
- **Candidate Pipeline**: Filter applications across all roles by stage (`Applied`, `Reviewing`, `Interview`, `Offer`, `Rejected`) or job title, inspect full applicant profiles & skill match scores in a modal, update stages, schedule interview date/times, and save private hiring notes.

### Experience & Polish
- Dark and light themes (`ThemeContext`)
- Role-based route guards (`403 · Access Unauthorized` and `404` views)
- Global dashboard topbar search with `/` keyboard shortcut

---

## Tech Stack
- **Frontend:** React 18, Vite 6, React Router v7, Lucide React
- **Authentication & persistence:** Supabase Auth and PostgreSQL with Row Level Security for profiles, jobs, applications, saved jobs, notifications, and Up Skill progress
- **Local demo fallback:** Browser storage and Web Crypto (`PBKDF2` + `SHA-256`) when Supabase is not configured

---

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

---

## Getting Started Locally

```bash
npm install
npm run dev
```

To use the live Supabase workspace locally, first run `supabase/schema.sql` in
the Supabase SQL Editor (and optionally `supabase/seed.sql` for sample jobs).
Then copy `.env.example` to `.env`, set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your project values, and
restart Vite. Vite loads these variables from the project root; without both
values, `isSupabaseConfigured` is false and the app uses its browser-backed demo
fallback for authentication and workspace data.

### Build & Preview Production Bundle
```bash
npm run build
npm run preview
```

---

## Deployment
HireHub uses client-side routing (`BrowserRouter`). SPA fallback rewrites are included for both major static hosts:
- **Vercel:** [vercel.json](./vercel.json)
- **Netlify:** [public/_redirects](./public/_redirects)

Build command: `npm run build` · Output directory: `dist`
