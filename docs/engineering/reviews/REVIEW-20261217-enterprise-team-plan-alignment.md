# REVIEW-20261217: Enterprise team subscription aligned with the Cloud Router package design

- Status: implemented (local verification passed; live membership/order API smoke not run)
- Date: `2026-12-17`
- Scope: enterprise-admin PC `subscription` and `seats` pages, console composition, and
  `@sdkwork/enterprise-admin-pc-admin-subscription`; plus the `./team` subpath export on
  `@sdkwork/membership-pc-subscription`.

## Background

The previous round replaced the IAM application-order subscription with the Token Plan team
subscription, but it kept a console-native flat package list and a bespoke purchase dialog.
Cloud Router's Token Plan team page is built from the shared
`@sdkwork/membership-pc-subscription` team surface, which renders the real package-group design:
continuous monthly / quarterly / annual and single-month tabs, plan tiers, per-seat price,
included membership points and the seat stepper. The two surfaces used different package reads
and a different presentation, so the enterprise console was not aligned with the Cloud Router
subscription design or its order/payment flow.

## Decision

`TeamSubscriptionPage` now mounts the shared **`SdkworkTeamSubscriptionSurface`** and
`SdkworkTeamSurfaceProvider` from `@sdkwork/membership-pc-subscription/team`, the same
components Cloud Router's Token Plan page uses. The console supplies a
`SdkworkTeamSubscriptionPort` built from the console's generated membership app SDK and the
same order-owned membership checkout:

| Concern | Shared surface consumes | Console implementation |
| --- | --- | --- |
| subscription overview | `port.getOverview()` | membership `teamSubscription.retrieve` |
| seat ledger | `port.listSeatAssignments()` / assign / revoke / policy / reconcile / allocate | membership `teamSeats.*` |
| package catalog | `port.listPackages()` and `port.listPackageGroups()` | `packages.list` and `packageGroups.list` with `audience=team`, `category=token` |
| roster | `port.listRosterPage()` | IAM `organizationMemberships.roster.list` (membership kind preserved) |
| organization | `port.listOwnMemberships()` and checkout | the verified session organization only, `isCurrent` already true |
| checkout | `port.startCheckout()` / `getCheckoutStatus()` | the same shared order-service membership checkout (`memberships.orders.create`, `orders.paymentSuccess.retrieve`) Cloud Router uses |

The enterprise is already determined by the verified `ORGANIZATION` session. The port's
`listOwnMemberships` returns exactly one organization entry, so the shared purchase flow takes
its single-organization path and never opens the organization picker; `bindOrganization` and
`switchOrganization` reject any other organization.

The seats page no longer has its own package list or purchase dialog: subscribe and add-seats
navigate to the subscription page, and the seat page focuses on the membership-owned seat
operations. This keeps one purchase surface whose packages, cycles, prices and checkout are the
Cloud Router design.

## Implementation

- `sdkwork-membership-pc-subscription/package.json`: added the additive `./team` subpath export
  so hosts can mount the team surface without pulling the personal catalog.
- Console `pnpm-workspace.yaml` / package dependencies: linked the membership and promotion
  workspace packages required by the shared package, added `react-i18next`/`i18next` catalog
  entries, and added the shared package to the app and subscription feature package.
- `teamSubscriptionPort.ts`: adapts the membership app SDK service to
  `SdkworkTeamSubscriptionPort`; maps package groups/packages to the shared data types;
  exposes one session organization; guards errors with `normalizeSdkworkTeamError`.
- `TeamSubscriptionPage.tsx`: mounts the shared team surface with the console's checkout
  modal, the shared-surface zh-CN/en-US copy and a notice sink.
- `TeamSurfaceCheckoutModal.tsx`: presents the already-created payment (QR / cashier link),
  polls `getCheckoutStatus`, and reports completion back to the shared surface. Order creation
  stays inside the shared surface through the port, exactly as on Cloud Router.
- `TeamSeatsPage.tsx`: removed the old flat package/payment dialog; subscribe/add seats now
  opens the subscription page.
- `src/styles.css`: imports `@sdkwork/ui-pc-react/styles.css` and adds `@source` for the shared
  team surface and shared UI source so the shared Tailwind classes and variables are
  available in the console.
- Subscription layout: the shared `SdkworkTeamPlanCards` grid is four plan columns per row
  (`md:grid-cols-4`, data attribute `data-team-plan-grid`), and the billing-cycle tabs plus the
  audience tabs are single-row (`flex-nowrap` with horizontal overflow) so a row is never
  wrapped early. The same four-column grid is used by the Cloud Router team page and the admin
  organization subscription grant dialog.
