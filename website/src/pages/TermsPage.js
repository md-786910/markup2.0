import React from 'react';
import LegalPage from '../components/LegalPage';
import defaults from '../content/pages/terms.json';

export default function TermsPage() {
  return <LegalPage pageKey="terms" defaults={defaults} />;
}
