import React, { useEffect, useState } from 'react';
import { PLANS as STATIC_PLANS } from '../data/pricing';
import { PricingCards, TRIAL } from './site';
import { fetchPlans } from '../utils/livePlans';

export { usePlansData, useTrialDays } from '../utils/livePlans';

// Live plans from /api/plans (incl. admin overrides), static fallback until then
function usePlans() {
  const [plans, setPlans] = useState(STATIC_PLANS);
  useEffect(() => {
    let alive = true;
    fetchPlans()
      .then((data) => {
        if (!alive || !data?.planList) return;
        const livePlans = data.planList
          .filter((plan) => plan.enabled !== false)
          .map((plan) => ({
            id: plan.id,
            name: plan.name,
            price: plan.price,
            priceLabel: plan.priceLabel,
            period: plan.period,
            features: plan.features || [],
            popular: !!plan.popular,
          }));
        if (livePlans.length) setPlans(livePlans);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return plans;
}

// Design system PricingCards: the featured plan has the brand border and the only
// primary button. Names, prices and features come from the live plans; `copy`
// (content/pages/pricing.json, `plans`) has each plan's tagline and button.
export default function PlanCards({ copy }) {
  const plans = usePlans();
  return (
    <PricingCards
      plans={plans.map((plan) => ({
        name: plan.name,
        price: plan.priceLabel,
        period: plan.period,
        tagline: copy[plan.id]?.tagline,
        features: plan.features,
        featured: plan.popular,
        badge: plan.popular ? copy.badge : null,
        cta: copy[plan.id]?.button || TRIAL,
      }))}
    />
  );
}
