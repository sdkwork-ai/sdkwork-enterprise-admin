# Enterprise Admin production edge (nginx)

Operator artifact for the `cloud.production` deployment of
`sdkwork-enterprise-admin` on the `api.birdcoder.com` edge
(`ubuntu@api.birdcoder.com`, public IP `49.233.93.219`).

Files in this directory are the exact sources installed on the server:

| Repository path | Installed path |
| --- | --- |
| `deployments/nginx/enterprise-admin.conf` | `/etc/nginx/conf.d/enterprise-admin.conf` |
| `deployments/nginx/00-sdkwork-enterprise-admin-adaptive.conf` | `/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` |

Host-shared snippet dependency (not owned by this repository, already present
on the edge and preserved by deployments):
`/etc/nginx/snippets/wechat-mp-verify.conf` serves `MP_verify_*.txt` from
`/var/www/wechat-mp-verify/`. The enterprise-admin vhosts include it on both
HTTP and HTTPS so WeChat Official Account domain verification continues to
work while plain HTTP redirects to HTTPS.

## Release being served

- Built locally with `pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com`
  and `pnpm build:h5:prod:cloud -- --oem-domain birdcoder.com`
  (`cloud.production`, outDir `apps/sdkwork-enterprise-admin-{pc,h5}/dist/cloud/prod/`).
- Installed roots: `/usr/share/sdkwork/enterprise-admin/web/pc/` and
  `/usr/share/sdkwork/enterprise-admin/web/h5/`; previous bundles are retained
  under `web/{pc,h5}.legacy/assets/` and a full pre-deploy backup under
  `/usr/share/sdkwork/enterprise-admin/backups/<timestamp>/`.
- The bundles are the release-enabled `birdcoder` OEM binding
  (`etc/oem/birdcoder/oem.json`, `release.enabled=true` with its own
  deploy-application anchors); both materialize
  `https://api.birdcoder.com` as the SDK base URL (`runtime-env.json`:
  `deploymentProfile=cloud`, `browserOriginMode=cross-origin`,
  `SDKWORK_OEM=birdcoder`,
  `SDKWORK_OEM_BINDING_SHA256=8e53daff50dcc8bf3c9ce3f985c65e9f743f610d87840a01b7066faaf269367b`).
  The browser calls the `api.birdcoder.com` gateway cross-origin; gateway
  CORS reflects the `admin.*`/`h5.*` origins.

## Deployment record — 2027-01-02 birdcoder.com (`api.birdcoder.com` edge)

Rebuilt from `main` (`eb8f5d0`, including the nginx HTTP→HTTPS redirect
commit `2a5d4c9`) with
`SDKWORK_OEM_DOMAIN=birdcoder.com pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com`
and the matching H5 build (`cloud.production`, API origin
`https://api.birdcoder.com`). Pre-build gates passed:
`oem-build-context.mjs --oem-domain birdcoder.com --check`,
`pnpm check:oem`, `pnpm check:oem:release`, `pnpm check:client-env`
(PC anchor `390901993998127104`, H5 anchor `390901995227058176`). The
52-file `birdcoder.com` OEM materialization was committed and pushed as
`eb8f5d0` before the remote install. Deployed to
`ubuntu@api.birdcoder.com` (stamp `20270102T074301Z`, pre-deploy backup
of bundles + nginx at `/usr/share/sdkwork/enterprise-admin/backups/20270102T074301Z/`,
previous chunks retained under `web/{pc,h5}.legacy/assets/`): PC entry
`assets/index-DXeZGtTa.js` (462 files), H5 entry
`assets/index-gXqTLlJO.js` (38 files). The nginx site, HTTP-level
adaptive map, and all snippets were installed byte-identical to this
directory (`enterprise-admin.conf` md5 `b55ac2b5cc9b65601c5e576f6cce5f90`),
`nginx -t` passed (pre-existing `variables_hash` warning only), and
nginx reloaded `active`; `sdkwork-api-cloud-gateway` was not touched
(container `e0318687…`, image `0.1.348`,
`StartedAt 2027-01-02T07:31:53.912200364Z` unchanged before/after).
Verified server-side across all eight `admin.*`/`h5.*` hosts:
`http://` returns `301` → `https://<host><URI>` preserving path/query;
ACME and WeChat verification paths stay unredirected; `https://` returns
`200`; admin desktop/iPad→PC, mobile/`Sec-CH-UA-Mobile: ?1`→H5, `h5.*`
any UA→H5; SPA deep links, `/healthz`, `/readyz`, `/runtime-env.json`,
entry assets, brand logo, gzip, CSP/HSTS/security headers, immutable
asset cache, legacy chunks, CORS preflight, and PC/H5 bootstrap-token
auth audience probes (`40101`/`40004`, no `40103`) all passed. Existing
Let's Encrypt wildcard certificates for all four bases remain valid to
2027-03-14; no issuance needed. Public DNS notes: `admin.sdkwork.com`
still CNAMEs to `console.noaper.com` → `49.233.195.66` and needs
`A 49.233.93.219`; `sdkwork.cn` names resolve here but public requests
currently receive Tencent/DNSPod webblock (302)/HTTPS reset while
server-side `--resolve` serving is verified. Evidence:
`docs/engineering/reviews/REVIEW-20270102-enterprise-admin-birdcoder-cloud-deployment.md`.

