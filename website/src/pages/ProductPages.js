import React from 'react';
import { SiteLayout, FeatureGrid, ContentSplit, StepList, IntegrationGrid, CTABand } from '../components/site';
import { HeroFiles, HeroHub, HeroBento } from '../components/site/productHeroes';
import { HeroStory, StatusColumns, Deadlines } from '../components/site/approvals';
import { HeroAnatomy, Surfaces, Devices } from '../components/site/websiteReview';
import OurBrands from '../components/site/ourBrands';
import { usePageContent } from '../content/siteContent';
import websiteReview from '../content/pages/website-review.json';
import documentReview from '../content/pages/document-review.json';
import approvals from '../content/pages/approvals.json';
import integrations from '../content/pages/integrations.json';
import teams from '../content/pages/teams.json';

// The product pages (nav: Product): each opens with its own hero composition
// (components/site/productHeroes.js) and real screens from the app, then the
// feature in detail. Text, images and links: content/pages/*.json, editable in
// the admin panel. Copy states only what the product does today.

export function WebsiteReviewPage() {
  const c = usePageContent('website-review', websiteReview);
  return (
    <SiteLayout>
      <HeroAnatomy {...c.hero} />
      <Surfaces {...c.surfaces} />
      <Devices {...c.devices} />
      <ContentSplit tone="muted" c={c.tasks} />
      <StepList tone="light" {...c.steps} />
      <OurBrands tone="muted" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}

export function DocumentReviewPage() {
  const c = usePageContent('document-review', documentReview);
  return (
    <SiteLayout>
      <HeroFiles {...c.hero} />
      <FeatureGrid {...c.features} />
      <ContentSplit tone="muted" reverse c={c.workflow} />
      <OurBrands tone="light" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}

export function ApprovalsPage() {
  const c = usePageContent('approvals', approvals);
  return (
    <SiteLayout>
      <HeroStory {...c.hero} />
      <StatusColumns {...c.states} />
      <ContentSplit tone="light" c={c.board} />
      <Deadlines tone="muted" {...c.deadlines} />
      <FeatureGrid {...c.features} />
      <OurBrands tone="muted" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}

export function IntegrationsPage() {
  const c = usePageContent('integrations', integrations);
  return (
    <SiteLayout>
      <HeroHub {...c.hero} />
      <IntegrationGrid tone="light" {...c.providers} />
      <FeatureGrid tone="muted" cols={4} {...c.events} />
      <OurBrands tone="light" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}

export function TeamsPage() {
  const c = usePageContent('teams', teams);
  return (
    <SiteLayout>
      <HeroBento {...c.hero} />
      <FeatureGrid {...c.features} />
      <ContentSplit tone="muted" c={c.clients} />
      <OurBrands tone="light" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}
