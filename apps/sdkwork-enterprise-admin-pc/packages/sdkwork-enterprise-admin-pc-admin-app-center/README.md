# @sdkwork/enterprise-admin-pc-admin-app-center

Backend-admin feature package for the Enterprise Admin PC `app-center` page
(enterprise application center). It consumes the generated
`@sdkwork/deployments-app-sdk` and `@sdkwork/payment-backend-sdk` through injected
service ports and never constructs an SDK client, raw HTTP request, or credential header
itself.

## Ownership

- Owning independent modules:
  - `sdkwork-deployments` (`@sdkwork/deployments-app-sdk`) — deployed application ledger
    (`app.list`), lifecycle environments (`appEnvironment.list`) and the authoritative
    `deploy_application_resource_link` account bindings (`app.resourceLinks.list|update|delete`).
  - `sdkwork-payment` (`@sdkwork/payment-backend-sdk`) — payment provider accounts
    (`payments.providerAccounts.list`) available to bind.
- Surface/role: PC `backend-admin` frontend-feature package.
- Alignment: the deployed application list and payment-account environment binding mirror the
  CloudRouter admin Application Center (Deploy app list + resource links), scoped by the owning
  server to the caller's organization.

## Operations

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listApps({ page, pageSize, keyword?, appKind?, signal? })` | `app.list` | Server-side offset pagination, keyword search and `app_kind` facet; `ownership_scope=ORGANIZATION` narrows to the caller organization's own applications (the organization is resolved by the server from the credential, never sent by the console). |
| `listEnvironments(appId, defaultEnvironment?)` | `appEnvironment.list` | Canonical lifecycle keys (`development`, `test`, `staging`, `demo`, `production`) sorted in promotion order; falls back to the served `defaultEnvironment` when no environment rows exist. |
| `listPaymentLinks(appId)` | `app.resourceLinks.list` | Walks every `payment_account` link page of the application (bounded at 20 pages). |
| `listPaymentAccounts(signal?)` | `payments.providerAccounts.list` | One bounded 200-row page of the enterprise payment accounts; reports `truncated` when the backend reports more. |
| `bindPaymentAccount(appId, environment, account, isDefault)` | `app.resourceLinks.update` | Upserts an `ACTIVE` payment-account link with `resourceRef = account.accountNo`, `providerCode`, `isDefault`, and a display snapshot in `metadata` (`accountId`, `accountName`, `accountMode`, `environment`, `settlementCurrency`, `countryCode`, `source`). |
| `unbindPaymentAccount(appId, resourceLinkId)` | `app.resourceLinks.delete` | Retires one binding row. |

All SDK failures normalize into `EnterpriseAdminAppCenterServiceError` with codes
`AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT | NETWORK_FAILED |
TIMEOUT | SERVER_FAILED`. Contract-shape problems raise
`EnterpriseAdminAppCenterValidationError`.

The owning servers resolve tenant and organization from the verified credential; the console
never sends its own tenant/organization id and never falls back to another scope. Permission
codes: `deploy.apps.read` (page/list), `deploy.apps.write` (bindings).

## Page

`AdminAppCenterPage({ service, locale, onOpenPaymentConfig? })` exports the React page for the
console shell:

- localized `zh-CN` / `en-US` copy,
- deployed application table (name + slug, kind, status, default environment, served domain
  label + suffixes, updated time) with server-side keyword search, kind filter and pagination,
- row action 管理支付账号 opens an application detail dialog:
  - served application facts (kind, status, owner, default environment, domain, slug, updated),
  - deployment environment selector,
  - bound payment accounts for the selected environment (resolved against the enterprise
    payment account catalog; bindings whose account is gone are reported honestly), default
    badge and unbind,
  - available active payment accounts not yet bound in that environment, optional default
    selection and bind action,
  - honest loading / empty / error-with-retry states per section, and a navigation action to
    the payment configuration page when no account is configured,
- loading / empty / filtered-empty / error-with-retry states for the list.

Dialogs use the global enterprise-console CSS classes (`ea-modal`, `ea-overlay`,
`ea-form-field`, `ea-message`, `ea-table`, …); the package owns only local layout in
`src/pages/appCenter.css` and does not import the shell package.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-app-center typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-app-center test
cd apps/sdkwork-enterprise-admin-pc
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-app-center/tests/appCenterPage.ui.test.tsx
```
