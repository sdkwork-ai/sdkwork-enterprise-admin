# @sdkwork/enterprise-admin-pc-admin-cloudrouter

Backend-admin CloudRouter seat-consumption capability for the SDKWork Enterprise Admin PC surface.

## Scope

This package projects the independent `sdkwork-cloudrouter` module's generated backend SDK into the
seat consumption panel. It owns no backend, database, route, API contract, credentials, or business
persistence. CloudRouter owns attribution, request facts, token totals, points, and currency costs.

## Public surface

| Export | Contents |
| --- | --- |
| `.` | `createEnterpriseAdminSeatConsumptionService`, parser, typed errors, view models, and `SeatConsumptionPanel` |

The composition root injects `Pick<SdkworkBackendClient['system']['records'], 'summary'>`. The service
queries one exact `seatId`, optionally narrowed by `enterpriseOrderId` and `user`. It never derives
cross-page totals from a paginated request list.

## Behaviour

- Requests expose loading, empty, transport error with retry, validation error, and malformed-response
  states in zh-CN and en-US.
- Integer counters must be non-negative int64 decimal strings; input, cache-read, and output tokens
  must sum to total tokens. Resolved and unresolved seat request counts must sum to request count.
- Points and each currency cost remain decimal strings without floating-point conversion. Costs are
  never summed across currencies.
- Unresolved attribution is displayed explicitly instead of presenting incomplete usage as complete.
- Production code uses no raw HTTP, manually built auth headers, local business storage, mocks, seeded
  records, or silent fallback data.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-cloudrouter typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-cloudrouter test
```
