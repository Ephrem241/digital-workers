# Development seed

`supabase/seed.sql` adds 8 **demo** worker profiles so the landing page,
`/browse` and the profile pages can be checked against the design with real
database data. Use it on a development project only, **never in production**:
the people, experience and verification are invented.

The seed adds no phone numbers. Demo contacts cannot be unlocked.

## Load it

1. **Run the SQL.** Paste `supabase/seed.sql` into the SQL editor and run it.
   With a local stack, `supabase db reset` applies it automatically. The
   workers start without photos.
2. **Add the photos (optional).** Photos live in Cloudflare R2 under keys the
   upload flow makes (spec 0004), so they can't be seeded by SQL. Sign in as
   an admin, choose Edit on each demo worker in `/admin/workers` and upload the
   matching file from `supabase/seed/worker-photos/seed/`.

The landing page caches public worker data for up to 60 seconds, so new rows
can take a minute to appear. Admin edits clear the cache immediately.

## Remove it

Run the `delete` statement at the bottom of `seed.sql`. A database trigger
queues the delete of each worker's R2 photo (spec 0004).

## Photo credits

All photos are from [Unsplash](https://unsplash.com) under the
[Unsplash License](https://unsplash.com/license): free for commercial use, no
attribution required (credited here anyway). They show stock models, not
workers listed on Digital Workers. Downloaded on 2026-12-05.

### Demo workers (`supabase/seed/worker-photos/seed/`)

| File | Demo profile | Photographer | Source |
|---|---|---|---|
| `mekdes-t.jpg` | Mekdes T., Nanny | Troy Wade | https://unsplash.com/photos/dYgyzxlHJ58 |
| `abebe-k.jpg` | Abebe K., Delivery Worker | nana o. | https://unsplash.com/photos/10fvuGtnoEM |
| `selam-a.jpg` | Selam A., Houseworker | Seyiram Kweku | https://unsplash.com/photos/p5J6RgLDQsY |
| `daniel-m.jpg` | Daniel M., Driver | Qim Manifester | https://unsplash.com/photos/r3ASCx8xuso |
| `tigist-b.jpg` | Tigist B., Chef | Paulo Cristovam | https://unsplash.com/photos/js_UIL6ul3A |
| `yonas-h.jpg` | Yonas H., Gardener | Nasiru Othman | https://unsplash.com/photos/PH4nEWmoYtA |
| `almaz-w.jpg` | Almaz W., Caregiver | Richard Nyoni | https://unsplash.com/photos/pl5Av4ZlKAw |
| `hanna-g.jpg` | Hanna G., Tutor | Gift Habeshaw | https://unsplash.com/photos/h_T9h4IrifE |

### Website images (`public/images/`)

| File | Used for | Photographer | Source |
|---|---|---|---|
| `hero-caregiver-with-child.jpg` | Landing page hero (`HERO_PHOTO` in `lib/constants.ts`) | Andrae Ricketts | https://unsplash.com/photos/3Qi0PkM_Wes |
| `demo/worker-selam-a.jpg` | Design system board worker card (development only, copy of `seed/selam-a.jpg`) | Seyiram Kweku | https://unsplash.com/photos/p5J6RgLDQsY |
| `demo/testimonial-fitsum-a.jpg` | Demo testimonial (development only) | Jabber Visuals | https://unsplash.com/photos/sf3T0WwxPQ8 |
| `demo/testimonial-daniel-k.jpg` | Demo testimonial (development only) | Qim Manifester | https://unsplash.com/photos/kudf11ay4js |
| `demo/testimonial-selam-d.jpg` | Demo testimonial (development only) | Tiry Nelson Gono | https://unsplash.com/photos/1iiq1scZLfU |

Only the hero photo appears in production. Demo testimonials are hidden there
(`lib/services/testimonials.ts`).
