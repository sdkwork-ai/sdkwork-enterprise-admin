# REVIEW-20261229: Overview enterprise seat metric uses the membership team seat source

## Symptom

An ORGANIZATION member activated the Token Plan enterprise seat feature, yet the
`overview` homepage reported:

> 数据覆盖说明 — 席位统计不可用：缺少登录租户或企业订单上下文。 企业席位记录

The 企业席位 card showed `—` / 暂不可用.

## Root cause

The console `seats` and `subscription` pages were re-pointed to the
membership-owned Token Plan team subscription on 2026-12-17
(`REVIEW-20261217-enterprise-token-plan-subscription.md`). Activating seats there
creates a `sdkwork-membership` team subscription and seat ledger — there is no
IAM `iam_application_enterprise_order` row.

The `overview` page still derived its seat totals from IAM enterprise orders:
`enterpriseGrants.list` / `publisherEnterpriseOrders.list` first active order →
`iam.enterpriseSeats.list(tenantId, orderId)`. With no IAM enterprise order,
`resolvedOrderId` was `null`, producing the `seatsContextMissing` limitation even
though the organization had purchased seats.

## Fix

- `@sdkwork/enterprise-admin-pc-admin-overview` accepts an optional structural
  `seatOverview` port (`getSeatOverview()`), wired by the composition root to the
  already-composed `teamSubscriptionService` (`membership.teamSeatOverview.retrieve`).
- Seat totals project `seatsUsed` / `seatsPurchased` / `organizationSeatsAvailable`
  with source `membership.teamSeatOverview.retrieve`, so no IAM enterprise order is
  required. Invalid/missing totals fail closed into the `seatsUnavailable`
  limitation instead of fabricating a zero.
- The seat summary model now names the real quantities (`used`, `available`, `total`);
  the legacy IAM path maps `active → used`, `released → available`.
- The legacy IAM `enterpriseSeats.list` derivation remains only when the membership
  seat port is not wired; `seatsContextMissing` now applies only to that fallback.
- The `seatsUnavailable` limitation copy no longer names IAM specifically.

No backend API, OpenAPI or generated SDK changed.

## Evidence

- `packages/sdkwork-enterprise-admin-pc-admin-overview/tests/enterpriseAdminOverviewService.test.mjs`:
  membership overview success, failure, malformed totals, legacy derivation.
- `packages/sdkwork-enterprise-admin-pc-admin-overview/tests/overviewPage.ui.test.tsx`:
  `used / total` metric rendering and limitations.
- Matrix row 1, completeness row 1, package README and component contract updated.
