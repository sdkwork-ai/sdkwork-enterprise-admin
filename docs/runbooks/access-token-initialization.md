# Application Access Token Initialization

Operational runbook for registering `sdkwork-enterprise-admin` on the SDKWork platform and
materializing the public application access token in every client profile, for one selected OEM
binding.

Authority: [APP_ACCESS_TOKEN_SPEC.md](../../sdkwork-specs/APP_ACCESS_TOKEN_SPEC.md),
[OEM_DEPLOYMENT_SPEC.md](../../sdkwork-specs/OEM_DEPLOYMENT_SPEC.md),
[APPLICATION_FACTORY_DEPLOYMENT_SPEC.md](../../sdkwork-specs/APPLICATION_FACTORY_DEPLOYMENT_SPEC.md) §5
and §11, [APPLICATION_IDENTITY_SPEC.md](../../sdkwork-specs/APPLICATION_IDENTITY_SPEC.md) §4.1. The
canonical tools are `../sdkwork-specs/tools/bootstrap-credentials.mjs`,
`../sdkwork-specs/tools/register-module.mjs`, `../sdkwork-specs/tools/materialize-topology-env.mjs`,
`../sdkwork-specs/tools/materialize-client-env.mjs`, and
`../sdkwork-specs/tools/check-oem-binding-standard.mjs`.

## 1. Identity Model

The repository ships one selected OEM binding at a time. The binding owns the customer's brand,
public API origins, Deploy/IAM registration servers, tenant/organization, cluster/database profile
reference, and one deploy-application anchor per client surface:

```text
etc/oem/oem.catalog.json          catalog and default key
etc/oem/<key>/oem.json            selected customer binding
```

| Surface | Binding member | Runtime target | Token carriers |
| --- | --- | --- | --- |
| `sdkwork-enterprise-admin-pc` | `repository` and `surfaces.sdkwork-enterprise-admin-pc` | `browser` | `apps/sdkwork-enterprise-admin-pc/.env.*` |
| `sdkwork-enterprise-admin-h5` | `surfaces.sdkwork-enterprise-admin-h5` | `browser` | `apps/sdkwork-enterprise-admin-h5/.env.*` |
| `sdkwork-enterprise-admin-mini-program` | `surfaces.sdkwork-enterprise-admin-mini-program` | `mini-program` | `config/mini-program/runtime-env.*.json` |
| `sdkwork-enterprise-admin-flutter-mobile` | `surfaces.sdkwork-enterprise-admin-flutter-mobile` | `flutter-android` | `env/sdkwork.*.json` |

The repository-root manifest is the PC surface. Its deploy application is recorded in the binding's
`repository` and `surfaces.sdkwork-enterprise-admin-pc`; the materializer emits both the
repository-level and PC-scoped anchor variables. A deploy application is environment-independent;
each lifecycle is one `iam_application_installation_environment` row under the same installation.

The profile ids stay `<deployment-profile>.<environment>`. OEM is a selected binding layered on top,
never a third profile segment or a file-name suffix.

## 2. Private Inputs

Select the OEM binding first:

```bash
export SDKWORK_OEM_DOMAIN=birdcoder.com   # or pass --oem-domain <domain> to every tool
```

The operator credential belongs to that OEM's cluster and MUST NOT be committed. A per-OEM private
profile is the standing mechanism:

```text
~/.sdkwork/iam-bootstrap/<domain>/<profile>.json
```

or the process environment:

```text
SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME   platform operator with iam.app_tokens.create
SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD   its password
```

Alternatively a ready `SDKWORK_IAM_BOOTSTRAP_OPERATOR_AUTH_TOKEN` or the
`SDKWORK_DEPLOY_BACKEND_ACCESS_TOKEN`/`_AUTH_TOKEN` pair may be supplied. The registrar never
invents a credential, a base URL, or an application identity.

Resolve values from the domain-selected binding (key is never a selector):

```bash
oem_field() {
  node --input-type=module - "$SDKWORK_OEM_DOMAIN" "$1" <<'NODE'
import { resolveSelectedOem } from '../sdkwork-specs/tools/oem-binding.mjs';
const selected = resolveSelectedOem({ rootDir: process.cwd(), domain: process.argv[2] });
const value = process.argv[3].split('.').reduce((current, key) => current?.[key], selected.binding);
process.stdout.write(String(value ?? ''));
NODE
}
```

Bootstrap the dual-token pairs once per run; the endpoints are the selected binding's
`environments.<environment>.deployBaseUrl`/`iamBaseUrl`, and the output stays in the gitignored
`.run/` directory:

```bash
node ../sdkwork-specs/tools/bootstrap-credentials.mjs \
  --iam-base-url "$(oem_field environments.production.iamBaseUrl)" \
  --deploy-base-url "$(oem_field environments.production.deployBaseUrl)" \
  --username "$SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME" \
  --password "$SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD" \
  --app-id sdkwork-api-cloud-gateway \
  --tenant-id "$(oem_field environments.production.tenantId)" \
  --organization-id 0 \
  --device-id sdkwork-enterprise-admin-registration \
  --out .run/registration.env \
  --report .run/bootstrap.report.json

set -a; . ./.run/registration.env; set +a
export SDKWORK_IAM_BOOTSTRAP_OPERATOR_USERNAME
export SDKWORK_IAM_BOOTSTRAP_OPERATOR_PASSWORD
export SDKWORK_TENANT_ID="$(oem_field environments.production.tenantId)"
export SDKWORK_ORGANIZATION_ID=0
```

