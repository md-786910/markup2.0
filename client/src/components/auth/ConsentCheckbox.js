import React from 'react';
import { SITE_URL } from '../../config/site';
import { fill } from '../../content/authContent';

const link = (path, label) => <a href={`${SITE_URL}${path}`} target="_blank" rel="noopener noreferrer" className="kc-link">{label}</a>;

// Required before an account is created; the server asks for it too. The text
// is editable (admin, Log in and sign up); {terms} and {privacy} are links.
export default function ConsentCheckbox({ text, checked, onChange }) {
  return (
    <label className="kc-check kc-auth-consent">
      <input type="checkbox" name="consent" required checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{fill(text, { terms: link('/terms', 'Terms of service'), privacy: link('/privacy', 'Privacy policy') })}</span>
    </label>
  );
}
