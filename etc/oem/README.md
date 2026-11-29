# OEM Deployment Bindings

Each OEM customer is one binding:

```text
etc/oem/oem.catalog.json      catalog of keys and the default key
etc/oem/<key>/oem.json        one customer: brand, origins, tenant, cluster, anchors
```

The selected binding is chosen by `--oem <key>`, then `SDKWORK_OEM`, then the catalog default.
The topology and client materializers compose it as the highest-precedence source layer and record
`SDKWORK_OEM` plus the binding digest in the resolved profile.

## Current bindings

| Key | Status | Base domain | Notes |
| --- | --- | --- | --- |
| `sdkwork` (default) | release-enabled | `sdkwork.com` | Existing SDKWork brand; four surface anchors registered |
| `birdcoder` | staged | `birdcoder.com` | Draft brand; entry hosts `admin{envSuffix}`, `h5{envSuffix}`, `mp{envSuffix}`, `app{envSuffix}` |
| `aidaxuesheng` | staged | `aidaxuesheng.com` | Draft brand; same entry-host formula |

A **staged** binding (`release.enabled: false`) carries the brand, the registrable base domain, the
five lifecycle origins, the tenant, and the planned surface domains, but no deploy-application
anchors. It validates (`check-oem-binding-standard.mjs --all`), but it cannot build and it is never
required to be materialized. Promotion is §10.3 of `../../sdkwork-specs/OEM_DEPLOYMENT_SPEC.md`:
register each surface with the OEM's own operator credential, write the returned anchors, then set
`release.enabled` to `true`.

## Onboard a new brand

One command writes the staged binding and its catalog entry (it never synthesizes anchors):

```bash
pnpm workflow:oem:new --key <key> --label "<Label>" --primary-domain <base-domain> \
  --tenant <tenant> --org <org> --brand-en "<Name>" --brand-zh "<译名>" \
  --vendor-en <Vendor> --vendor-zh <厂商>
```

It emits lifecycle-suffixed `api`/`deploy`/`iam` hosts, the four surface domain formulas,
`iam:self`/`TENANT` token scope, and localized brand/vendor names, then runs
`check-oem-binding-standard.mjs --all`. Review the environment origins and cluster reference against
the customer, then promote per the staged-binding flow above. Omitting `--brand-zh`/`--vendor-zh`
yields a single-language brand; `--print` previews without writing and `--force` replaces a
duplicate key.

Both white-label capability pillars ride on the binding: **i18n** (`brand.displayNames` /
`brand.vendorNames`, emitted per locale and resolved by the shell) and **IAM** (per-brand `tenantId`,
`organizationId`, token scope, and token issuer). A new brand needs no code change to inherit them.

## Rules

- Never put a password, token, database URL, host, or port in a binding; use `*Ref`/`*Env` names.
- Never invent or copy a deploy-application anchor. A staged binding omits anchors; an enabled
  binding requires them.
- Never put an OEM anchor, brand, cluster, or `SDKWORK_OEM*` key in a shared topology override or an
  application env overlay.
- One binding is materialized per build. Archive or package the artifact with the OEM key and
  binding digest before selecting another.
- A shared cluster or database profile requires `cluster.shared: true` and a documented isolation
  boundary in this file; the default is one cluster per customer.

## Verify

```bash
node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --oem sdkwork
node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --all --require-materialized
```