On PowerShell, load the same assignments with:

```powershell
Get-Content .run/registration.env | ForEach-Object {
  if ($_ -match '^([A-Z0-9_]+)=(.*)$') { Set-Item "Env:$($matches[1])" $matches[2] }
}
$env:SDKWORK_TENANT_ID = node --input-type=module -e "import { resolveSelectedOem } from './sdkwork-specs/tools/oem-binding.mjs'; console.log(resolveSelectedOem({ rootDir: process.cwd(), domain: process.env.SDKWORK_OEM_DOMAIN }).binding.environments.production.tenantId)"
$env:SDKWORK_ORGANIZATION_ID = '0'
```

## 3. Register Every Lifecycle

Run both deployment profiles for every lifecycle. The registrar reads the selected binding's
Deploy/IAM origins, tenant, and domain pattern; it writes the returned anchors into that binding
and re-materializes the selected binding. It never writes an OEM anchor into a shared topology
override.

```bash
for environment in development test staging demo production; do
  for profile in cloud standalone; do
    register_args=(
      --oem-domain "$SDKWORK_OEM_DOMAIN"
      --environment "$environment"
      --deployment-profile "$profile"
    )
    node ../sdkwork-specs/tools/register-module.mjs "${register_args[@]}"
  done
done
```

The binding's `brand.domainPattern` supplies the primary domain; an explicit `--primary-domain`
still wins for one run. Expected summary per run: `planned=4 created=0 reused=4 failed=0 invalid=0
environmentsActive=4`. The first run for a new binding reports `created=4`. The registrar then
materializes the selected binding's resolved profiles.

## 4. Materialize And Verify

```bash
node ../sdkwork-specs/tools/materialize-topology-env.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN"
node ../sdkwork-specs/tools/materialize-client-env.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN"
node ../sdkwork-specs/tools/materialize-client-env.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN" --check
node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN"
node ../sdkwork-specs/tools/check-app-access-token-env.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN"
node ../sdkwork-specs/tools/check-release-access-token-env.mjs --root . --oem-domain "$SDKWORK_OEM_DOMAIN"
pnpm check:client-env
pnpm check:oem-binding
pnpm check:topology-profiles
pnpm check:manifest
```

Expected: `10 files` topology, `40 profile files` (4 surfaces x 10 profiles), `1 binding` selected
with `10 resolved profile(s)` verified, and `32 surface/profile pair(s)` release preflight.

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
  -d '{}' "$(oem_field environments.production.iamBaseUrl)/app/v3/api/auth/sessions"
# 40004 "username, email, or phone is required" is the accepted-token response.
```

## 5. Local `pnpm prod` Credential Bundle

`pnpm prod` resolves the public token and anchor from a user-private bundle, never from a compiled-in
constant. Write it once per workstation after materialization, using the selected binding's anchor:

```text
~/.sdkwork/enterprise-admin/credentials/cloud.production.json
```

```json
{
  "accessToken": "<SDKWORK_ACCESS_TOKEN from apps/sdkwork-enterprise-admin-pc/.env.cloud.production>",
  "environment": "production",
  "deploymentProfile": "cloud",
  "appId": "<selected binding surfaces.sdkwork-enterprise-admin-pc.deployApplicationId>",
  "source": "materialized-public-application-token"
}
```

The bundle is private local state; it is not part of the repository and MUST NOT be committed.

## 6. Onboard A New OEM Customer

1. Copy `etc/oem/sdkwork/oem.json` to `etc/oem/<key>/oem.json`; set the new `key`, brand, five
   environment origins, tenant, cluster/database profile reference, and an empty/new anchor set.
   Add the key to `etc/oem/oem.catalog.json`.
2. Register with that customer's operator credential and `--oem-domain <domain>` for every lifecycle and both
   deployment profiles; the registrar writes only that binding's anchors.
3. Materialize and run all gates with `--oem-domain <domain>`; then run the release preflight.
4. Add that customer's anchors to that customer's gateway `GATEWAY_IAM_ALLOWED_AUDIENCES` and verify
   credential-entry bootstrap returns a user-credential error, not an audience error.
5. Package and document the customer's artifact with the OEM key and binding digest.

## 7. Rotation

The token is permanent (`exp: 0`) by design. Regeneration is deterministic from the manifest
identity, anchor, profile, and generation instant; a regeneration that changes nothing MUST NOT
rewrite the files. Rotate only by an explicit act:

1. Change the anchor (a new deploy application) or bump the token version in the canonical
   generator.
2. Re-run sections 3-4 for every lifecycle and the selected binding.
3. Review the profile diff as a normal change.
4. Re-run the gates in section 4.
