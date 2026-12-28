# OEM Deployment Bindings

Each OEM customer is one binding:

```text
etc/oem/oem.catalog.json      catalog of keys and the default key
etc/oem/<key>/oem.json        one customer: brand, origins, tenant, cluster, anchors
etc/oem/<key>/branding.json   optional per-OEM artwork (logo), chosen at build time
```

The selected binding is chosen only by its registrable domain: `--oem-domain <domain>` or
`SDKWORK_OEM_DOMAIN`. Non-release authoring without either uses the catalog default; release,
build, deploy, and token generation require the domain explicitly. Binding keys are never selectors and
`SDKWORK_OEM` is provenance only, never a selection input. The topology and client materializers
compose the binding as the highest-precedence source layer and record `SDKWORK_OEM` plus the
binding digest in the resolved profile.

## Current bindings

| Key | Status | Base domain | Notes |
| --- | --- | --- | --- |
| `sdkwork` (default) | release-enabled | `sdkwork.com` | Existing SDKWork brand; four surface anchors registered |
| `birdcoder` | release-enabled | `birdcoder.com` | Registered brand; entry hosts `admin{envSuffix}`, `h5{envSuffix}`, `mp{envSuffix}`, `app{envSuffix}` |
| `aidaxuesheng` | release-enabled | `aidaxuesheng.com` | Registered brand; same entry-host formula |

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

## Per-OEM brand artwork

An OEM binding may declare its own logo next to `oem.json`:

```json
{
  "schemaVersion": 1,
  "kind": "sdkwork.oem.branding",
  "oem": "<key>",
  "logo": "assets/logo.png"
}
```

- `oem` must equal the binding key; `logo` is a PNG of at most 2 MiB, resolved relative to the
  binding directory and required to stay inside it.
- The PC and H5 Vite configs resolve the OEM branding key from build-recorded provenance
  (`SDKWORK_OEM` / the materialized `VITE_SDKWORK_OEM`) and serve the configured mark as
  `/brand/logo.png` in development and emit
  it into the build output, where it also becomes the document favicon. A binding without
  `branding.json` keeps the default console mark.
- Artwork is build-time identity (`OEM_BRANDING_SPEC.md` §6): do not add a runtime switch or
  runtime profile field that selects another logo.
- The `aidaxuesheng` (AI学伴) mark is `apps/web/public/favicon.png` from `sdkwork-daxuedazi`,
  copied verbatim to `etc/oem/aidaxuesheng/assets/logo.png`
  (SHA-256 `f6ac40528ddc766c53a06c4afb33ab8e72a3733ec39481c9cb058db9b940381a`).

Verify the declarations with `pnpm check:oem-branding`.

## Verify

```bash
node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --oem-domain sdkwork.com
node ../sdkwork-specs/tools/check-oem-binding-standard.mjs --root . --all --require-materialized
```
