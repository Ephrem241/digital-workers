-- ===========================================================================
-- DEVELOPMENT SEED: demo worker profiles with free stock photos.
--
-- NEVER run this on the production database. These people are not real
-- workers: names, professions, experience and verification are invented, and
-- the photos are Unsplash stock models (Unsplash License; credits in
-- supabase/seed/README.md). Every bio starts with "Demo profile".
--
-- What it does
--   * Adds 8 listed workers, one per initial category. The first four match
--     the Featured Professionals in the landing page design.
--   * Adds NO phone numbers (no worker_contacts rows): demo contacts can never
--     be unlocked, and no phone number exists in seed data.
--   * Points photo_path at seed/<name>.jpg in the public `worker-photos`
--     bucket. Upload supabase/seed/worker-photos/seed/*.jpg there first (see
--     supabase/seed/README.md), or the cards show broken images.
--
-- Safe to run twice: fixed ids, existing rows are left as they are.
-- Run it in the Supabase SQL editor (or `supabase db reset` locally, which
-- applies supabase/seed.sql automatically). To remove it, run the delete at
-- the bottom of this file.
-- ===========================================================================

insert into public.workers (
  id, display_name, profession, category_id, location, location_slug,
  years_experience, bio, skills, languages, availability,
  verification_status, unlock_price_santim, photo_path,
  is_listed, consent_recorded_at
)
select
  v.id::uuid, v.display_name, v.profession, c.id, v.location, v.location_slug,
  v.years_experience, v.bio, v.skills, v.languages, v.availability,
  v.verification_status, v.unlock_price_santim, v.photo_path,
  true, now()
from (
  values
    -- Featured on the landing page (verified, most experience first).
    ('d3a0c1e2-0000-4000-8000-000000000001', 'Mekdes T.', 'Nanny', 'nannies',
     'Addis Ababa', 'addis-ababa', 4,
     'Demo profile (sample data for development, not a real worker). Caring nanny with four years of experience looking after infants and toddlers, including meal preparation and nap routines.',
     array['Infant care', 'Toddler activities', 'Meal preparation', 'First aid'],
     array['Amharic', 'English'], 'full-time', 'verified', 5000, 'seed/mekdes-t.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000002', 'Abebe K.', 'Delivery Worker', 'delivery-workers',
     'Addis Ababa', 'addis-ababa', 5,
     'Demo profile (sample data for development, not a real worker). Reliable delivery worker who knows the city well and delivers parcels and groceries on time.',
     array['Parcel delivery', 'Grocery runs', 'Route planning'],
     array['Amharic', 'Afaan Oromoo'], 'flexible', 'verified', 5000, 'seed/abebe-k.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000003', 'Selam A.', 'Houseworker', 'houseworkers',
     'Addis Ababa', 'addis-ababa', 6,
     'Demo profile (sample data for development, not a real worker). Experienced houseworker for cleaning, laundry and ironing, and help with everyday cooking.',
     array['Cleaning', 'Laundry and ironing', 'Cooking', 'Organising'],
     array['Amharic'], 'live-in', 'verified', 5000, 'seed/selam-a.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000004', 'Daniel M.', 'Driver', 'drivers',
     'Addis Ababa', 'addis-ababa', 7,
     'Demo profile (sample data for development, not a real worker). Careful family and business driver with a clean record, available for school runs and airport trips.',
     array['Family driving', 'School runs', 'Airport transfers', 'Vehicle care'],
     array['Amharic', 'English'], 'full-time', 'verified', 5000, 'seed/daniel-m.jpg'),

    -- More profiles for /browse (rank after the four above).
    ('d3a0c1e2-0000-4000-8000-000000000005', 'Tigist B.', 'Chef', 'chefs',
     'Addis Ababa', 'addis-ababa', 3,
     'Demo profile (sample data for development, not a real worker). Home chef cooking Ethiopian and international dishes for families and small events.',
     array['Ethiopian cuisine', 'Baking', 'Meal planning'],
     array['Amharic', 'English'], 'part-time', 'verified', 7500, 'seed/tigist-b.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000006', 'Yonas H.', 'Gardener', 'other-professionals',
     'Adama', 'adama', 2,
     'Demo profile (sample data for development, not a real worker). Gardener for lawns, hedges and vegetable gardens, with weekly or one-off visits.',
     array['Lawn care', 'Planting', 'Pruning'],
     array['Amharic', 'Afaan Oromoo'], 'part-time', 'verified', 4000, 'seed/yonas-h.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000007', 'Almaz W.', 'Caregiver', 'caregivers',
     'Bahir Dar', 'bahir-dar', 10,
     'Demo profile (sample data for development, not a real worker). Patient caregiver for older adults, helping with daily routines, medication reminders and company.',
     array['Elderly care', 'Medication reminders', 'Mobility support'],
     array['Amharic'], 'live-in', 'pending', 10000, 'seed/almaz-w.jpg'),

    ('d3a0c1e2-0000-4000-8000-000000000008', 'Hanna G.', 'Tutor', 'tutors',
     'Hawassa', 'hawassa', 8,
     'Demo profile (sample data for development, not a real worker). Tutor for primary and secondary students in mathematics and English, at home or online.',
     array['Mathematics', 'English', 'Exam preparation'],
     array['Amharic', 'English'], 'flexible', 'pending', 7500, 'seed/hanna-g.jpg')
) as v (
  id, display_name, profession, category_slug, location, location_slug,
  years_experience, bio, skills, languages, availability,
  verification_status, unlock_price_santim, photo_path
)
join public.categories c on c.slug = v.category_slug
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Remove the demo workers (and then delete the seed/ folder in the
-- worker-photos bucket from the Supabase dashboard):
--
--   delete from public.workers
--   where id between 'd3a0c1e2-0000-4000-8000-000000000001'
--                and 'd3a0c1e2-0000-4000-8000-000000000008';
-- ---------------------------------------------------------------------------
