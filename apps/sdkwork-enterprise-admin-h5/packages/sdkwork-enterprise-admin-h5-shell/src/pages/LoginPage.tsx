import { useState, type FormEvent } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type { H5SessionService } from '@sdkwork/enterprise-admin-h5-core';

export function LoginPage({ sessionService, onSignedIn }: {
  readonly sessionService: H5SessionService;
  readonly onSignedIn: () => void;
}) {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await sessionService.login(account, password);
      onSignedIn();
    } catch {
      setError(h5Message('enterprise.admin.h5.auth.error'));
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="login-page">
      <form className="card login-card" onSubmit={(event) => void submit(event)}>
        <p className="eyebrow">SDKWork</p>
        <h1>{h5Message('enterprise.admin.h5.auth.title')}</h1>
        <label>
          <span>{h5Message('enterprise.admin.h5.auth.account')}</span>
          <input autoComplete="username" value={account} onInput={(event) => setAccount(event.currentTarget.value)} required />
        </label>
        <label>
          <span>{h5Message('enterprise.admin.h5.auth.password')}</span>
          <input type="password" autoComplete="current-password" value={password} onInput={(event) => setPassword(event.currentTarget.value)} required />
        </label>
        {error ? <p className="error-copy" role="alert">{error}</p> : null}
        <button className="primary-button" type="submit" disabled={pending}>
          {pending ? '…' : h5Message('enterprise.admin.h5.auth.submit')}
        </button>
      </form>
    </main>
  );
}
