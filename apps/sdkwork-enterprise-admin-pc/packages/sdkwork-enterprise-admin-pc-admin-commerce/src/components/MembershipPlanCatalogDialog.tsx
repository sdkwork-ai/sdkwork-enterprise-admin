import { useId } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import type { AdminMembershipPlanItem } from '@sdkwork/membership-backend-sdk';
import { membershipPlanStatusPresentation } from '../commerceFormat.ts';
import { formatCommerceText, type CommerceMessages } from '../i18n.ts';
import { formatCommerceDateTime } from '../labels.ts';
import type { CommercePage } from '../services/commerceService.ts';
import { CommerceDialog } from './OrderDetailDialog.tsx';

export interface MembershipPlanCatalogDialogProps {
  readonly state: 'loading' | 'ready' | 'error';
  readonly plans: CommercePage<AdminMembershipPlanItem> | null;
  readonly locale: ConsoleLocale;
  readonly messages: CommerceMessages;
  readonly onRetry: () => void;
  readonly onClose: () => void;
}

/** Read-only team plan reference; kept out of the subscription table so the page has one primary data surface. */
export function MembershipPlanCatalogDialog({
  state,
  plans,
  locale,
  messages,
  onRetry,
  onClose,
}: MembershipPlanCatalogDialogProps) {
  const titleId = useId();
  return (
    <CommerceDialog
      titleId={titleId}
      title={messages.membershipPlans}
      subtitle={messages.planCatalogHint}
      closeLabel={messages.close}
      className="ea-modal is-wide ea-commerce-plans-dialog"
      onClose={onClose}
    >
      <div className="ea-commerce-plan-catalog">
        {state === 'loading'
          ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
          : null}
        {state === 'error'
          ? (
              <div className="ea-table-state">
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.error}</strong>
                  <button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button>
                </div>
              </div>
            )
          : null}
        {state === 'ready' && (plans === null || plans.items.length === 0)
          ? <div className="ea-table-state"><strong>{messages.empty}</strong></div>
          : null}
        {state === 'ready' && plans !== null && plans.items.length > 0
          ? (
              <>
                <div className="ea-commerce-catalog-summary">
                  <strong>{formatCommerceText(messages.planCatalogCount, { total: plans.total })}</strong>
                  {plans.total > plans.items.length
                    ? <small>{formatCommerceText(messages.planCatalogPartial, { shown: plans.items.length, total: plans.total })}</small>
                    : null}
                </div>
                <ul className="ea-commerce-plan-cards">
                  {plans.items.map((plan) => {
                    const status = membershipPlanStatusPresentation(plan.status, messages);
                    const description = plan.description?.trim();
                    return (
                      <li key={plan.id}>
                        <article className="ea-commerce-plan-card">
                          <header>
                            <div>
                              <h3>{plan.name}</h3>
                              <code>{plan.code}</code>
                            </div>
                            <span className={`ea-status-badge${status.tone === '' ? '' : ` ${status.tone}`}`}>
                              <i aria-hidden="true" />{status.label}
                            </span>
                          </header>
                          {description === undefined || description === ''
                            ? null
                            : <p className="ea-commerce-plan-description">{description}</p>}
                          <dl>
                            <div><dt>{messages.packagesCount}</dt><dd>{plan.packageCount}</dd></div>
                            <div>
                              <dt>{messages.billingCycles}</dt>
                              <dd>{plan.billingCycles.length === 0 ? '—' : plan.billingCycles.join(' / ')}</dd>
                            </div>
                          </dl>
                          <footer>
                            <span>{messages.updatedAt}</span>
                            {plan.updatedAt === undefined
                              ? <span>—</span>
                              : <time dateTime={plan.updatedAt} title={plan.updatedAt}>{formatCommerceDateTime(plan.updatedAt, locale)}</time>}
                          </footer>
                        </article>
                      </li>
                    );
                  })}
                </ul>
              </>
            )
          : null}
        <div className="ea-commerce-catalog-actions">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </div>
      </div>
    </CommerceDialog>
  );
}
