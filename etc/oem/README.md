# OEM Deployment Bindings

Each OEM customer is one binding:

```text
etc/oem/oem.catalog.json      catalog of keys and the default key
etc/oem/<key>/oem.json        one customer: brand, origins, tenant, cluster, anchors
```

The selected binding is chosen by `--oem <key>`, then `SDKWORK_OEM`, then the catalog default.
The topology and client materializers compose it as the highest-precedence source layer and record
`SDKWORK_OEM` plus the binding digest in the resolved profile.

`etc/oem/sdkwork/oem.json` is the current SDKWork binding. It owns the SDKWork brand, the
`api*.sdkwork.com` API origins, the `api.birdcoder.com` Deploy/IAM registration servers, tenant
`100001`, the `sdkwork_ai_prod` database profile reference, and the four surface anchors.

A new customer is a new binding plus its own operator credential, registration, anchors, gateway
allow-list entries, artifact metadata, and documentation. The ordered procedure is
`../../sdkwork-specs/OEM_DEPLOYMENT_SPEC.md` §10 and
[Application Access Token Initialization](../../docs/runbooks/access-token-initialization.md) §6.

Rules:

- Never put a password, token, database URL, host, or port in a binding; use `*Ref`/`*Env` names.
- Never put an OEM anchor, brand, cluster, or `SDKWORK_OEM*` key in a shared topology override.
- One binding is materialized per build. Archive or package the artifact with the OEM key and
  binding digest before selecting another.
- A shared cluster or database profile requires `cluster.shared: true` and a documented isolation
  boundary in this file; the default is one cluster per customer.
