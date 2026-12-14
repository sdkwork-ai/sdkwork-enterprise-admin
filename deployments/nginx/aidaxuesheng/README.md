# Enterprise Admin production edge — aidaxuesheng.com (nginx)

Operator artifact for the `cloud.production` deployment of
`sdkwork-enterprise-admin` on the `api.aidaxuesheng.com` edge
(`ubuntu@api.aidaxuesheng.com`, public IP `43.142.122.230`).

| Repository path | Installed path |
| --- | --- |
| `deployments/nginx/aidaxuesheng/enterprise-admin.conf` | `/etc/nginx/conf.d/enterprise-admin.conf` |
| `deployments/nginx/aidaxuesheng/00-sdkwork-enterprise-admin-adaptive.conf` | `/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf` |
| `deployments/nginx/aidaxuesheng/publish-cert.sh` | `/usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh` (certbot deploy-hook target) |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` |

The map/snippet shapes follow `NGINX_SPEC.md` §7.2 (http-level maps +
`@pc`/`@h5` named locations, no variable includes) and mirror the
`sdkwork-agents` edge already running on this host (`chat.aidaxuesheng.com`),
with enterprise-admin-scoped variable names and install roots. `/healthz`
and `/readyz` answer `200 ok` at the static edge itself: no gateway process
listens on this host (unlike the birdcoder edge's `127.0.0.1:3913` proxy).

## Release being served

- Built locally with `pnpm build:pc:prod:cloud` and `pnpm build:h5:prod:cloud`
  (`cloud.production`, outDir `apps/sdkwork-enterprise-admin-{pc,h5}/dist/cloud/prod/`).
- Installed roots: `/usr/share/sdkwork/enterprise-admin/web/pc/` and
  `/usr/share/sdkwork/enterprise-admin/web/h5/`; previous bundles are retained
  under `web/{pc,h5}.legacy/assets/` and a full pre-deploy backup under
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-<stamp>/`.
- Deployment record 2026-12-14 18:29 CST (stamp `20261214-182945`): fresh
  `cloud.production` builds of current `main` after merging remote
  `ff838f3` (PC entry `assets/index-DWZsLt6-.js`, H5 entry
  `assets/index-DZmeUCf0.js`; 173 PC + 16 H5 web files) deployed to the
  roots above; regression `DEPLOY_AND_REGRESSION_OK` (HTTP+HTTPS 200 on
  both hosts, adaptive dispatch matrix, strict-TLS `/healthz` on
  admin/h5/api). Rollback snapshot:
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261214-182945/`.
  (An intermediate build at stamp `20261214-182723`, before the
  `ff838f3` merge, was immediately superseded by this one.)
- The bundles are the release-enabled `sdkwork` OEM binding
  (`etc/oem/sdkwork/oem.json`); both materialize `https://api.sdkwork.com`
  as the SDK base URL (`runtime-env.json`: `deploymentProfile=cloud`,
  `browserOriginMode=cross-origin`).
- The `aidaxuesheng` OEM binding is still staged (`release.enabled=false`,
  no deploy-application anchors) and therefore cannot build
  (`--oem aidaxuesheng` is refused by `build-browser-client.mjs`). Promoting
  it requires registering the 爱大学生 deploy applications with that brand's
  own operator credentials, writing the returned anchors into
  `etc/oem/aidaxuesheng/oem.json`, and setting `release.enabled=true` —
  never copy anchors from the `sdkwork` binding. After promotion, rebuild
  with `pnpm build:pc:prod:cloud -- --oem aidaxuesheng` (same for H5);
  the bundle then materializes `https://api.aidaxuesheng.com` and the same
  static roots/nginx hosts serve it unchanged. The staged binding's
  `deployBaseUrl`/`iamBaseUrl` now point at the lifecycle gateway hosts
  (`api[-dev|-test|-staging|-demo].aidaxuesheng.com`), matching the
  `sdkwork` binding pattern.

