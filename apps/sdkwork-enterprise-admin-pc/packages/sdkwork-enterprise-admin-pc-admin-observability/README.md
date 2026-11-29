# @sdkwork/enterprise-admin-pc-admin-observability

Backend-admin request-log observability capability for the SDKWork Enterprise Admin PC surface.

## Scope

This package owns the PC `observability` console page and the service port that projects the
`sdkwork-log` request-log API into console view models. It owns no backend, database, route, or API
contract; the owning independent module `sdkwork-log` publishes `@sdkwork/log-backend-sdk`.

## Public surface

| Export | Contents |
| --- | --- |
| `.` | `createEnterpriseAdminObservabilityService`, service/error types, request-log view models |
| `./page` | `AdminObservabilityPage` React component |

The composition root constructs `@sdkwork/log-backend-sdk` through its supported package entrypoint
and injects `client.log.requestLogs` into `createEnterpriseAdminObservabilityService`. The package
never imports generated transport internals and never constructs URLs, auth headers, or raw HTTP
clients.

## SDK operations consumed

| Operation | Use |
| --- | --- |
| `requestLogs.list` | server-paginated request-log list with path-prefix, method, status, api surface, trace/request id, and created-at range filters |
| `requestLogs.retrieve` | one request-log row including the redacted request/response bodies for the detail drawer |

The service also resolves a detail row from a `traceId` or `requestId` by calling
`requestLogs.list` with the matching filter and then `requestLogs.retrieve` on the returned row id,
because the retrieve route is keyed by the request-log row id.

## Behaviour

- All records are live data from the owning module; no mock, seed, fixture, or local business
  persistence exists in `src/`.
- Server pagination is preserved (`page`/`pageSize` mapped to `page`/`page_size`); the page requests
  10 rows per page.
- Errors are normalized to `AUTH_REQUIRED`, `PERMISSION_DENIED`, `NOT_FOUND`, `VALIDATION_FAILED`,
  `CONFLICT`, `NETWORK_FAILED`, `TIMEOUT`, or `SERVER_FAILED`, and the page localizes each code.
- The page shows only counts derived from the current page (explicitly labelled) plus the
  server-reported total; the request-log API publishes no aggregate endpoint.
- The request-log list API filters exact HTTP status codes. The page's status-class control is
  therefore documented in the UI as a current-page narrowing; a class-level server filter would
  require an `sdkwork-log` API extension.

## Localization

User-facing copy lives in `src/i18n/zh-CN/enterprise/observability/page.ts` and
`src/i18n/en-US/enterprise/observability/page.ts`. No Han characters exist outside the `zh-CN`
locale tree; that rule is enforced by `tests/enterpriseAdminObservabilityService.test.mjs`.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-observability typecheck
node --test tests/*.test.mjs
vitest run
```
