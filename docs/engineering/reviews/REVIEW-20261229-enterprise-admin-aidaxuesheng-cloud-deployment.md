# Enterprise Admin aidaxuesheng cloud.production deployment evidence

- Date: 2026-12-29 (Asia/Shanghai)
- Application: `sdkwork-enterprise-admin`
- OEM domain: `aidaxuesheng.com` (binding key `aidaxuesheng`, release-enabled)
- Deployment profile: `cloud.production`
- Target: `ubuntu@api.aidaxuesheng.com` (`43.142.122.230`)
- Source commit: `aca6266` on `main`, pushed to `origin/main` before the final
  production build
- Explicit scope boundary: `sdkwork-api-cloud-gateway` was not deployed,
  restarted, or reconfigured. Its vhost and certificate references on the host
  were left untouched.

## 1. Source and dependency synchronization

All `sdkwork-space` child repositories were fetched against `origin/main`.
At the time of the audit, every child was already at its `origin/main` head
except:

- `sdkwork-cloudrouter`: fast-forwarded 2 commits to `715c67e88`.
- `sdkwork-enterprise-admin`: preserved the existing uncommitted worktree as
  local commits, merged `origin/main` (`c1752e9`), reconciled the application
  center to the latest payment-domain contract, aligned IAM/Plugins services
  with the pulled generated SDK contracts, restored the browser bundle gate,
  materialized the aidaxuesheng profiles, and pushed
  `c1752e9..aca6266` to `origin/main`.
- `sdkwork-space` parent repository: synchronized the tracked submodule
  pointers, merged the 92-commit remote update, and pushed
  `12bbb1b..af29673` to `origin/main`.

`sdkwork-daxuedazi` retained its pre-existing nested plugin gitlink worktree
state; it was not modified and is not a release dependency of this surface.

## 2. Verification before packaging

The following targeted gates ran on the synchronized sources:

| Command | Result |
| --- | --- |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm workflow:materialize-client-env` | pass — 10 topology profiles, 40 client profiles, 40 public-token checks |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:client-env` | pass |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:oem` | pass — 3 bindings |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:oem:release` | pass — all release-enabled bindings materialized |
| `pnpm check:oem-branding` | pass — aidaxuesheng logo present |
| `node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain aidaxuesheng.com --check` | pass — 10 topology profiles, 40 client carriers, 40 surface configs |
| `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` | pass — own=0 (25 projects; federated external diagnostics remain owned by siblings) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` | pass — own=0 (5 projects; federated external diagnostics remain owned by siblings) |
| `pnpm --dir apps/sdkwork-enterprise-admin-h5 test` | pass — 96/96 |
| Plugins service tests with the test-only `.js`→`.ts` resolution hook | pass — 23/23 |
| IAM organization service Node tests with the test-only resolution hook | pass — 111/111 |

The full repository `pnpm check` was not used as a release blocker because the
latest pulled workspace still exposes unrelated sibling diagnostics:
the mini-program root TypeScript check reports errors inside
`sdkwork-appbase` sources, and Flutter analysis reports warnings in the
upstream Flutter shell. The PC/H5 roots affected by this deployment passed
their own strict typechecks. The test-only hook was needed because
`sdkwork-utils` exports TypeScript source that imports `.js` specifiers; bare
Node test resolution cannot map those specifiers to sibling `.ts` files. It was
not written to the repository.

## 3. Production build

Final build commands were executed from clean, pushed `main`:

```bash
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud --oem-domain aidaxuesheng.com
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud --oem-domain aidaxuesheng.com
```

Outputs:

- PC: `apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/`
  - PASS `[admin-dense]`: 5 initial assets, JS 89.1 KiB gzip, CSS 17.7 KiB
    gzip, largest initial chunk 67.3 KiB gzip, 89 lazy chunks, 97
    precompressed payloads.
- H5: `apps/sdkwork-enterprise-admin-h5/dist/cloud/prod/`
  - PASS `[web-mobile]`: 7 initial assets, JS 103.0 KiB gzip, CSS 2.6 KiB
    gzip, largest initial chunk 67.2 KiB gzip, 5 lazy chunks, 12
    precompressed payloads.
- Both outputs have verified `.gz`/`.br` sidecars and zero `.map` files.
- Both `runtime-env.json` files declare:
  `deploymentProfile=cloud`, `environment=production`,
  `profileId=cloud.production`, `browserOriginMode=cross-origin`,
  `appApiBaseUrl=https://api.aidaxuesheng.com`,
  `backendApiBaseUrl=https://api.aidaxuesheng.com`,
  `driveAppApiBaseUrl=https://api.aidaxuesheng.com`,
  `appbaseAppApiBaseUrl=https://api.aidaxuesheng.com`,
  `SDKWORK_OEM=aidaxuesheng`, `SDKWORK_BRAND_NAME=AI学伴`, and
  `SDKWORK_OEM_BINDING_SHA256=31e9762d1e950db65885b5c5a9250948dd4e628a2d22be70c53b765edddec7ce`.

