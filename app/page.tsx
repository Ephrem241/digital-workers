import { PopularCategories } from "@/components/categories/popular-categories";
import { Hero } from "@/components/hero/hero";
import { AppPromo } from "@/components/home/app-promo";
import { HowItWorks } from "@/components/home/how-it-works";
import { Testimonials } from "@/components/home/testimonials";
import { WhyChoose } from "@/components/home/why-choose";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { FeaturedWorkers } from "@/components/workers/featured-workers";
import { getPopularCategories } from "@/lib/services/categories";
import { getTestimonials } from "@/lib/services/testimonials";
import { getFeaturedWorkers, getVerifiedWorkerCount } from "@/lib/services/workers";

export default async function HomePage() {
  const [categories, featuredWorkers, testimonials, verifiedCount] = await Promise.all([
    getPopularCategories(),
    getFeaturedWorkers(),
    getTestimonials(),
    getVerifiedWorkerCount(),
  ]);

  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <Hero verifiedCount={verifiedCount} />
        <PopularCategories categories={categories} />
        <FeaturedWorkers workers={featuredWorkers} />
        <WhyChoose />
        <HowItWorks />
        <AppPromo categories={categories} />
        <Testimonials items={testimonials} />
      </main>
      <SiteFooter />
    </>
  );
}
