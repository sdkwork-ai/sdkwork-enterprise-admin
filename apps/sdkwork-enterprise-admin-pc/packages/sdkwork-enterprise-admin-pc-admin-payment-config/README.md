# @sdkwork/enterprise-admin-pc-admin-payment-config

Backend-admin feature package for the Enterprise Admin PC `payment-config` page
(enterprise payment account configuration). It consumes the generated
`@sdkwork/payment-backend-sdk` through an injected service port and never constructs an SDK
client, raw HTTP request, or credential header itself.

## Ownership

- Owning independent module: `sdkwork-payment` (backend authority `sdkwork-payment-backend-api`).
- Consumed SDK: `@sdkwork/payment-backend-sdk` — `client.payments.providerAccounts.*` and
  `client.payments.providerAccounts.credentials.*`.
- Surface/role: PC `backend-admin` frontend-feature package.
- Alignment: the same payment provider-account workspace operations the CloudRouter admin
  Payment Center uses (create, update, delete, connectivity test, credential previews and
  rotation).

## Operations

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listAccounts({ page, pageSize, q?, providerCode?, environment?, accountMode?, status?, signal? })` | `payments.providerAccounts.list` | Server-side offset pagination, keyword search and provider/environment/status filters; `pageInfo.totalItems` stays an i64 decimal string. |
| `createAccount(command, idempotencyKey)` | `payments.providerAccounts.create` | Server generates the account number; provider credentials are write-only. |
| `updateAccount(accountId, command, idempotencyKey)` | `payments.providerAccounts.update` | Edits merchant/account/mode/environment/currency/status and optionally replaces secrets; provider and account number are immutable. |
| `deleteAccount(accountId)` | `payments.providerAccounts.delete` | Accounts still referenced by a channel or application may be refused by the owning backend. |
| `testAccount(accountId, idempotencyKey)` | `payments.providerAccounts.test` | Connectivity test; returns the provider response code and safe diagnostic. |
| `readCredentialPreviews(accountId)` | `payments.providerAccounts.credentials.retrieve` | Masked `****last4` previews only; never plaintext. |
| `rotateCredentials(accountId, command, idempotencyKey)` | `payments.providerAccounts.credentials.rotate` | Installs a new primary/webhook/certificate version; optional `invalidatePrevious`. |

All SDK failures normalize into `EnterpriseAdminPaymentConfigServiceError` with codes
`AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT | NETWORK_FAILED |
TIMEOUT | SERVER_FAILED`. Contract-shape problems raise
`EnterpriseAdminPaymentConfigValidationError`.

The owning backend resolves the caller's tenant and organization from the verified credential;
the console never sends its own tenant/organization id and never falls back to a different
scope. Permission codes: `commerce.payments.provider_accounts.read|create|update|delete|test`
and `commerce.payments.provider_accounts.credentials.rotate`.

## Page

`AdminPaymentConfigPage({ service, locale })` exports the React page for the console shell:

- localized `zh-CN` / `en-US` copy,
- server-side search / provider / environment / status filters with a debounced keyword and
  page-sized pagination,
- payment account table (name + account number, provider, environment, mode, merchant id,
  status, last test, updated time) with row actions 编辑 / 测试 / 凭据 / 删除,
- create wizard in three steps — provider radio cards (Stripe / Alipay / WeChat Pay / Sandbox,
  with arrow-key navigation and per-provider guidance), merchant & environment (segmented
  environment and account-mode choices, partner account picker when existing partner accounts
  are loaded, country/currency), and credentials & review (provider-aware credential fields,
  structured provider metadata instead of a raw JSON box, advanced status/capabilities/extra
  metadata, review summary, per-field validation, and read-from-file for PEM/key files),
- edit dialog reuses the same wizard in two steps (merchant & environment → credentials &
  review); the provider and account number stay read-only and stored secrets never load into
  the form,
- create success toast includes the server-generated account number and the new table row is
  highlighted,
- delete confirmation (alertdialog),
- credentials dialog: masked previews plus credential rotation form,
- connectivity test result banner with the safe diagnostic,
- loading / empty / filtered-empty / error-with-retry states.

Dialogs build on the global enterprise-console CSS classes (`ea-modal`, `ea-overlay`,
`ea-form-field`, `ea-message`, `ea-table`, …); `src/pages/paymentConfig.css` adds only the
cell-level and wizard-specific layout (step rail, provider cards, segmented choices, summary).
The package does not import the shell package, so it stays free of circular dependencies.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-payment-config typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-payment-config test
cd apps/sdkwork-enterprise-admin-pc
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-payment-config/tests/paymentConfigPage.ui.test.tsx
```
