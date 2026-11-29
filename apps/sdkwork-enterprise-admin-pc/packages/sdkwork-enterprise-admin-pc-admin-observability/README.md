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
| `requestLogs.list` | server-paginated request-log list with path-prefix, method, exact status, status-class, api surface, trace/request id, and created-at range filters |
| `requestLogs.statusSummary.retrieve` | server-side HTTP status-class aggregate (`2xx`/`3xx`/`4xx`/`5xx` counts plus unclassified rows) over the same filter set |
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
- The status-class control is a real server-side filter: `requestLogs.list` receives `statusClass`
  and returns only rows of that class, with `pageInfo.totalItems` reflecting the filtered set.
- The metric cards take failure and 5xx counts from `requestLogs.statusSummary.retrieve`, labelled
  as server-side totals for the active filters across all status classes. The aggregate request is
  sent without the selected status class so it keeps describing the whole filter set. Duration is
  still page-scoped and labelled accordingly because the owning API publishes no duration
  aggregate. If the aggregate request fails, the cards fall back to clearly labelled current-page
  counts and the page states that the totals are unavailable — no number is fabricated.
- The loaded summary is validated for internal consistency (`sum(counts) + unclassified = total`);
  an inconsistent or malformed payload is reported as a typed validation failure.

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