The repository-local `tools/audit-web-app-bundle-budget.mjs` is used by the
build gate because the pulled `sdkwork-specs` checkout does not publish the
previously referenced shared helper and the upstream import depths were
invalid.

## 4. Remote installation

Deployment stamp: `20261228T171547Z` (2026-12-29 01:15 CST).

- Static roots:
  - `/usr/share/sdkwork/enterprise-admin/web/pc/` — 305 files.
  - `/usr/share/sdkwork/enterprise-admin/web/h5/` — 39 files.
- Nginx live files installed from repository sources:
  - `/etc/nginx/conf.d/enterprise-admin.conf`
  - `/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf`
  - `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf`
  - `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf`
  - `/etc/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf`
  - `/etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf`
  - `/etc/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf`
- Pre-change nginx inventory backup:
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261228T171547Z/`.
  No previous enterprise-admin static roots existed on the host.
- `sudo nginx -t` succeeded; `sudo systemctl reload nginx` completed;
  `systemctl is-active nginx` returned `active`.
- Existing `/etc/nginx/conf.d/api-aidaxuesheng.conf` was not modified, and no
  gateway service or container was started.

## 5. Remote regression verification

Remote host checks used `curl --resolve ...:127.0.0.1` so DNS was not required:

| Check | Result |
| --- | --- |
| `http://admin.aidaxuesheng.com/` | `200` |
| `https://admin.aidaxuesheng.com/` | `200` |
| `http://h5.aidaxuesheng.com/` | `200` |
| `https://h5.aidaxuesheng.com/` | `200` |
| `admin` desktop User-Agent | PC bundle (`<title>企业管理控制台</title>`) |
| `admin` mobile User-Agent | H5 bundle (`<title>Enterprise Admin</title>`) |
| `admin` iPad User-Agent | PC bundle |
| `admin` `Sec-CH-UA-Mobile: ?1` | H5 bundle |
| `h5` host with desktop User-Agent | H5 bundle |
| PC/H5 SPA deep links | served by the selected SPA root |
| `/healthz`, `/readyz` on both hosts | `200` |
| All PC/H5 entry JS, CSS and `/brand/logo.png` assets | `200` over HTTP and HTTPS |
| Both `runtime-env.json` documents | cloud.production, cross-origin, API `https://api.aidaxuesheng.com`, OEM `aidaxuesheng` |
| TLS SNI for `admin`, `h5`, `api` | Let's Encrypt `*.aidaxuesheng.com`, issuer `YE2`, valid to `2027-03-28 14:25:51 GMT` |
| Certificate inventory | generation `20261228T152424Z-af70fba4`, fingerprint `af70fba4762f5214d1716c54bd9a0c2307539ce3bc32c510ab98632c1f15f722` |
| Certificate renewal | `sdkwork-certificate-renew@aidaxuesheng.com.timer` present |
| Security headers | CSP (including `api.aidaxuesheng.com`/`api.sdkwork.com`/`api.birdcoder.com` connect-src), HSTS, nosniff, Referrer-Policy, Permissions-Policy |
| Compression | `Content-Encoding: gzip` verified on a large JS asset |

The API hostname route is intentionally unchanged. Its ability to complete
login and business API calls depends on the separately operated
`sdkwork-api-cloud-gateway`; this deployment was explicitly prohibited from
deploying or starting that gateway.

## 6. Manual DNS / DNS provider values

DNS is intentionally left to the operator. The target values are:

```text
admin.aidaxuesheng.com   A    43.142.122.230
h5.aidaxuesheng.com      A    43.142.122.230
api.aidaxuesheng.com     A    43.142.122.230   ; existing, verify unchanged
aidaxuesheng.com         CAA  0 issue "letsencrypt.org"  ; if the zone uses CAA
```

DNSPod-style equivalent:

| Host | Type | Value |
| --- | --- | --- |
| `admin` | `A` | `43.142.122.230` |
| `h5` | `A` | `43.142.122.230` |
| `api` | `A` | `43.142.122.230` |
| `@` | `CAA` | `0 issue "letsencrypt.org"` |

No new certificate or `_acme-challenge` TXT record is required for this
deployment: the existing Let's Encrypt wildcard covers every one-label
`*.aidaxuesheng.com` host used above. Do not create a separate wildcard `A`
record unless the operator intentionally wants wildcard DNS.
