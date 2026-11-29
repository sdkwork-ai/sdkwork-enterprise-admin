# Application Access Token Initialization

Operational runbook for registering `sdkwork-enterprise-admin` on the SDKWork platform and
materializing the public application access token in every client profile.

Authority: [APP_ACCESS_TOKEN_SPEC.md](../../sdkwork-specs/APP_ACCESS_TOKEN_SPEC.md),
[APPLICATION_FACTORY_DEPLOYMENT_SPEC.md](../../sdkwork-specs/APPLICATION_FACTORY_DEPLOYMENT_SPEC.md) §5
and §11, [APPLICATION_IDENTITY_SPEC.md](../../sdkwork-specs/APPLICATION_IDENTITY_SPEC.md) §4.1. The
canonical tools are `../sdkwork-specs/tools/bootstrap-credentials.mjs`,
`../sdkwork-specs/tools/register-module.mjs`, `../sdkwork-specs/tools/materialize-topology-env.mjs`,
and `../sdkwork-specs/tools/materialize-client-env.mjs`.

## 1. Identity Model

Registration granularity is the surface: every shipped endpoint surface is its own deploy
application with its own anchor, IAM installation, and token carrier. A deploy application is
environment-independent; each lifecycle is one `iam_application_installation_environment` row
under the same installation.

| Surface | Deploy application id | Runtime target | Token carriers |
| --- | --- | --- | --- |
| `sdkwork-enterprise-admin-pc` | `385406092198285312` | `browser` | `apps/sdkwork-enterprise-admin-pc/.env.*` |
| `sdkwork-enterprise-admin-h5` | `385406096468086784` | `browser` | `apps/sdkwork-enterprise-admin-h5/.env.*` |
| `sdkwork-enterprise-admin-mini-program` | `385406096589721600` | `mini-program` | `config/mini-program/runtime-env.*.json` |
| `sdkwork-enterprise-admin-flutter-mobile` | `385406092198285313` | `flutter-android` | `env/sdkwork.*.json` |

The repository-root manifest is the PC surface. The registrar therefore records the PC anchor as
the repository-level `SDKWORK_DEPLOY_APPLICATION_ID`; the PC surface also carries
`SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_PC` in the authored override layer so the
materializer resolves it without a process-environment anchor.

## 2. Private Inputs

The operator credential is private and MUST NOT be committed:

```text
SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME   platform operator with iam.app_tokens.create
SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD   its password
```

Alternatively a ready `SDKWORK_IAM_BOOTSTRAP_OPERATOR_AUTH_TOKEN` or the
`SDKWORK_DEPLOY_BACKEND_ACCESS_TOKEN`/`_AUTH_TOKEN` pair may be supplied. The registrar never
invents a credential, a base URL, or an application identity.

Bootstrap the dual-token pairs once per run and keep the output in the gitignored `.run/` directory:

```bash
node ../sdkwork-specs/tools/bootstrap-credentials.mjs \
  --iam-base-url https://api.birdcoder.com \
  --deploy-base-url https://api.birdcoder.com \
  --username "$SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME" \
  --password "$SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD" \
  --app-id sdkwork-api-cloud-gateway \
  --tenant-id 100001 --organization-id 0 \
  --device-id sdkwork-enterprise-admin-registration \
  --out .run/registration.env \
  --report .run/bootstrap.report.json

set -a; . ./.run/registration.env; set +a
export SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME
export SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD
export SDKWORK_TENANT_ID=100001
export SDKWORK_ORGANIZATION_ID=0
```

On PowerShell, load the same assignments with:

```powershell
Get-Content .run/registration.env | ForEach-Object {
  if ($_ -match '^([A-Z0-9_]+)=(.*)$') { Set-Item "Env:$($matches[1])" $matches[2] }
}
$env:SDKWORK_TENANT_ID = '100001'
$env:SDKWORK_ORGANIZATION_ID = '0'
```

