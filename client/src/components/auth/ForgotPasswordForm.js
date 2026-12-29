import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { forgotPasswordApi } from '../../services/authService';
import { useAuthContent, usePreviewFocus } from '../../content/authContent';
import { AuthHeading } from '../layout/AuthLayout';
import { Banner, Button, Field, Icon, Input } from '../kc';

export default function ForgotPasswordForm() {
  const { form: c, under: u, sent: s } = useAuthContent('app-forgot');
  const showSent = usePreviewFocus().startsWith('app-forgot.sent'); // admin preview
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await forgotPasswordApi(email);
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  if (sent || showSent) {
    return (
      <div className="kc-auth-state">
        <span className="ico ok"><Icon name="mail" size={20} /></span>
        <h1 className="kc-display">{s.title}</h1>
        {s.text ? <p>{s.text}</p> : null}
        <p className="kc-auth-alt"><Link to="/login" className="kc-link">{s.linkLabel}</Link></p>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title={c.title}>{c.lead}</AuthHeading>
      <form onSubmit={handleSubmit} className="kc-auth-stack">
        {error && <Banner tone="danger">{error}</Banner>}
        <Field id="forgot-email" label={c.email.field}>
          <Input id="forgot-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder={c.email.example} />
        </Field>
        <div className="kc-onb-actions">
          <Button type="button" variant="secondary" size="lg" disabled={loading} onClick={() => navigate('/login')}>
            {c.back}
          </Button>
          <Button type="submit" variant="primary" size="lg" className="grow" loading={loading}>
            {loading ? c.busy : c.submit}
          </Button>
        </div>
      </form>
      <p className="kc-auth-alt">
        {u.text} <Link to="/login" className="kc-link">{u.linkLabel}</Link>
      </p>
    </>
  );
}
