import { BottomNav } from "@/components/landing/BottomNav";
import { Brands } from "@/components/landing/Brands";
import { FeaturedOffers } from "@/components/landing/FeaturedOffers";
import { Footer } from "@/components/landing/Footer";
import { Header } from "@/components/landing/Header";
import { NewsCarousel } from "@/components/landing/NewsCarousel";
import { HomeHero } from "@/components/landing/HomeHero";
import { TrustStrip } from "@/components/landing/TrustStrip";
import { WeeklyDealsBanner } from "@/components/landing/WeeklyDealsBanner";
import { Products } from "@/components/landing/Products";
import { PromoCarousel } from "@/components/landing/PromoCarousel";
import { StoreLocation } from "@/components/landing/StoreLocation";
import { StoreExperience } from "@/components/landing/StoreExperience";
import { WhatsAppFab } from "@/components/landing/WhatsAppFab";
import { WhatsAppHelp } from "@/components/landing/WhatsAppHelp";

export function StorefrontPage() {
  return (
    <div
      id="top"
      className="min-h-screen bg-page pb-[calc(84px+env(safe-area-inset-bottom))] text-foreground font-sans lg:pb-0"
    >
      <Header />
      <HomeHero />
      <div className="bg-ink px-3 pb-3 pt-2 md:hidden"><NewsCarousel /></div>
      <main>
        <PromoCarousel />
        <WeeklyDealsBanner />
        <FeaturedOffers />
        <Products />
        <Brands />
        <WhatsAppHelp />
        <TrustStrip />
        <StoreLocation />
      <div className="hidden sm:block"><StoreExperience /></div>
      </main>
      <div className="hidden sm:block"><Footer /></div>
      <BottomNav active="Inicio" />
      <WhatsAppFab />
    </div>
  );
}
