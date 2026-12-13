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

### Strict-OEM promotion status (2026-12-14 recheck)

A compliant `--oem aidaxuesheng` build (API origin
`https://api.aidaxuesheng.com` from the binding, aidaxuesheng anchors in
the credential-entry bootstrap) is currently **blocked upstream**, with
direct evidence:

- Build refusal: `build-browser-client.mjs --oem aidaxuesheng` →
  `OEM binding aidaxuesheng is staged (release.enabled=false) and cannot
  build; complete registration and set release.enabled=true`.
- Registration prerequisite missing: the binding's Deploy/IAM origin
  `https://api.aidaxuesheng.com` answers `502` — nginx has the `api.*`
  vhost + LE certificate, but no gateway listens on `127.0.0.1:3913`
  yet (no containers running). Anchors can only be minted by that
  gateway, so registration (`register-module.mjs --oem aidaxuesheng
  --auth operator ...`) cannot succeed until it is deployed.
- No operator credential for this brand is available to the build host
  (no `~/.sdkwork/iam-bootstrap/` profile, no bootstrap env), and
  credentials/anchors must never be borrowed from another OEM.

Until the gateway is deployed, the served bundles stay the honest
default-brand build above (provenance `SDKWORK_OEM=sdkwork` in
`runtime-env.json`), and **all** API traffic currently goes to
`https://api.sdkwork.com`. Verified 2026-12-14 by code trace (an earlier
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
ordering constraint: rebuilding onto `api.aidaxuesheng.com` before the
gateway listens on 3913 would make the console's API calls `502` — the
promotion must land together with (or after) the gateway deployment.

Unblock sequence (manual, in order):

```bash
# 1) Deploy sdkwork-api-cloud-gateway on this host listening on 3913
#    (that module's bin/docker-image.sh + bin/docker-deploy.sh
#    --environment production), then verify:
curl -s https://api.aidaxuesheng.com/healthz
# 2) Append this console's origins to the gateway CORS allowlist and restart it:
#    SDKWORK_CORS_ALLOWED_ORIGINS+=,https://admin.aidaxuesheng.com,http://admin.aidaxuesheng.com,https://h5.aidaxuesheng.com,http://h5.aidaxuesheng.com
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

State deployed 2026-12-14: a Let's Encrypt SAN certificate covering
`admin.aidaxuesheng.com`, `h5.aidaxuesheng.com` and `aidaxuesheng.com`
(certbot name `enterprise-admin-aidaxuesheng-com`, issuer YE1, expires
2027-03-13) was issued via HTTP-01 (webroot `/var/www/html`; DNS for
`admin`/`h5` already resolves to this host) and published into the
canonical layout as generation `20261213T195105Z-7c610b0e` by
`publish-cert.sh` (installed on the host as
`/usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh`, with a certbot
deploy hook at `/etc/letsencrypt/renewal-hooks/deploy/sdkwork-aidaxuesheng-com.sh`
republishing + reloading on renewal). The previous self-signed wildcard
bootstrap generation is retained under `versions/`. No
`*.aidaxuesheng.com` Let's Encrypt wildcard exists yet — step 3 below
(DNS-01) remains the manual default target; publishing a wildcard
generation into the same directory needs no nginx change. Note
`chat.aidaxuesheng.com` still presents its own self-signed wildcard pair
and `api.aidaxuesheng.com` its own Let's Encrypt single-host certificate
(separate deployments on this edge).

### Manual step 1 — DNS (operator manages DNS; copy-paste ready)

```text
admin.aidaxuesheng.com   A  43.142.122.230
h5.aidaxuesheng.com      A  43.142.122.230
; already correct: api.aidaxuesheng.com A 43.142.122.230
; wildcard TXT (step 3, DNS-01): _acme-challenge.aidaxuesheng.com TXT <values printed by certbot --manual>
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
sudo chmod 0600 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/privkey.pem
cd /etc/sdkwork/certs/aidaxuesheng.com
sudo ln -sfn versions/$GEN current
for f in cert.pem chain.pem fullchain.pem privkey.pem; do sudo ln -sfn current/$f $f; done
sudo nginx -t && sudo systemctl reload nginx
```

### Manual step 3 — wildcard certificate (default, DNS-01)

Wildcard issuance requires DNS-01. With `--manual` certbot prints the exact
`_acme-challenge.aidaxuesheng.com` TXT values to publish by hand (step 1):

**Session started 2026-12-14** in tmux session `ea-wildcard` on the server
(`certbot certonly --manual --preferred-challenges dns -d '*.aidaxuesheng.com'
-d aidaxuesheng.com --cert-name aidaxuesheng-com-wildcard`), currently
paused at the first challenge prompt. First TXT value (for
`_acme-challenge.aidaxuesheng.com`, wildcard authorization):

```text
gY-N-eXuUl6a9oCF_xACQPMgNxjXzzwe3CeB16ktbcw
```

Note: certbot presents the two authorizations (wildcard, apex) in
sequence with separate prompts; after adding the first TXT and pressing
Enter for it, a **second, different** TXT value for the apex
authorization will be printed — add that one too, then press Enter again.
The session waits indefinitely at the prompt (until the order expires,
~7 days, or the host reboots; restart with the command above if it dies —
values change per attempt). Verify propagation with
`dig @1.1.1.1 TXT _acme-challenge.aidaxuesheng.com`. To complete from a
new terminal once TXT is live:

```bash
tmux attach -t ea-wildcard   # press Enter at each prompt (two prompts)
# issuance writes /etc/letsencrypt/live/aidaxuesheng-com-wildcard/, then publish:
sudo /usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh \
  /etc/letsencrypt/live/aidaxuesheng-com-wildcard
```

Caveat (shared edge): the coverage-key directory `aidaxuesheng.com`
currently holds this deployment's SAN generation. Publishing the
wildcard generation there would replace the SAN pair for
`admin`/`h5` vhosts (they reference the same directory) — the wildcard
covers both names, so service continues, but coordinate with the other
deployments on this edge (platform/chat/api) before flipping, per
CERTIFICATE_SPEC §3.5.

```bash
sudo certbot certonly --manual --preferred-challenges dns \
  -d '*.aidaxuesheng.com' -d aidaxuesheng.com \
  --cert-name enterprise-admin-aidaxuesheng-com-wildcard \
  --non-interactive --agree-tos
# publish the printed TXT record(s), wait for propagation, then re-run the
# same command (certbot pauses for confirmation); afterwards publish the
# issued pair into /etc/sdkwork/certs/aidaxuesheng.com/versions/<gen>/
# exactly as in step 2 (live dir: enterprise-admin-aidaxuesheng-com-wildcard)
# and reload nginx. No nginx change is needed.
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
