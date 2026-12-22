import { useEffect, useState, type FormEvent } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import {
  H5SessionError,
  resolveH5AllowedLoginScopes,
  resolveH5LoginMode,
  type H5AccountScopePolicy,
  type H5LoginScope,
  type H5OrganizationSelectionRequired,
  type H5SessionService,
} from '@sdkwork/enterprise-admin-h5-core';

export function LoginPage({ sessionService, brandName, brandLogoUrl, onSignedIn }: {
  readonly sessionService: H5SessionService;
  readonly brandName: string;
  readonly brandLogoUrl?: string;
  readonly onSignedIn: () => void;
}) {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'personal' | 'enterprise'>('enterprise');
  const [accountScopePolicy, setAccountScopePolicy] = useState<H5AccountScopePolicy | undefined>();
  const [accountScopePolicyStatus, setAccountScopePolicyStatus] = useState<
    'loading' | 'ready' | 'fallback' | 'error'
  >('loading');
  const [selection, setSelection] = useState<H5OrganizationSelectionRequired | null>(null);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setAccountScopePolicyStatus('loading');
    void sessionService.getAccountScopePolicy().then(
      (policy) => {
        if (!active) return;
        setAccountScopePolicy(policy);
        setAccountScopePolicyStatus(policy ? 'ready' : 'fallback');
      },
      () => {
        if (!active) return;
        setAccountScopePolicy(undefined);
        setAccountScopePolicyStatus('error');
      },
    );
    return () => {
      active = false;
    };
  }, [sessionService]);

  const allowedLoginScopes = resolveH5AllowedLoginScopes(accountScopePolicy);
  const allowedAccountTypes = allowedLoginScopes.map((scope) =>
    scope === 'TENANT' ? 'personal' as const : 'enterprise' as const,
  );
  const effectiveAccountType = allowedAccountTypes.includes(accountType)
    ? accountType
    : (allowedAccountTypes[0] ?? 'enterprise');
  const policyUnavailable = accountScopePolicyStatus === 'error'
    || resolveH5LoginMode(accountScopePolicy) === 'UNAVAILABLE';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const loginScope: H5LoginScope = effectiveAccountType === 'personal' ? 'TENANT' : 'ORGANIZATION';
      const result = await sessionService.login(account, password, loginScope);
      setPassword('');
      if (result.kind === 'session') {
        onSignedIn();
        return;
      }
      setSelectedOrganizationId('');
      setSelection(result);
    } catch (loginError) {
      setError(loginError instanceof H5SessionError && loginError.code === 'invalid-session'
        ? h5Message('enterprise.admin.h5.auth.organizationRequired')
        : h5Message('enterprise.admin.h5.auth.error'));
    } finally {
      setPending(false);
    }
  };

  const selectOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selection || !selectedOrganizationId) return;
    setPending(true);
    setError(null);
    try {
      await sessionService.selectOrganization(selectedOrganizationId);
      onSignedIn();
    } catch {
      setError(h5Message('enterprise.admin.h5.auth.selectionError'));
    } finally {
      setPending(false);
    }
  };

  const returnToCredentials = () => {
    sessionService.cancelLogin();
    setSelection(null);
    setSelectedOrganizationId('');
    setError(null);
  };

  const continuePersonal = async () => {
    setPending(true);
    setError(null);
    try {
      await sessionService.continueWithPersonal();
      onSignedIn();
    } catch {
      setError(h5Message('enterprise.admin.h5.auth.selectionError'));
    } finally {
      setPending(false);
    }
  };

  const requestResetCode = async () => {
    setPending(true);
    setError(null);
    setRecoveryNotice(null);
    try {
      await sessionService.requestPasswordReset(account, 'EMAIL');
      setRecoveryNotice(h5Message('enterprise.admin.h5.auth.forgot.sent'));
    } catch {
      setError(h5Message('enterprise.admin.h5.auth.forgot.error'));
    } finally {
      setPending(false);
    }
  };

  const submitReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newPassword) {
      setError(h5Message('enterprise.admin.h5.auth.forgot.passwordRequired'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(h5Message('enterprise.admin.h5.auth.forgot.passwordMismatch'));
      return;
    }
    setPending(true);
    setError(null);
    try {
      await sessionService.resetPassword({
        account,
        code: resetCode,
        confirmPassword,
        newPassword,
      });
      setRecoveryMode(false);
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setRecoveryNotice(h5Message('enterprise.admin.h5.auth.forgot.done'));
    } catch {
      setError(h5Message('enterprise.admin.h5.auth.forgot.error'));
    } finally {
      setPending(false);
    }
  };

  if (policyUnavailable) {
    return (
      <main className="login-page">
        <section className="card login-card" role="alert" data-enterprise-admin-h5-policy-unavailable="true">
          <p className="eyebrow">{brandName}</p>
          <h1>{h5Message('enterprise.admin.h5.auth.title')}</h1>
          <p>{h5Message('enterprise.admin.h5.auth.error')}</p>
        </section>
      </main>
    );
  }

  if (recoveryMode) {
    return (
      <main className="login-page">
        <form className="card login-card" aria-busy={pending} onSubmit={(event) => void submitReset(event)}>
          {brandLogoUrl ? <img className="login-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" /> : null}
          <p className="eyebrow">{brandName}</p>
          <h1>{h5Message('enterprise.admin.h5.auth.forgot.title')}</h1>
          <label>
            <span>{h5Message('enterprise.admin.h5.auth.forgot.account')}</span>
            <input
              autoComplete="username"
              value={account}
              onInput={(event) => setAccount(event.currentTarget.value)}
              disabled={pending}
              required
            />
          </label>
          <button
            className="secondary-button"
            type="button"
            disabled={pending || !account.trim()}
            onClick={() => void requestResetCode()}
          >
            {h5Message('enterprise.admin.h5.auth.forgot.sendCode')}
          </button>
          {recoveryNotice ? <p role="status">{recoveryNotice}</p> : null}
          <label>
            <span>{h5Message('enterprise.admin.h5.auth.forgot.code')}</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={resetCode}
              onInput={(event) => setResetCode(event.currentTarget.value)}
              disabled={pending}
              required
            />
          </label>
          <label>
            <span>{h5Message('enterprise.admin.h5.auth.forgot.newPassword')}</span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onInput={(event) => setNewPassword(event.currentTarget.value)}
              disabled={pending}
              required
            />
          </label>
          <label>
            <span>{h5Message('enterprise.admin.h5.auth.forgot.confirmPassword')}</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onInput={(event) => setConfirmPassword(event.currentTarget.value)}
              disabled={pending}
              required
            />
          </label>
          {error ? <p className="error-copy" role="alert">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={pending}>
            {pending ? '…' : h5Message('enterprise.admin.h5.auth.forgot.submit')}
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={pending}
            onClick={() => {
              setRecoveryMode(false);
              setError(null);
            }}
          >
            {h5Message('enterprise.admin.h5.auth.forgot.back')}
          </button>
        </form>
      </main>
    );
  }

  if (selection) {
    return (
      <main className="login-page">
        <form className="card login-card" aria-busy={pending} onSubmit={(event) => void selectOrganization(event)}>
          {brandLogoUrl ? <img className="login-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" /> : null}
          <p className="eyebrow">{brandName}</p>
          <h1>{h5Message('enterprise.admin.h5.auth.selection.title')}</h1>
          <p>{h5Message('enterprise.admin.h5.auth.selection.body')}</p>
          <fieldset className="organization-choices" disabled={pending}>
            <legend>{h5Message('enterprise.admin.h5.auth.selection.label')}</legend>
            {allowedAccountTypes.includes('personal') ? (
              <button
                type="button"
                className="organization-choice"
                disabled={pending}
                onClick={() => void continuePersonal()}
              >
                <span>
                  <strong>{h5Message('enterprise.admin.h5.auth.selection.personal')}</strong>
                  <small>{h5Message('enterprise.admin.h5.auth.selection.personalAvailable')}</small>
                </span>
              </button>
            ) : null}
            {selection.organizations.length === 0 ? (
              <p className="selection-empty" role="status">
                {h5Message('enterprise.admin.h5.auth.selection.empty')}
              </p>
            ) : selection.organizations.map((organization) => (
              <label
                className={`organization-choice${selectedOrganizationId === organization.organizationId ? ' is-selected' : ''}`}
                key={organization.organizationId}
              >
                <input
                  type="radio"
                  name="organizationId"
                  value={organization.organizationId}
                  checked={selectedOrganizationId === organization.organizationId}
                  onChange={(event) => setSelectedOrganizationId(event.currentTarget.value)}
                  required
                />
                <span>
                  <strong>{organization.displayName ?? organization.name ?? organization.organizationId}</strong>
                  {organization.displayName && organization.name ? <small>{organization.name}</small> : null}
                </span>
              </label>
            ))}
          </fieldset>
          {error ? <p className="error-copy" role="alert">{error}</p> : null}
          <button
            className="primary-button"
            type="submit"
            disabled={pending || !selectedOrganizationId}
          >
            {pending ? '…' : h5Message('enterprise.admin.h5.auth.selection.continue')}
          </button>
          <button className="secondary-button" type="button" disabled={pending} onClick={returnToCredentials}>
            {h5Message('enterprise.admin.h5.auth.selection.back')}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="login-page">
      <form className="card login-card" aria-busy={pending} onSubmit={(event) => void submit(event)}>
        {brandLogoUrl ? <img className="login-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" /> : null}
        <p className="eyebrow">{brandName}</p>
        <h1>{h5Message('enterprise.admin.h5.auth.title')}</h1>
        {allowedAccountTypes.length > 1 ? (
          <fieldset className="account-type-choices" disabled={pending}>
            <legend>{h5Message('enterprise.admin.h5.auth.accountType')}</legend>
            {allowedAccountTypes.includes('enterprise') ? (
              <label>
                <input
                  type="radio"
                  name="accountType"
                  value="enterprise"
                  checked={effectiveAccountType === 'enterprise'}
                  onChange={() => setAccountType('enterprise')}
                />
                <span>{h5Message('enterprise.admin.h5.auth.accountType.enterprise')}</span>
              </label>
            ) : null}
            {allowedAccountTypes.includes('personal') ? (
              <label>
                <input
                  type="radio"
                  name="accountType"
                  value="personal"
                  checked={effectiveAccountType === 'personal'}
                  onChange={() => setAccountType('personal')}
                />
                <span>{h5Message('enterprise.admin.h5.auth.accountType.personal')}</span>
              </label>
            ) : null}
          </fieldset>
        ) : null}
        <label>
          <span>{h5Message('enterprise.admin.h5.auth.account')}</span>
          <input
            autoComplete="username"
            value={account}
            onInput={(event) => setAccount(event.currentTarget.value)}
            disabled={pending}
            required
          />
        </label>
        <label>
          <span>{h5Message('enterprise.admin.h5.auth.password')}</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onInput={(event) => setPassword(event.currentTarget.value)}
            disabled={pending}
            required
          />
        </label>
        {error ? <p className="error-copy" role="alert">{error}</p> : null}
        {recoveryNotice ? <p role="status">{recoveryNotice}</p> : null}
        <button className="primary-button" type="submit" disabled={pending}>
          {pending ? '…' : h5Message('enterprise.admin.h5.auth.submit')}
        </button>
        <button
          className="secondary-button"
          type="button"
          disabled={pending}
          onClick={() => {
            setRecoveryMode(true);
            setError(null);
            setRecoveryNotice(null);
          }}
        >
          {h5Message('enterprise.admin.h5.auth.forgot')}
        </button>
      </form>
    </main>
  );
}
