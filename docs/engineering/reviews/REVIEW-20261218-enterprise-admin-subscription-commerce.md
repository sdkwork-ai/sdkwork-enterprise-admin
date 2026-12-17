# REVIEW-20261218: Enterprise subscription commerce (points top-up and coupon redemption)

- Status: implemented and locally verified (services, UI, i18n, typecheck, production build).
- Scope: `/subscription` (`TeamSubscriptionPage`) in the Enterprise Admin PC console. The owned
  backend capabilities are unchanged: sdkwork-order owns recharge orders and coupon redemption;
  sdkwork-membership owns the membership-points balance and the team subscription.
- Reference: `sdkwork-cloudrouter` Token Plan (`CloudRouterTokenPlanCommerceModal.tsx` and
  `CloudRouterTokenPlanSurface.tsx`) which composes `SdkworkOrderCheckoutDialog`,
  `SdkworkPointsRechargeDialog` and `SdkworkCouponRedemptionDialog` from the shared order
  packages.

## What changed

### 1. Shared order services through the console's generated client

`packages/sdkwork-enterprise-admin-pc-admin-subscription/src/checkout.ts` adds
`createEnterpriseAdminSubscriptionCommerce(orderClient, readSessionTokens)`. From one
`createSdkworkOrderAppService({ appClient: orderClient })` it builds:

- membership checkout (`createSdkworkMembershipCheckoutService`) — already used for team
  purchase/add-seats;
- membership-points recharge (`createSdkworkPointsRechargeService`) — the `points_recharge` →
  `points` variant, **not** the Token Bank compute-credit variant;
- coupon redemption (`createSdkworkCouponRechargeService`).

`enterpriseAdminRuntime.ts` creates this composition from the existing injected
`@sdkwork/order-app-sdk` client + `sessionTokenManager` tokens, and passes the two services plus a
live points-balance reader to `TeamSubscriptionPage`. The balance reader calls the generated
membership app `memberships.points.balance.retrieve`; a failed read leaves the balance as `--`
while the actions remain usable. No new HTTP endpoint, raw fetch, manual auth header, DTO fork,
local persistence or mock is used in production.

### 2. Purchase, points top-up and coupon redemption are all Modal dialogs

- `components/TeamSurfaceCheckoutModal.tsx` is now a thin adapter over the shared
  `@sdkwork/order-pc-checkout` `SdkworkOrderCheckoutDialog` — the same domain-neutral Modal
  Cloud Router uses (title, selected-item summary, secure-payment card, QR image, expiry
  countdown, status polling, retry and completed state). The former hand-written Drawer and its
  QR/polling code are removed, as are the no-longer-used `qrcode`/`@types/qrcode` dependencies.
- `components/SubscriptionCommerceDialogs.tsx` mounts the shared
  `SdkworkPointsRechargeDialog` and `SdkworkCouponRedemptionDialog` (both built on the shared ui
  `Modal`), with the full console copy. The points dialog keeps Cloud Router's package tiles +
  custom amount, agreement acceptance, QR payment, countdown, retry and the `onCompleted`
  callback. The coupon dialog keeps code/city entry, failure-kind copy and the points / cash /
  Token Bank / subscription result presentation.
