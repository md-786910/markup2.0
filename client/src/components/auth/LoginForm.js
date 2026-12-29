import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Link, useNavigate } from 'react-router-dom';
import { takeReturnTo } from '../../utils/returnTo';
import PasswordInput from '../common/PasswordInput';
import { AuthHeading } from '../layout/AuthLayout';
import { Banner, Button, Field, Input } from '../kc';
import { useAuthContent } from '../../content/authContent';
import { SITE_URL } from '../../config/site';

export default function LoginForm() {
  const { login: c, signup: s } = useAuthContent('app-login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionMsg, setSessionMsg] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const replaced = sessionStorage.getItem('session_replaced');
    if (replaced) {
      setSessionMsg('You were logged out because your account was signed in on another device.');
      sessionStorage.removeItem('session_replaced');
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate(takeReturnTo(), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthHeading title={c.title}>{c.lead}</AuthHeading>

      <div className="kc-auth-stack">
        {sessionMsg && <Banner tone="info">{sessionMsg}</Banner>}
        {error && <Banner tone="danger">{error}</Banner>}

        <form onSubmit={handleSubmit} className="kc-auth-stack">
          <Field id="login-email" label={c.email.field}>
            <Input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder={c.email.example} />
          </Field>
          <Field id="login-password" label={c.password.field}>
            <PasswordInput
              id="login-password"
              wrapperClassName="kc-pass"
              className="kc-input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder={c.password.example}
            />
          </Field>
          <div className="kc-auth-row" style={{ justifyContent: 'flex-end' }}>
            <Link to="/forgot-password" className="kc-link" style={{ fontSize: 13 }}>{c.forgot}</Link>
          </div>
          <div className="kc-onb-actions">
            <Button type="button" variant="secondary" size="lg" disabled={loading} onClick={() => { window.location.href = SITE_URL; }}>
              {c.back}
            </Button>
            <Button type="submit" variant="primary" size="lg" className="grow" loading={loading}>
              {loading ? c.busy : c.submit}
            </Button>
          </div>
        </form>
      </div>

      <p className="kc-auth-alt">
        {s.text} <Link to="/onboarding" state={{ from: 'login' }} className="kc-link">{s.linkLabel}</Link>
      </p>
    </>
  );
}
