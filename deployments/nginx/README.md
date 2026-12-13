# Enterprise Admin production edge (nginx)

Operator artifact for the `cloud.production` deployment of
`sdkwork-enterprise-admin` on the `api.birdcoder.com` edge
(`ubuntu@api.birdcoder.com`, public IP `49.233.93.219`).

Files in this directory are the exact sources installed on the server:

| Repository path | Installed path |
| --- | --- |
| `deployments/nginx/enterprise-admin.conf` | `/etc/nginx/conf.d/enterprise-admin.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` |

The remaining snippets and maps already live on the server and are unchanged
by this deployment: `/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf`
and `/etc/nginx/snippets/sdkwork-enterprise-admin/{edge-performance,adaptive-web.dispatch,adaptive-web.named-locations}.conf`.

## Release being served

- Built locally with `pnpm build:pc:prod:cloud` and `pnpm build:h5:prod:cloud`
  (`cloud.production`, outDir `apps/sdkwork-enterprise-admin-{pc,h5}/dist/cloud/prod/`).
- Installed roots: `/usr/share/sdkwork/enterprise-admin/web/pc/` and
  `/usr/share/sdkwork/enterprise-admin/web/h5/`; previous bundles are retained
  under `web/{pc,h5}.legacy/assets/` and a full pre-deploy backup under
  `/usr/share/sdkwork/enterprise-admin/backups/<timestamp>/`.
- The bundles are the release-enabled `sdkwork` OEM binding
  (`etc/oem/sdkwork/oem.json`); both materialize
  `https://api.sdkwork.com` as the SDK base URL (`runtime-env.json`:
  `deploymentProfile=cloud`, `browserOriginMode=cross-origin`). The browser
  calls the `api.*` gateway cross-origin; gateway CORS reflects the
  `admin.*`/`h5.*` origins (verified 2026-12-14).
- The `birdcoder` OEM binding is still staged (`release.enabled=false`, no
  deploy-application anchors) and therefore cannot build
  (`--oem birdcoder` is refused by `build-browser-client.mjs`). Promoting it
  requires registering the BirdCoder deploy applications with BirdCoder's own
  operator credentials, writing the returned anchors into
  `etc/oem/birdcoder/oem.json`, fixing its `deployBaseUrl`/`iamBaseUrl` to the
  lifecycle gateway hosts, and setting `release.enabled=true` — never copy
  anchors or hosts from the `sdkwork` binding. After promotion, rebuild with
  `pnpm build:pc:prod:cloud -- --oem birdcoder` (same for H5) and redeploy the
  same static roots; the nginx hosts below already cover `birdcoder.*`.

## Host / surface contract

| Hosts | Surface |
| --- | --- |
| `admin.birdcoder.com`, `admin.sdkwork.com`, `admin.birdcoder.cn`, `admin.sdkwork.cn` | PC entry points with Adaptive Web device dispatch: desktop/other → PC bundle, mobile → H5 bundle, iPad → PC (`NGINX_SPEC.md` §7.1) |
| `h5.birdcoder.com`, `h5.sdkwork.com`, `h5.birdcoder.cn`, `h5.sdkwork.cn` | Always the H5 bundle, any User-Agent |

Plain HTTP (:80) and HTTPS (:443) are both served on every name; there is no
redirect and no HSTS.

## Certificates

Path contract (`NGINX_SPEC.md` §3): `/etc/sdkwork/certs/letsencrypt/<cert-name>/{fullchain,privkey}.pem`.

| Cert name | Covers | State (2026-12-14) |
| --- | --- | --- |
| `enterprise-admin-birdcoder-com` | `admin`+`h5.birdcoder.com` | Let's Encrypt via HTTP-01 (webroot `/var/www/html`), expires 2027-03-13, auto-renews (`systemctl reload nginx` deploy-hook). On disk the spec path is a symlink to `/etc/letsencrypt/live/enterprise-admin-birdcoder-com/`. |
| `enterprise-admin-cn` | `admin`+`h5.birdcoder.cn` | Let's Encrypt via HTTP-01, expires 2027-03-13, auto-renews. Spec path is a symlink to `/etc/letsencrypt/live/enterprise-admin-cn/`. |
| `enterprise-admin-sdkwork-com` | `admin`+`h5.sdkwork.com` | Self-signed SAN pair (valid to 2029-03-17) until DNS below is fixed; browsers will warn. |
| `enterprise-admin-sdkwork-cn` | `admin`+`h5.sdkwork.cn` | Self-signed SAN pair (valid to 2029-03-17) until DNS below is fixed; browsers will warn. |

