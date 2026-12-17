# @sdkwork/enterprise-admin-pc-admin-oauth-accounts

Backend-admin feature package for the Enterprise Admin PC `oauth-official-accounts` and
`oauth-mini-program-accounts` pages （公众号账号 / 小程序账号）. The two kinds are separate menu pages
in the Development management group — not tabs on one page. The legacy `/oauth-accounts` route
canonicalizes to the official-account page (the former default tab).
It manages the tenant's official-account and mini-program login authorization accounts, mirroring the
CloudRouter OAuth account center. It consumes the generated `@sdkwork/iam-backend-sdk` through an injected
service port and never constructs an SDK client, raw HTTP request, or credential header itself.

## Ownership

- Owning independent module: `sdkwork-iam` (backend authority `sdkwork-iam-backend-api`).
- Consumed SDK: `@sdkwork/iam-backend-sdk` — `client.iamOauth.iam.oauth.resourceAccounts.*` and
  `client.iamOauth.iam.oauth.integrations.*`.
- Surface/role: PC `backend-admin` frontend-feature package.
- Data: `iam_oauth_resource_account` rows of kind `official_account` (公众号) and `mini_program` (小程序)
  plus their login integrations (`iam_oauth_integration`). The owning server resolves tenant / organization
  from the verified credential; the console never sends its own id. Account maintenance operations are
  tenant-member operations on the IAM surface (no extra permission code), so the page requires only the
  bootstrap session scope `iam:self`.

## Operations

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listAccounts({ kind, page, pageSize, q?, enabled?, signal? })` | `iam.oauth.resourceAccounts.list` | Reads bounded server pages (200/page, at most 10 pages) because the owning list has no kind filter; filters `resourceAccountKind` / `enabled` and applies the page window on the console side. `truncated` is true when the bounded scan stopped early. Keyword search is forwarded as server `q`. |
| `createAccount(input)` | `iam.oauth.integrations.list/create/update`, `iam.oauth.resourceAccounts.list/create` | One-click setup: refuses a duplicate AppID, reuses (or creates) the matching WeChat login integration (`wechat` + `web` for official accounts, `wechat_mini_program` + `mini_program` for mini programs), then creates the `operator_managed` resource account with AppID/AppSecret and optional type/original ID/redirect URI. |
| `updateAccount(accountId, integrationId, input)` | `iam.oauth.resourceAccounts.update`, `iam.oauth.integrations.update` | Writes display name, AppID, optional replacement AppSecret, account type/original ID and enabled state; keeps the login integration's display name and enabled state in sync. |
| `setAccountEnabled(account, enabled)` | `iam.oauth.resourceAccounts.update`, `iam.oauth.integrations.update` | Enable/disable the account and its login integration. |
| `deleteAccount(accountId)` | `iam.oauth.resourceAccounts.delete` | Removes only the account row; the shared login integration and OAuth client stay. |

All SDK failures normalize into `EnterpriseAdminOAuthAccountServiceError` with codes
`AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT | DUPLICATE_APP_ID |
NETWORK_FAILED | TIMEOUT | SERVER_FAILED`. Contract-shape problems raise
`EnterpriseAdminOAuthAccountValidationError`.

## Page

`AdminOAuthAccountsPage({ service, locale, kind })` exports the React page for the console shell.
`kind` fixes the page to one account kind for its lifetime (`official_account` on the 公众号账号 menu
page, `mini_program` on the 小程序账号 menu page); there is no in-page kind switcher:

- localized `zh-CN` / `en-US` copy,
- per-page server keyword search, enabled-status filter and pagination,
- account table: account name + type/original ID, AppID, type, enabled badge, authorization status,
  last verified time, updated time, row actions 编辑 / 启用·停用 / 删除,
- create/edit dialog: account name, AppID, AppSecret (required on create, optional replacement on edit),
  account type + original ID for official accounts, optional redirect URI on create, enabled toggle,
  field-level validation,
- delete confirmation (alertdialog),
- loading / empty / filtered-empty / error-with-retry states, bounded-scan truncation notice.

Dialogs use the global enterprise-console CSS classes (`ea-modal`, `ea-overlay`, `ea-form-field`,
`ea-message`, `ea-table`, …); `src/pages/oauthAccounts.css` adds only page/dialog layout. The package does
not import the shell package.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-oauth-accounts typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-oauth-accounts test
cd apps/sdkwork-enterprise-admin-pc
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-oauth-accounts/tests/oauthAccountsPage.ui.test.tsx
```