## Deployment record — 2026-12-31 birdcoder.com (`api.birdcoder.com` edge)

Rebuilt from `main` (`f477972`) with
`pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com` and
`pnpm build:h5:prod:cloud -- --oem-domain birdcoder.com`
(`cloud.production`, API origin `https://api.birdcoder.com`), deployed to
`ubuntu@api.birdcoder.com` (stamp `20261231T055121Z`, backup under
`/usr/share/sdkwork/enterprise-admin/backups/20261231T055121Z/`, previous chunks
retained in `web/{pc,h5}.legacy/assets/`). The nginx files in this directory
were byte-identical to the installed edge (md5 verified), so no reload was
needed; `sdkwork-api-cloud-gateway` was not touched. Two upstream type fixes
were required and pushed first: `sdkwork-iam@34029020` (precise phone-binding
runtime port inputs) and `sdkwork-membership@afa193b` (regex-group guard).
Verified: all eight `admin.*`/`h5.*` hosts return 200 over HTTP and HTTPS,
Adaptive Web dispatch (desktop/iPad → PC, mobile → H5) and `h5.*` H5-forced
routing behave, wildcard certificates valid to 2027-03-14. Canonical carriers
remain the catalog-default (`sdkwork`) materialization.

## Deployment record — 2026-12-30 birdcoder.com (`api.birdcoder.com` edge)

Rebuilt from `main` (`b7db8ce`) with
`pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com` and
`pnpm build:h5:prod:cloud -- --oem-domain birdcoder.com`
(`cloud.production`, API origin `https://api.birdcoder.com`, binding SHA-256
`8e53daff50dcc8bf3c9ce3f985c65e9f743f610d87840a01b7066faaf269367b`), deployed to
`ubuntu@api.birdcoder.com` (stamp `20261229T195520Z`, backup under
`/usr/share/sdkwork/enterprise-admin/backups/20261229T195520Z/`, previous chunks
retained in `web/{pc,h5}.legacy/assets/`). The nginx files above were synced
from this directory (including the `security-headers.conf` CSP/HSTS baseline),
`nginx -t` passed, and the edge was reloaded; `sdkwork-api-cloud-gateway` was
not touched (its audience allow-list already contains the birdcoder PC/H5
deploy-application anchors). Verified on the server: all eight `admin.*`/`h5.*`
hosts return 200 over both HTTP and HTTPS, desktop/iPad User-Agents get the PC
bundle and mobile User-Agents the H5 bundle on `admin.*`, `h5.*` always serves
H5, unknown `/assets/` files return 404, legacy chunks still resolve, and each
host presents its wildcard certificate (valid to 2027-03-14). After the build
the canonical carriers were restored to the catalog-default (`sdkwork`)
materialization; the deployed bundles remain the birdcoder.com build above.

