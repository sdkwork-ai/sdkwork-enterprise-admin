# Request Logs And Observability

- Owning module: `sdkwork-log`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/log-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-observability` (`@sdkwork/enterprise-admin-pc-admin-observability`)
- Console page: `observability`

Request/trace observability: list request logs with filters, open one log with its redacted request and
response bodies, and read a server-side status-class aggregate.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.log.requestLogs.list` | Request-log list filtered by path prefix, method, exact HTTP status, status class (`2xx`–`5xx`), trace id, request id, API surface, and created-from/created-to bounds; ordered by the `sort` clause (`createdAt` / `durationMs` / `statusCode`, `-` prefix descending, default `-createdAt`, unrecorded values last) |
| `client.log.requestLogs.retrieve` | Read one request-log detail with redacted bodies; trace/request ids are resolved through `list` first |
| `client.log.requestLogs.statusSummary.retrieve` | Server-side aggregate across all matching rows: total, per-class counts, unclassified count, and duration metrics (count / avg / max / p95) |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.observability`).

## Integration Rules

- Every projected field maps to a field the owning module returns; timestamps are converted from the wire epoch-seconds form and nothing is synthesized.
- Filters are validated against the published contract (status must be an exact `100..599` code, page size at most 200, `from` not later than `to`) before the call.
- Status-class counts and duration metrics come from the server aggregate; if the aggregate call fails the page labels its fallback explicitly instead of presenting it as a total.
- Duration metrics are server-side over the same filter window (count / average / max / p95); missing aggregate data renders an explicit not-available state, never a fabricated zero.
- The page is read-only; it exposes no mutation and writes no request-log data locally.
- Clicking the Time, Status, or Duration header cycles the server-side sort (descending, ascending, default order); the chosen order is sent as structured sort keys and serialized by the service — never applied to a page sample in the browser.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-observability typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-observability test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the
[page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
