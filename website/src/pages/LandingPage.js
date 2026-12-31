import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { HeroEditorial } from '../components/site/heroes';
import { SiteLayout, BrandWall, StepList, FeatureGrid, ContentSplit, IntegrationGrid, CTABand } from '../components/site';
import { usePageContent } from '../content/siteContent';
import defaults from '../content/pages/home.json';

// Home page, built to sell: every section shows the real product (screens
// captured from the app) and states only what Kommently does today.
// Order: hero, our brands, how it works, the task board, projects and workspaces,
// everything else in a grid, integrations, closing CTA band.
// Text, images and links: content/pages/home.json, editable in the admin panel.
export default function LandingPage() {
  const [params] = useSearchParams(); // TEMPORARY: ?bg=dots|pins|grid previews hero backgrounds
  const c = usePageContent('home', defaults);
  return (
    <SiteLayout>
      <HeroEditorial {...c.hero} bg={params.get('bg') || undefined} />
      <BrandWall id="brands" {...c.brands} />
      <StepList id="how" {...c.steps} />
      <ContentSplit tone="light" c={c.board} />
      <ContentSplit tone="muted" reverse c={c.projects} />
      <FeatureGrid id="features" cols={4} {...c.features} />
      <IntegrationGrid id="integrations" tone="muted" {...c.integrations} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}
