---
description: Review Digital Workers for production release and give a prioritized checklist. No changes.
---

Review this project for production release. Don't change anything yet.

Read AGENTS.md, then check:
- **Next.js and Vercel:** production build, environment variables per
  environment, domains, `proxy.ts` route protection, caching tags, error
  pages, and anything still using demo data or development settings.
- **Supabase:** RLS on every table (run the security and performance
  advisors), migrations applied in order, backups, auth settings (redirect
  URLs, email templates, a real SMTP sender, rate limits), Edge Function
  secrets, and that the service-role key is used nowhere in the app.
- **Cloudflare R2:** custom domain (not `r2.dev`), CORS for uploads, the
  private bucket really private, API token scope.
- **Phone numbers and payments:** no phone numbers in public responses,
  demo data or caches; live payment keys; webhook signature checks;
  idempotency; rate limits on unlocks and contact reads.
- **AI decisions** (if any): key location, fallback, cost limits.
- **Mobile (Expo and EAS):** production profile, app config, version and
  build numbers, EAS secrets, no `EXPO_PUBLIC_` secrets, account deletion
  in the app, privacy labels and data safety forms, store payment rules.
- **Content and legal:** testimonials hidden unless real, store badges as
  "Coming soon" until the URLs exist, worker consent records, a privacy
  policy and terms.
- **Secrets:** `.env` not committed, `.env.example` complete, keys
  rotated if they were ever shared.

Give me a prioritized checklist first: blockers, should fix before launch,
and can wait. For each item: what's wrong, where (file or dashboard), and the
fix. Then stop.
