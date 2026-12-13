import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { EnterpriseAdminIamService, IamEnterpriseApplicationOption, IamEnterpriseOrderSubscribeCommand } from '../services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from '../i18n.ts';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';

interface SeatSubscribeDialogProps {
  readonly service: EnterpriseAdminIamService;
  readonly tenantId: string;
  /** `${publisherTenantId}::${applicationId}` keys already holding a live order. */
  readonly subscribedKeys?: ReadonlySet<string>;
  readonly messages: SeatsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: IamEnterpriseOrderSubscribeCommand) => void;
}

const DURATIONS = [3, 6, 12] as const;

export function SeatSubscribeDialog({ service, tenantId, subscribedKeys, messages, busy, error, onClose, onSubmit }: SeatSubscribeDialogProps) {
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useDialogFocus(true, onClose, searchRef);
  const [keyword, setKeyword] = useState('');
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [options, setOptions] = useState<readonly IamEnterpriseApplicationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [seatName, setSeatName] = useState('');
  const [seatCount, setSeatCount] = useState('10');
  const [durationMonths, setDurationMonths] = useState<3 | 6 | 12>(12);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(false);
    void service.listEnterpriseApplications(tenantId, { page: 1, pageSize: 100, ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}) }).then((page) => {
      if (!current) return;
      setOptions(page.items);
      setSelectedKey((currentKey) => {
        if (currentKey !== null && page.items.some((option) => optionKey(option) === currentKey && !subscribedKeys?.has(optionKey(option)))) return currentKey;
        const first = page.items.find((option) => !subscribedKeys?.has(optionKey(option)));
        if (first !== undefined) {
          setSeatName((currentName) => currentName.trim().length > 0 ? currentName : first.displayName);
        }
        return first === undefined ? null : optionKey(first);
      });
    }).catch(() => {
      if (current) { setOptions([]); setLoadError(true); }
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [debouncedKeyword, revision, service, tenantId]);

  const selected = options.find((option) => optionKey(option) === selectedKey) ?? null;
  const parsedCount = Number(seatCount);
  const validCount = Number.isSafeInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 1_000_000;
  const valid = selected !== null && validCount && !loading && !loadError;
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!valid || selected === null) return;
    const trimmedName = seatName.trim();
    onSubmit({
      publisherTenantId: selected.publisherTenantId,
      applicationId: selected.applicationId,
      ...(trimmedName.length > 0 ? { seatName: trimmedName } : {}),
      seatCount: parsedCount,
      durationMonths,
    });
  };

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="ea-drawer ea-subscribe-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="ea-drawer-header"><div><h2 id={titleId}>{messages.subscribeTitle}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.closeDialog} disabled={busy} onClick={onClose}>×</button></header>
        <form onSubmit={submit}>
          <div className="ea-drawer-body ea-subscribe-body">
            <p className="ea-drawer-hint">{messages.subscribeHint}</p>
            {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
            <label className="ea-form-field"><span>{messages.subscribeApplication}</span>
              <input ref={searchRef} value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchApplications} aria-label={messages.searchApplications} />
            </label>
            {loading ? <div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div>
              : loadError ? <div className="ea-table-state" role="alert"><strong>{messages.loadFailed}</strong><button type="button" className="ea-button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button></div>
              : options.length === 0 ? <div className="ea-table-state"><strong>{messages.noApplications}</strong></div>
              : <div className="ea-subscribe-options" role="radiogroup" aria-label={messages.subscribeApplication}>{options.map((option) => {
                const subscribed = subscribedKeys?.has(optionKey(option)) ?? false;
                return (
                <label key={optionKey(option)} className={`ea-seat-candidate${selectedKey === optionKey(option) ? ' is-selected' : ''}${subscribed ? ' is-blocked' : ''}`}>
                  <input type="radio" name="subscribeApplication" checked={selectedKey === optionKey(option)} disabled={busy || subscribed} onChange={() => { setSelectedKey(optionKey(option)); setSeatName(option.displayName); }} />
                  <span><strong>{option.displayName}</strong><small>{subscribed ? messages.subscribedApplication : option.applicationId}</small></span>
                </label>
                );
              })}</div>}
            <label className="ea-form-field"><span>{messages.subscribeSeatName}</span><input value={seatName} maxLength={200} disabled={busy} onChange={(event) => setSeatName(event.target.value)} placeholder={selected?.displayName ?? ''} /></label>
            <label className="ea-form-field"><span>{messages.subscribeSeatCount}</span><input type="number" min={1} max={1000000} step={1} value={seatCount} disabled={busy} onChange={(event) => setSeatCount(event.target.value)} required /></label>
            {!validCount ? <p className="ea-form-error" role="alert">{messages.seatCountValidation}</p> : null}
            <fieldset className="ea-seat-policy-types"><legend>{messages.subscribeDuration}</legend>
              {DURATIONS.map((months) => (
                <label key={months} className={durationMonths === months ? 'is-selected' : undefined}>
                  <input type="radio" name="subscribeDuration" value={months} checked={durationMonths === months} disabled={busy} onChange={() => setDurationMonths(months)} />
                  <span><strong>{months} {messages.months}</strong></span>
                </label>
              ))}
            </fieldset>
          </div>
          <footer className="ea-drawer-footer"><button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={busy || !valid}>{busy ? messages.saving : messages.subscribeConfirm}</button></footer>
        </form>
      </section>
    </div>
  );
}

function optionKey(option: IamEnterpriseApplicationOption): string {
  return `${option.publisherTenantId}::${option.applicationId}`;
}