## Host / surface contract

| Hosts | Surface |
| --- | --- |
| `admin.birdcoder.com`, `admin.sdkwork.com`, `admin.birdcoder.cn`, `admin.sdkwork.cn` | PC entry points with Adaptive Web device dispatch: desktop/other → PC bundle, mobile → H5 bundle, iPad → PC (`NGINX_SPEC.md` §7.1) |
| `h5.birdcoder.com`, `h5.sdkwork.com`, `h5.birdcoder.cn`, `h5.sdkwork.cn` | Always the H5 bundle, any User-Agent |

Plain HTTP (:80) permanently redirects (`301`, host and URI preserved) to
HTTPS on every name; only the ACME HTTP-01 webroot
(`/.well-known/acme-challenge/`) and the shared WeChat verification files
(`/MP_verify_*`) are served without redirect. Bundles and Adaptive Web
dispatch are served on HTTPS (:443) only. HTTPS responses carry HSTS plus the
CSP/nosniff/referrer/permissions headers from
`snippets/sdkwork-enterprise-admin/security-headers.conf` (SECURITY_SPEC.md §4).

## Certificates

Path contract (`NGINX_SPEC.md` §3, `CERTIFICATE_SPEC.md` §2): `birdcoder.com`,
`sdkwork.com`, `birdcoder.cn` and `sdkwork.cn` use the canonical
coverage-key inventory `/etc/sdkwork/certs/<coverage-key>/{fullchain,privkey}.pem`.

| Cert name | Covers | State (verified 2027-01-02) |
| --- | --- | --- |
| `birdcoder.com` (coverage key) | `admin`+`h5.birdcoder.com` (and `api`) | Let's Encrypt wildcard `*.birdcoder.com` via DNS-01/DNSPod, host-worker renewed, valid to 2027-03-14 06:35:57 UTC; the same certificate serves every `*.birdcoder.com` vhost on this edge (`CERTIFICATE_SPEC.md` §3.5). |
| `birdcoder.cn` (coverage key) | `admin`+`h5.birdcoder.cn` | Let's Encrypt wildcard `*.birdcoder.cn` via DNS-01/DNSPod, host-worker renewed, valid to 2027-03-14 07:17:05 UTC; the same certificate serves every `*.birdcoder.cn` vhost on this edge (`CERTIFICATE_SPEC.md` §3.5). |
| `sdkwork.com` (coverage key) | `admin`+`h5.sdkwork.com` | Let's Encrypt wildcard `*.sdkwork.com` via DNS-01/DNSPod, host-worker renewed, valid to 2027-03-14 06:56:54 UTC; the same certificate serves every `*.sdkwork.com` vhost on this edge (`CERTIFICATE_SPEC.md` §3.5). `admin.sdkwork.com` public DNS still points at another host (see step 1), so external browsers reach that host's edge, not this one. |
| `sdkwork.cn` (coverage key) | `admin`+`h5.sdkwork.cn` | Let's Encrypt wildcard `*.sdkwork.cn` via DNS-01/DNSPod, host-worker renewed, valid to 2027-03-14 07:40:05 UTC; the same certificate serves every `*.sdkwork.cn` vhost on this edge (`CERTIFICATE_SPEC.md` §3.5). Public requests currently receive Tencent/DNSPod webblock (302)/HTTPS reset; server-side `--resolve` serving is verified working. |

Wildcard certificates exist on this host for both `.com` base domains and
for `birdcoder.cn` and `sdkwork.cn`, and renew through the host worker
(`sdkwork-certificate-renew@<key>.timer`, `CERTIFICATE_SPEC.md` §6.8).

### Manual step 1 — fix DNS so HTTP-01 can complete

Point these records **directly** at this server's public IP `49.233.93.219`
(A records, CDN/proxy bypassed):

```text
admin.sdkwork.com   A  49.233.93.219   (currently 49.233.195.66 — another host)
```

