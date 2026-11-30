# Enterprise Admin PC Console Personalization

Owns server-backed personal workspace preferences for the PC console: favorite pages, recent pages, and display density.

## Boundaries

- The generated `@sdkwork/settings-app-sdk` user-preferences API is the persistence authority. The console injects the client at the application composition boundary.
- IAM session authorization is the page/action visibility authority. Preferences are projected through that authorization for presentation and can never restore access to a revoked page.
- The `enterprise-admin/workspace` preference stores page presentation only. Organization branding and tenant policy remain in the enterprise Settings backend.
- No raw HTTP, manual credentials, browser business persistence, mock service, or generated-SDK edits are permitted.

## Public surface

| Export | Responsibility |
| --- | --- |
| `.` | Typed service, preference controller hook, normalization/projection helpers, and contracts |
| `./page` | Controlled personal workspace page and its complete loading, empty, error, validation, and success states |

The single `useWorkspacePreferences` controller owns read-modify-write sequencing. Recent visits, favorites, and density share one mutation queue so concurrent updates cannot overwrite each other. Session/authorization revision changes abort stale requests and reject stale completions.

## Verification

Run from the repository root:

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-console-personalization typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-console-personalization test
pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-console-personalization/tests/adminWorkspacePage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-console-personalization/tests/useWorkspacePreferences.ui.test.tsx
```