The registration loop below runs in Git Bash; translate it to a PowerShell `foreach` loop
unchanged when working from PowerShell.

## 3. Register Every Lifecycle

Run both deployment profiles for every lifecycle. The second lifecycle run reuses the same deploy
applications, adds the lifecycle's installation-environment row, and records the same anchors in
the other authored override file.

```bash
for environment in development test staging demo production; do
  for profile in cloud standalone; do
    node ../sdkwork-specs/tools/register-module.mjs \
      --environment "$environment" \
      --deployment-profile "$profile" \
      --primary-domain '{slug}.{env}.sdkwork.com'
  done
done
```

Expected summary per run: `planned=4 created=0 reused=4 failed=0 invalid=0 environmentsActive=4
anchorWritten=4 materialized=3`. The first production run reports `created=4`.

The registrar writes the anchor records into
`etc/topology/overrides/<profile>.<environment>.env` for both deployment profiles. It does not
materialize the PC surface because the repository-root manifest owns no `apps/` surface; add the
PC surface record next to the repository-level anchor in each override file:

```text
SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_PC=<repository anchor>
SDKWORK_DEPLOY_APPLICATION_UUID_SDKWORK_ENTERPRISE_ADMIN_PC=<repository application uuid>
```

## 4. Materialize And Verify

```bash
node ../sdkwork-specs/tools/materialize-topology-env.mjs --root .
node ../sdkwork-specs/tools/materialize-client-env.mjs --root .
node ../sdkwork-specs/tools/materialize-client-env.mjs --root . --check
node ../sdkwork-specs/tools/check-app-access-token-env.mjs --root .
node ../sdkwork-specs/tools/check-release-access-token-env.mjs --root .
pnpm check:client-env
pnpm check:topology-profiles
pnpm check:manifest
```

Expected: `10 files` topology, `40 profile files` (4 surfaces x 10 profiles), `32
surface/profile pair(s)` release preflight.

Every token is a three-part JWT with `alg: none`, `kid: public-app-token`,
`token_class: application`, `token_type: access`, `token_version: 1`, `exp: 0`, and the profile's
`app_id`, `environment`, `deployment_profile`, and `runtime_target`. Decode one:

```bash
node ../sdkwork-specs/tools/app-access-token.mjs decode \
  --token "$(sed -n 's/^SDKWORK_ACCESS_TOKEN=//p' apps/sdkwork-enterprise-admin-pc/.env.cloud.production)"
```

Server acceptance is proved by the pre-login bootstrap route, which must resolve the installation
and then ask for user credentials rather than reject the application audience:

```bash
curl -sS -X POST \
  -H "Access-Token: $SDKWORK_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{}' https://api.birdcoder.com/app/v3/api/auth/sessions
# 40004 "username, email, or phone is required" is the accepted-token response.
```

## 5. Local `pnpm prod` Credential Bundle

`pnpm prod` resolves the public token and anchor from a user-private bundle, never from a compiled-in
constant. Write it once per workstation after materialization:

```text
~/.sdkwork/enterprise-admin/credentials/cloud.production.json
```

```json
{
  "accessToken": "<SDKWORK_ACCESS_TOKEN from apps/sdkwork-enterprise-admin-pc/.env.cloud.production>",
  "environment": "production",
  "deploymentProfile": "cloud",
  "appId": "385406092198285312",
  "source": "materialized-public-application-token"
}
```

The bundle is private local state; it is not part of the repository and MUST NOT be committed.

## 6. Rotation

The token is permanent (`exp: 0`) by design. Regeneration is deterministic from the manifest
identity, anchor, profile, and generation instant; a regeneration that changes nothing MUST NOT
rewrite the files. Rotate only by an explicit act:

1. Change the anchor (a new deploy application) or bump the token version in the canonical
   generator.
2. Re-run sections 3-4 for every lifecycle.
3. Review the profile diff as a normal change.
4. Re-run the gates in section 4.
