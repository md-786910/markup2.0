import React from 'react';
import LegalPage from '../components/LegalPage';
import defaults from '../content/pages/cookie-policy.json';

export default function CookiePolicyPage() {
  return <LegalPage pageKey="cookie-policy" defaults={defaults} />;
}