### Strict-OEM promotion status (2026-12-14 recheck, updated 18:27 CST)

A compliant `--oem aidaxuesheng` build (API origin
`https://api.aidaxuesheng.com` from the binding, aidaxuesheng anchors in
the credential-entry bootstrap) is currently **blocked on one manual
prerequisite**, with direct evidence:

- Build refusal: `build-browser-client.mjs --oem aidaxuesheng` →
  `OEM binding aidaxuesheng is staged (release.enabled=false) and cannot
  build; complete registration and set release.enabled=true`.
- Registration gateway prerequisite **now satisfied** (rechecked
  2026-12-14 18:27 CST): `sdkwork-api-cloud-gateway` 0.1.235 runs healthy
  on this host (`127.0.0.1:3913`, `/healthz` `{"status":"ok"}`,
  `/readyz` ready); `https://api.aidaxuesheng.com/healthz` answers through
  nginx; gateway CORS already allows `https://admin.aidaxuesheng.com` and
  `https://h5.aidaxuesheng.com` (verified by OPTIONS preflight) and
  `ALLOWED_HOSTS` includes `api.aidaxuesheng.com`. Anchors can now be
  minted by this gateway once an operator credential is presented.
- Remaining blocker: no operator credential for this brand is available
  to the build host (no `~/.sdkwork/iam-bootstrap/` profile, no bootstrap
  env; the gateway runs with `SEED_ON_START=false`, so no operator user
  is seeded), and credentials/anchors must never be borrowed from
  another OEM. The brand operator must create/supply an operator account
  in the aidaxuesheng IAM (tenant `100001`), then run step 3 below.

