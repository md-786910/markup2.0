import React from 'react';
import LegalPage from '../components/LegalPage';
import defaults from '../content/pages/privacy.json';

export default function PrivacyPage() {
  return <LegalPage pageKey="privacy" defaults={defaults} />;
}
