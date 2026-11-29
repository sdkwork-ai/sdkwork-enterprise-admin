# Request Logs And Observability

- Owning module: `sdkwork-log`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/log-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-observability` (`@sdkwork/enterprise-admin-pc-admin-observability`)
- Console page: `observability`

Request/trace observability: list request logs with filters, and open one log with its redacted request and response bodies.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.log.requestLogs.list` | Request-log list filtered by path prefix, method, exact HTTP status, trace id, request id, API surface, and created-from/created-to bounds |
| `client.log.requestLogs.retrieve` | Read one request-log detail with redacted bodies; trace/request ids are resolved through `list` first |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.observability`).

## Integration Rules

- Every projected field maps to a field the owning module returns; timestamps are converted from the wire epoch-seconds form and nothing is synthesized.
- Filters are validated against the published contract (status must be an exact `100..599` code, page size at most 200, `from` not later than `to`) before the call.
- The page is read-only; it exposes no mutation and writes no request-log data locally.

## Known Owning-Module Gap

`sdkwork-log` publishes no status-class aggregate filter, so the page narrows by exact status code only and the status-class filter applies to the current page. The gap is tracked in section 8.2 of the matrix.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-observability typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-observability test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