- New zh-CN/en-US `teamSurface.ts` copy bundles: extracted from Cloud Router's
  `consoleTokenPlanTeamMessages` plus the shared surface defaults for keys Cloud Router has not
  translated yet (quarterly/single-month labels, checkout-organization copy, pagination).

## Tests added / updated

| Test | Coverage |
| --- | --- |
| `tests/teamSubscriptionService.test.mjs` | overview, seats, assign/release/policy/reconcile/allocate, team packages, **package-group billing cycles**, checkout payloads |
| `tests/teamSubscriptionPort.ui.test.tsx` | one session organization, package/group mapping, roster mapping, seat operations, purchase/add-seats checkout delegation, bind/switch refusal |
| `tests/teamSubscriptionPages.ui.test.tsx` | shared team surface renders billing-cycle tabs + plan cards + per-seat price + organization header; switching cycle selects the matching package for purchase; add-seats for the current plan; no organization picker; seat page operations and hand-off to the subscription page |
| `tests/teamSubscriptionI18n.test.mjs` | zh/en key + placeholder parity for both the seat copy and the shared-surface copy |

## Verification

| Command | Result |
| --- | --- |
| `node --test tests/teamSubscriptionService.test.mjs tests/teamSubscriptionI18n.test.mjs` (package dir) | 11 pass |
| `vitest run` (package dir) | 10 pass (Port 5, pages 5) |
| `tsc -p apps/sdkwork-enterprise-admin-pc/tsconfig.json --noEmit` | exit 0 (includes the shared team surface and promotion sources imported by it) |
| `node --test tests/repository-contract.test.mjs` | 41 pass |
| `build-browser-client --environment dev --deployment-profile cloud --oem-domain sdkwork.com` | PASS — typecheck + Vite build, bundle includes the shared team surface and shared UI stylesheet |

## Residual risks

- No live membership/order API smoke in this environment; checkout parity is verified by the
  shared service path and generated-SDK-compatible fakes.
- The shared team surface is membership-owned; changing its look or behavior is an owning-module
  change. Console-specific styling contributions are limited to style sources and the checkout
  modal adapter.
- The port exposes the session organization's seat-management capability as the admin role for
  presentation; the membership service remains the authority for seat writes.

## 2026-12-18 layout follow-up

The first layout pass reported the shared package grid was still three columns, the page showed
a duplicate "所属组织 … 重试" strip above the console's own "订阅管理" heading, and the content
was clipped without a scrollbar.

- **Root cause of the stale layout:** the ignored shared package source tree contained an old
  emitted JS/declaration layer (`src/**/*.js`, `*.d.ts`, maps from a previous `tsc` emit).
  Vite resolves `.js` before `.tsx`, so consumers ran the old compiled team surface while only
  the CSS scanner saw the new `.tsx`. All 184 untracked generated files in
  `packages/sdkwork-membership-pc-subscription/src` were removed; the source of truth is now the
  `.tsx`/`.ts` source again. Do not run `tsc` without `--noEmit` inside that package.
- **Plan grid:** the shared team plan grid uses a dedicated
  `.sdkwork-team-plan-grid[data-team-plan-grid]` rule with a higher specificity than Tailwind's
  utilities, plus an inline `--sdkwork-team-plan-columns` value computed from the actual plan
  group count, capped at four. Three plans render as three equal columns on tablet/desktop, four
  as four; a fifth wraps to the next row. On narrow screens it stays one column. The same rule
  lives in the Cloud Router stylesheet so the public team surface and the admin grant dialog
  match.
- **Top strip:** `SdkworkTeamSurfaceRuntime` gained an optional `showOrganizationHeader`
  (default shown). The enterprise console passes `false`, so the shared "所属组织 / 管理员 /
  重试" header is not rendered above the console's own "订阅管理" title; failed-load retry stays
  in the load-error notice.
- **Scrolling:** the subscription page no longer uses `ea-fill-page`. That class makes
  `.ea-content` `overflow: hidden` and expects internally scrolling table panels; the shared
  plan/seat surface has no such child scroll container, so overflowing content was clipped. With
  a normal `ea-page-stack` the console's `.ea-content` (`overflow-y: auto`) scrolls when the
  plan cards or checkout content exceed the viewport.
- **Tests:** `teamSubscriptionPages.ui.test.tsx` now asserts the console heading, absence of the
  shared `data-team-plan-header`, absence of `ea-fill-page`, the four-column-cap grid class and
  the dynamic column count variable. UI tests: 10 pass. Node service/i18n tests: 11 pass.
  Cloudrouter admin grant DOM test: 3 pass.
- **Build check:** rebuilt `cloud.development`; the built CSS contains the dedicated
  `--sdkwork-team-plan-columns` media rule after the Tailwind utilities, and the built
  `TeamSubscriptionPage` chunk passes `showOrganizationHeader: false`.
