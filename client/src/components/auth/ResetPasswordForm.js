import React, { useState } from 'react';
import PasswordInput from '../common/PasswordInput';
import { Link, useParams } from 'react-router-dom';
import { resetPasswordApi } from '../../services/authService';
import { useAuthContent, usePreviewFocus } from '../../content/authContent';
import { AuthHeading } from '../layout/AuthLayout';
import { Banner, Button, Field, Icon } from '../kc';

export default function ResetPasswordForm() {
  const { form: c, done: d } = useAuthContent('app-reset');
  const showDone = usePreviewFocus().startsWith('app-reset.done'); // admin preview
  const { token } = useParams();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await resetPasswordApi(token, password);
      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  if (success || showDone) {
    return (
      <div className="kc-auth-state">
        <span className="ico ok"><Icon name="check" size={20} stroke={2} /></span>
        <h1 className="kc-display">{d.title}</h1>
        {d.text ? <p>{d.text}</p> : null}
        <div style={{ marginTop: 24 }}>
          <Link to="/login" className="kc-btn pri lg block">{d.linkLabel}</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title={c.title}>{c.lead}</AuthHeading>
      <form onSubmit={handleSubmit} className="kc-auth-stack">
        {error && <Banner tone="danger">{error}</Banner>}
        <Field id="reset-password" label={c.password.field} hint={c.password.hint}>
          <PasswordInput id="reset-password" wrapperClassName="kc-pass" className="kc-input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder={c.password.example} />
        </Field>
        <Field id="reset-confirm" label={c.confirm.field}>
          <PasswordInput id="reset-confirm" wrapperClassName="kc-pass" className="kc-input" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} placeholder={c.confirm.example} />
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={loading}>
          {loading ? c.busy : c.submit}
        </Button>
      </form>
      <p className="kc-auth-alt"><Link to="/login" className="kc-link">{c.linkLabel}</Link></p>
    </>
  );
}