- The three shared dialogs bind their semantic `--sdk-color-*` tokens to the console's
  `--ea-*` theme in `apps/sdkwork-enterprise-admin-pc/src/styles.css` (including the points
  dialog's hard-coded dark surfaces/primary button), so all three Modals follow light/dark mode
  instead of mixing one dark dialog into the console theme.

### 3. Subscription page entry points and refresh behavior

`TeamSubscriptionPage` adds a right-aligned header action group:

- live points balance chip (`memberships.points.balance.retrieve`);
- primary **积分充值** button → shared points recharge Modal;
- **优惠兑换** button → shared coupon redemption Modal.

The buttons only appear when their injected service is available; the page still renders
without commerce services (the existing unit-test setup and an unconfigured console). After a
completed recharge or coupon redemption the points balance is re-read. When a coupon returns
`benefitKind: 'subscription'` the page bumps a `refreshToken` passed to the shared team surface,
which silently re-reads the organization overview/packages (new optional `refreshToken` prop on
`SdkworkTeamSubscriptionSurface`, no behavior change for existing hosts). Both completion paths
therefore update live data without a browser reload.

The page copy lives in new `i18n/{zh-CN,en-US}/enterprise/subscription/commerce.ts` bundles with
key/placeholder parity tested; all recharge custom-amount and coupon failure-kind copy is
localized (Cloud Router's caller does not cover all of these keys).

### 4. Workspace / dependency wiring

- Added `@sdkwork/order-pc-checkout` and `@sdkwork/order-pc-recharge` to the admin-subscription
  package dependencies and to `pnpm-workspace.yaml`, with the lockfile updated by pnpm 11
  (workspace package additions only; pnpm 12's automatic config migration was reverted).
- The enterprise-admin PC `tsconfig.json` now pins the `react`, `react/jsx-runtime` and
  `react-dom` type paths to the app's own `@types` copies. Adding workspace packages caused
  pnpm to resolve the external shared `@sdkwork/ui-pc-react` source against a second React type
  install (`19.2.14` vs `19.3.3` / csstype `3.2.3` vs `3.2.4`), which broke `tsc` in
  `sdkwork-promotion-pc-coupon/src/coupon-appearance.ts` with incompatible `CSSProperties`.
  Pinning the type module names at the app boundary resolves all three diagnostics without
  editing another repository's source.

## Verification

| Command | Result |
| --- | --- |
| `vitest run packages/sdkwork-enterprise-admin-pc-admin-subscription/tests/teamSubscriptionPages.ui.test.tsx packages/.../teamSubscriptionPort.ui.test.tsx packages/.../teamCommerceService.ui.test.tsx` | 3 files, 14 tests pass |
| `node --test tests/teamSubscriptionService.test.mjs tests/teamSubscriptionI18n.test.mjs` | 12 pass (incl. commerce key parity) |
| `tsc -p apps/sdkwork-enterprise-admin-pc/tsconfig.json --noEmit` (via `node node_modules/typescript/bin/tsc`) | exit 0 |
| `build-browser-client --app-root . --environment dev --deployment-profile cloud --oem-domain sdkwork.com` | PASS (typecheck + Vite build) |
| built asset inspection | CSS contains `.sdkwork-order-checkout-dialog`, `.sdkwork-points-recharge-dialog`, `.sdkwork-coupon-redemption` and the `html .sdkwork-*` theme overrides; the TeamSubscriptionPage chunk contains all three dialogs |

New UI coverage: purchase uses `.sdkwork-order-checkout-dialog` and no `.ea-drawer`; points
balance displays the live value; 积分充值 opens `.sdkwork-points-recharge-dialog` and calls
`listPackages`; 优惠兑换 opens `.sdkwork-coupon-redemption`, submits the actual entered code and
refreshes the balance; a subscription-benefit coupon refreshes the team overview; commerce copy
keys/placeholders match across zh-CN/en-US.

## Residual risks

- No live membership/order API smoke in this environment; the shared order-service implementations
  already own the backend calls and are covered by their own module tests. The console flow is
  verified with generated-SDK-compatible service fakes and the production build.
- The points balance is the signed-in member's membership-points account, matching Cloud Router's
  membership-points catalog. It is not the Token Bank compute-credit balance; the team plan's
  seat points are a separate ledger.
- Coupon redemption can credit cash or Token Bank as well as points; the subscription page only
  displays the membership-points balance, and the dialog itself reports the actual grant kind.
- The shared order dialogs are now pinned to the console's `--ea-*` theme via global CSS loaded
  only by this console; another host keeps the shared libraries' own default theme.