Already correct: `admin.birdcoder.com`, `h5.birdcoder.com`, `h5.sdkwork.com`,
`admin.birdcoder.cn`, `h5.birdcoder.cn`, `admin.sdkwork.cn`, `h5.sdkwork.cn`
→ `49.233.93.219` (verified via recursive DNS, 2027-01-02).
`admin.sdkwork.com` still resolves to `console.noaper.com` →
`49.233.195.66` (old host); replace the CNAME with `A 49.233.93.219`.
Public requests for the `sdkwork.cn` names currently hit a
Tencent/DNSPod webblock redirect/reset at the provider edge even though
DNS resolves to this host and the host vhosts pass server-side
`--resolve` verification; follow up with the provider/ICP side if those
public hosts must be reachable.

### Manual step 2 — issue the remaining Let's Encrypt certificates

Done. `admin`+`h5.sdkwork.cn` need no per-app certificate: the shared
`*.sdkwork.cn` wildcard (coverage key `sdkwork.cn`) was issued 2026-12-14
through the host worker via DNS-01/DNSPod (`CERTIFICATE_SPEC.md` §5.2/§6.8),
the vhost blocks above point at `/etc/sdkwork/certs/sdkwork.cn/`, and the
retired self-signed pair was archived under `/etc/sdkwork/certs/_legacy/`.

### Manual step 3 (optional) — wildcard certificates via DNS-01

Done for both `.com` bases, for `birdcoder.cn` and for `sdkwork.cn`
through the host worker (lego, not certbot — see
`CERTIFICATE_SPEC.md` §5.2/§6.8); never issue a second per-application
wildcard for a base that already has a coverage-key certificate (§3.5).
On a host without the worker, install a DNS plugin for your provider
first (none is installed; only `nginx`/`webroot`/`standalone` exist),
e.g. `certbot-dns-tencentcloud` for Tencent Cloud DNSPod, and publish
the issued pair under the canonical coverage-key directory
`/etc/sdkwork/certs/<coverage-key>/` through the host worker
(`CERTIFICATE_SPEC.md` §6.8), pointing the vhost blocks at that
coverage key (one nginx change, then reload):

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## Verify

```bash
# from anywhere (public DNS path):
curl -sI https://admin.birdcoder.com/        # PC bundle (desktop)
curl -sI https://h5.birdcoder.com/           # H5 bundle
curl -sI http://admin.birdcoder.cn/          # 301 -> https://admin.birdcoder.cn/

# on the server (bypassing public DNS):
curl -sk --resolve admin.birdcoder.com:443:127.0.0.1 https://admin.birdcoder.com/runtime-env.json
curl -sk --resolve admin.birdcoder.com:443:127.0.0.1 https://admin.birdcoder.com/healthz

# presented certificate per hostname:
echo | openssl s_client -connect 127.0.0.1:443 -servername admin.birdcoder.com 2>/dev/null \
  | openssl x509 -noout -issuer -enddate -ext subjectAltName
```

## Rollback

```bash
TS=<deploy-timestamp>
sudo mv /etc/nginx/conf.d/enterprise-admin.conf /etc/nginx/conf.d/enterprise-admin.conf.retired-$TS
sudo mv /etc/nginx/conf.d/admin.birdcoder.com.conf.retired-<deploy-timestamp> \
  /etc/nginx/conf.d/admin.birdcoder.com.conf
sudo rsync -a --delete /usr/share/sdkwork/enterprise-admin/backups/$TS/web-pc/ \
  /usr/share/sdkwork/enterprise-admin/web/pc/
sudo rsync -a --delete /usr/share/sdkwork/enterprise-admin/backups/$TS/web-h5/ \
  /usr/share/sdkwork/enterprise-admin/web/h5/
sudo nginx -t && sudo systemctl reload nginx
```

Note: the restored retired edge serves the previous standalone same-origin
bundle on `admin.birdcoder.com` only (self-signed single-name certificate at
`/etc/sdkwork/certs/letsencrypt/admin-birdcoder-com/`).