No wildcard certificate exists on this host for any base domain, and no
DNS-01 plugin/credentials are installed, so wildcard issuance is a manual
step (below). The SAN certificates above are the interim coverage.

### Manual step 1 — fix DNS so HTTP-01 can complete

Point these records **directly** at this server's public IP `49.233.93.219`
(A records, CDN/proxy bypassed — the sdkwork.cn names currently answer from a
CDN edge `43.174.x.x`, which breaks HTTP-01 and resets external TLS):

```text
admin.sdkwork.com   A  49.233.93.219   (currently 49.233.195.66 — another host)
admin.sdkwork.cn    A  49.233.93.219   (currently CDN edge externally)
h5.sdkwork.cn       A  49.233.93.219   (currently CDN edge externally)
```

Already correct: `admin.birdcoder.com`, `h5.birdcoder.com`, `h5.sdkwork.com`,
`admin.birdcoder.cn`, `h5.birdcoder.cn` → `49.233.93.219`.

### Manual step 2 — issue the remaining Let's Encrypt certificates

Run on the server after step 1 (replaces the self-signed pair in place):

```bash
sudo certbot certonly --webroot -w /var/www/html \
  -d admin.sdkwork.com -d h5.sdkwork.com \
  --cert-name enterprise-admin-sdkwork-com \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
sudo certbot certonly --webroot -w /var/www/html \
  -d admin.sdkwork.cn -d h5.sdkwork.cn \
  --cert-name enterprise-admin-sdkwork-cn \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
# then point the spec paths at the issued pairs (same pattern as birdcoder):
TS=$(date +%Y%m%d-%H%M%S)
for n in enterprise-admin-sdkwork-com enterprise-admin-sdkwork-cn; do
  sudo mv /etc/sdkwork/certs/letsencrypt/$n /etc/sdkwork/certs/letsencrypt/$n.selfsigned-$TS
  sudo ln -s /etc/letsencrypt/live/$n /etc/sdkwork/certs/letsencrypt/$n
done
sudo nginx -t && sudo systemctl reload nginx
```

### Manual step 3 (optional) — wildcard certificates via DNS-01

Install a DNS plugin for your provider first (none is installed; only
`nginx`/`webroot`/`standalone` exist), e.g. for Tencent Cloud DNSPod:

```bash
sudo pip3 install certbot-dns-tencentcloud   # or your provider's plugin
# place provider credentials per that plugin's docs, then for each base:
sudo certbot certonly --authenticator dns-tencentcloud \
  -d '*.birdcoder.com' -d birdcoder.com --cert-name enterprise-admin-birdcoder-com-wildcard \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
sudo certbot certonly --authenticator dns-tencentcloud \
  -d '*.sdkwork.com' -d sdkwork.com --cert-name enterprise-admin-sdkwork-com-wildcard \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
sudo certbot certonly --authenticator dns-tencentcloud \
  -d '*.birdcoder.cn' -d birdcoder.cn --cert-name enterprise-admin-cn-wildcard \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
sudo certbot certonly --authenticator dns-tencentcloud \
  -d '*.sdkwork.cn' -d sdkwork.cn --cert-name enterprise-admin-sdkwork-cn-wildcard \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
```

With `--manual --preferred-challenges dns` certbot instead prints the exact
`_acme-challenge.<base>` TXT values to publish by hand. After issuance, copy
or symlink each wildcard pair into the matching spec directory named in the
table above (no nginx change needed):

```bash
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-birdcoder-com-wildcard/fullchain.pem \
  /etc/sdkwork/certs/letsencrypt/enterprise-admin-birdcoder-com/fullchain.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-birdcoder-com-wildcard/privkey.pem \
  /etc/sdkwork/certs/letsencrypt/enterprise-admin-birdcoder-com/privkey.pem
# repeat per group, then:
sudo nginx -t && sudo systemctl reload nginx
```

## Verify

```bash
# from anywhere (public DNS path):
curl -sI https://admin.birdcoder.com/        # PC bundle (desktop)
curl -sI https://h5.birdcoder.com/           # H5 bundle
curl -sI http://admin.birdcoder.cn/          # plain HTTP also served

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