Until the brand registration above completes, the served bundles stay
the honest default-brand build above (provenance `SDKWORK_OEM=sdkwork`
in `runtime-env.json`), and **all** API traffic currently goes to
`https://api.sdkwork.com`, even though the aidaxuesheng gateway itself
is now deployed and healthy on this host. Verified 2026-12-14 by code
trace (an earlier
note here claimed the auth runtime derives `api.aidaxuesheng.com` from
the page host — that was wrong for this app's wiring):

1. Build materialization bakes the selected (default `sdkwork`) binding
   origin into the bundles: the generated `.env` feeds
   `import.meta.env.VITE_SDKWORK_API_BASE_URL` (Vite `define`), and
   `readAppRuntimeEnvironment` (PC) / H5 `config.ts` pass that literal
   verbatim as `baseUrl` to every generated SDK client. The served
   `runtime-env.json` likewise declares `api.sdkwork.com` everywhere.
2. The page-host derivation path in `@sdkwork/sdk-common`
   (`resolveBaseUrl`, APP_RUNTIME_ENV §4) never activates here: the auth
   runtime's shared resolver requires the `SDKWORK_API_BASE_URL`
   runtime-env key, but this app never populates the
   `SDKWORK_RUNTIME_ENV` bridge (no browser-runtime-env Vite plugin and
   no `runtime-env.json` fetch in PC/H5 `vite.config.ts`/`src`), and the
   dynamic runtime-env lookup cannot see Vite `define`s in the browser.
   It therefore returns `undefined` and every client falls back to the
   baked `api.sdkwork.com`.
3. Nginx is not the cause: this vhost serves static bundles only and
   never rewrites API origins; the browser calls the baked host
   cross-origin exactly as built.

So the API origin can only change through the build input — i.e. the
OEM promotion above (`--oem aidaxuesheng` after registration), which
rewrites every `*ApiBaseUrl` key and every Vite define to the binding
origin and re-mints the credential-entry bootstrap under the
aidaxuesheng anchors. Deployment-time patching of dist was deliberately
**not** used: it would fake OEM provenance (PC `AGENTS.md`: do not
hand-edit build output; OEM_DEPLOYMENT_SPEC §5/§8) and would still carry
sdkwork anchors that the aidaxuesheng gateway must reject. Note the
ordering constraint: the gateway now listens on 3913 (healthy), but a
rebuild onto `api.aidaxuesheng.com` still requires the registered
aidaxuesheng anchors to be added to the gateway's IAM audiences first —
see step 4 below — otherwise the console's API calls fail closed.

Unblock sequence (steps 1–2 done 2026-12-14; step 3 needs the brand
operator credential — manual):

```bash
# 1) DONE: sdkwork-api-cloud-gateway deployed on this host listening on 3913
#    (healthy; verified: curl -s https://api.aidaxuesheng.com/healthz -> ok).
# 2) DONE: gateway CORS already allows this console's origins
#    (SDKWORK_CORS_ALLOWED_ORIGINS includes https://*.aidaxuesheng.com;
#    verified by OPTIONS preflight for admin + h5 https origins).
# 3) Register deploy applications with THIS brand's operator credential
#    (writes anchors into etc/oem/aidaxuesheng/oem.json):
node ../sdkwork-specs/tools/register-module.mjs --module-root . \
  --workspace /opt/source/sdkwork-space --oem aidaxuesheng \
  --environment production --deployment-profile cloud --auth operator \
  --username '<aidaxuesheng-operator>' --password '<secret>'
# 4) Set release.enabled=true in the binding, add the anchors to the
#    gateway GATEWAY_IAM_ALLOWED_AUDIENCES, then rebuild + redeploy the
#    same static roots (nginx unchanged):
pnpm build:pc:prod:cloud -- --oem aidaxuesheng   # via direct node invocation if pnpm pass-through mangles --oem
pnpm build:h5:prod:cloud -- --oem aidaxuesheng
```

## Host / surface contract

| Hosts | Surface |
| --- | --- |
| `admin.aidaxuesheng.com` | PC entry point with Adaptive Web device dispatch (`NGINX_SPEC.md` §7.1): desktop/other → PC bundle, mobile → H5 bundle, iPad → PC |
| `h5.aidaxuesheng.com` | Always the H5 bundle, any User-Agent |
| `api.aidaxuesheng.com` | Existing gateway vhost — untouched by this deployment |

Plain HTTP (:80) and HTTPS (:443) are both served on every name; there is no
redirect and no HSTS.

## Certificates

Path contract (`CERTIFICATE_SPEC.md` §2/§3.2):
`/etc/sdkwork/certs/aidaxuesheng.com/{fullchain,privkey}.pem`, where the
coverage key `aidaxuesheng.com` is the wildcard suffix of
`*.aidaxuesheng.com`. The directory holds one active generation pointer
(`current -> versions/<gen>/` with `cert.pem`, `chain.pem`, `fullchain.pem`,
`privkey.pem`).

State deployed 2026-12-14 (wildcard unification): the shared Let's
Encrypt wildcard certificate `*.aidaxuesheng.com` (plus the apex SAN
`aidaxuesheng.com`; certbot name `aidaxuesheng-com-wildcard`, issuer
YE2, ECDSA P-256, expires 2027-03-14) was issued via DNS-01 and
published into the canonical layout as generation
`20261214T070619Z-406e753e` by `publish-cert.sh` (installed on the host
as `/usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh`). Per
CERTIFICATE_SPEC §3.5 the wildcard is stored once under coverage key
`aidaxuesheng.com` and reused by every vhost on this edge:
`api.aidaxuesheng.com` (sdkwork-api-cloud-gateway), `admin`/`h5`
(sdkwork-enterprise-admin), `chat` (sdkwork-agents), `platform`
(sdkwork-cloudrouter) and the apex site. The previous SAN generation
(`20261213T195105Z-7c610b0e`) and the self-signed bootstrap generation
are retained as the two previous generations under `versions/`; the
former per-app certificates (`agents-chat-aidaxuesheng`,
`platform.aidaxuesheng.com`) are archived, unreferenced, under
`/etc/sdkwork/certs/_legacy/` (20261214). Inventory directories are
`0750 root:sdkwork` and `privkey.pem` is `0640 root:sdkwork` (§2.3;
group `sdkwork` created on the host, `www-data` is a member). A certbot
deploy hook at
`/etc/letsencrypt/renewal-hooks/deploy/sdkwork-aidaxuesheng-wildcard.sh`
republishes + reloads on renewal; back up of the pre-unification nginx
configuration is at `/opt/deploy/cert-unification-20261214T070611Z/`.
Verified 2026-12-14: `cert-verify --require-wildcard` passes and every
host above presents the same wildcard fingerprint over SNI.

### Manual step 1 — DNS (operator manages DNS; copy-paste ready)

```text
admin.aidaxuesheng.com   A  43.142.122.230
h5.aidaxuesheng.com      A  43.142.122.230
; already correct: api.aidaxuesheng.com A 43.142.122.230
; wildcard TXT (step 3, DNS-01): _acme-challenge.aidaxuesheng.com TXT <values printed by certbot --manual>
; DELETE the stale _acme-challenge TXT left by the abandoned 2026-12-14
; manual session (value gY-N-eXuUl6a9oCF_xACQPMgNxjXzzwe3CeB16ktbcw) once
; no renewal is in flight — the wildcard is already issued and published.
; ADD CAA so only Let's Encrypt may issue (CERTIFICATE_SPEC.md §5.1):
aidaxuesheng.com  CAA 0 issue "letsencrypt.org"
```

### Manual step 2 — interim Let's Encrypt SAN pair (HTTP-01, after step 1) — DONE 2026-12-14

Issued and published with `publish-cert.sh` on the host (renewal hook
installed); the commands below are kept as the reissue reference. The
publisher supersedes the hand-copy steps: it writes a new
`versions/<gen>/`, updates `meta.json`, flips `current`, tests and
reloads nginx.

Run on the server (webroot `/var/www/html` is reserved in both server
blocks):

```bash
sudo certbot certonly --webroot -w /var/www/html \
  -d admin.aidaxuesheng.com -d h5.aidaxuesheng.com \
  --cert-name enterprise-admin-aidaxuesheng-com \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
```

Then publish into the canonical coverage-key layout (replaces the
self-signed generation atomically):

```bash
GEN=$(date -u +%Y%m%dT%H%M%SZ)
sudo install -d -m 0755 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/cert.pem    /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/cert.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/chain.pem   /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/chain.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/fullchain.pem /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/fullchain.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/privkey.pem /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/privkey.pem
sudo chmod 0644 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/{cert,chain,fullchain}.pem
sudo chmod 0640 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/privkey.pem
cd /etc/sdkwork/certs/aidaxuesheng.com
sudo ln -sfn versions/$GEN current
for f in cert.pem chain.pem fullchain.pem privkey.pem; do sudo ln -sfn current/$f $f; done
sudo nginx -t && sudo systemctl reload nginx
```

### Manual step 3 — wildcard certificate (default, DNS-01)

Wildcard issuance requires DNS-01. With `--manual` certbot prints the exact
`_acme-challenge.aidaxuesheng.com` TXT values to publish by hand (step 1):

**Issued 2026-12-14** via the manual auth hook
`/usr/local/bin/sdkwork-acme-manual-auth.sh` (no interactive prompt):
the hook records the expected `_acme-challenge.aidaxuesheng.com` TXT
value in `/var/lib/sdkwork/acme-manual/expected.txt` and
`/var/log/sdkwork-acme-manual.log`, then polls the authoritative
DNSPod nameservers until the value is visible before certbot triggers
validation. The wildcard authorization was satisfied by the TXT value
published by the operator; issuance wrote
`/etc/letsencrypt/live/aidaxuesheng-com-wildcard/` and
`publish-cert.sh` published it as generation
`20261214T070619Z-406e753e` (see above). Publishing the wildcard
generation replaces the SAN pair for `admin`/`h5` and covers every
other one-label host on this edge (§3.5) — coordinate flips across
deployments, then delete the `_acme-challenge` TXT records.

Renewal (manual DNS-01, ~30 days before expiry — `renewAfter` in
`meta.json`): the certbot timer re-runs the auth hook, which waits up
to 60 min per authorization for the operator to publish the **new**
TXT value it logs (watch `/var/log/sdkwork-acme-manual.log` /
`/var/lib/sdkwork/acme-manual/expected.txt`, verify with
`dig @1.1.1.1 TXT _acme-challenge.aidaxuesheng.com`). On success the
deploy hook above republishes a new generation and reloads nginx;
remove the TXT records afterwards. The former SAN-lineage deploy hook
(`sdkwork-aidaxuesheng-com.sh`) is disabled (backed up under
`/opt/deploy/cert-unification-20261214T070611Z/inventory/`) so the old
lineage can no longer flip `current` back to the non-wildcard SAN
certificate. Fully automatic renewal requires
provisioning DNSPod API credentials under
`/etc/sdkwork/certs/_acme/dns/` and switching the lineage to a
`dns-tencentcloud` authenticator (CERTIFICATE_SPEC §5.2). A CAA record
authorizing Let's Encrypt (`aidaxuesheng.com CAA 0 issue
"letsencrypt.org"`) should also be added at DNSPod (§5.1).

```bash
# Manual reissue reference (the auth hook waits for the operator-published
# TXT; the deploy hook republishes into the canonical inventory):
sudo certbot certonly --manual --preferred-challenges dns \
  --manual-auth-hook /usr/local/bin/sdkwork-acme-manual-auth.sh \
  --manual-cleanup-hook /usr/local/bin/sdkwork-acme-manual-cleanup.sh \
  -d '*.aidaxuesheng.com' -d aidaxuesheng.com \
  --cert-name aidaxuesheng-com-wildcard \
  --non-interactive --agree-tos
# publish the TXT value logged by the hook, wait for propagation; the
# renewal-hooks/deploy publisher then writes a new generation under
# /etc/sdkwork/certs/aidaxuesheng.com/versions/<gen>/ and reloads nginx.
# No nginx change is needed.
```

With a DNS provider plugin (e.g. Tencent DNSPod), install it first and use
`--authenticator <plugin>` with the provider credentials instead of
`--manual`; add `--deploy-hook "systemctl reload nginx"` for renewal-reload.

## Verify

```bash
# from anywhere (public DNS path, after manual DNS):
curl -sI https://admin.aidaxuesheng.com/        # PC bundle (desktop)
curl -sI https://h5.aidaxuesheng.com/           # H5 bundle
curl -sI http://admin.aidaxuesheng.com/         # plain HTTP also served

# on the server (bypassing public DNS):
curl -sk --resolve admin.aidaxuesheng.com:443:127.0.0.1 https://admin.aidaxuesheng.com/runtime-env.json
curl -sk --resolve admin.aidaxuesheng.com:443:127.0.0.1 https://admin.aidaxuesheng.com/healthz

# presented certificate per hostname:
for h in admin.aidaxuesheng.com h5.aidaxuesheng.com; do
  echo | openssl s_client -connect 127.0.0.1:443 -servername $h 2>/dev/null \
    | openssl x509 -noout -issuer -enddate -ext subjectAltName
done
```

## Rollback

```bash
TS=<deploy-timestamp>
sudo mv /etc/nginx/conf.d/enterprise-admin.conf /etc/nginx/conf.d/enterprise-admin.conf.retired-$TS
sudo rsync -a --delete /opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-$TS/pc/ \
  /usr/share/sdkwork/enterprise-admin/web/pc/
sudo rsync -a --delete /opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-$TS/h5/ \
  /usr/share/sdkwork/enterprise-admin/web/h5/
sudo nginx -t && sudo systemctl reload nginx
```
