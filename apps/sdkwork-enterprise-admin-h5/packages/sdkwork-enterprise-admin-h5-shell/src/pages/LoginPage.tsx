import { useState, type FormEvent } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import { H5SessionError, type H5OrganizationSelectionRequired, type H5SessionService } from '@sdkwork/enterprise-admin-h5-core';

export function LoginPage({ sessionService, brandName, brandLogoUrl, onSignedIn }: {
  readonly sessionService: H5SessionService;
  readonly brandName: string;
  readonly brandLogoUrl?: string;
  readonly onSignedIn: () => void;
}) {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [selection, setSelection] = useState<H5OrganizationSelectionRequired | null>(null);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await sessionService.login(account, password);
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
            <label className="organization-choice is-disabled">
              <input type="radio" name="loginScope" value="TENANT" disabled />
              <span>
                <strong>{h5Message('enterprise.admin.h5.auth.selection.personal')}</strong>
                <small>{h5Message('enterprise.admin.h5.auth.selection.personalUnavailable')}</small>
              </span>
            </label>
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
        <button className="primary-button" type="submit" disabled={pending}>
          {pending ? '…' : h5Message('enterprise.admin.h5.auth.submit')}
        </button>
      </form>
    </main>
  );
}
