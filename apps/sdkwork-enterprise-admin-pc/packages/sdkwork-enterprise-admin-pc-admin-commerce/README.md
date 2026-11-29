# @sdkwork/enterprise-admin-pc-admin-commerce

Read-only commercial order and payment review for the SDKWork Enterprise Admin PC surface.

## Scope

Order owns product orders and lifecycle events. Payment owns payment attempts and refunds. IAM enterprise
authorization orders remain a separate capability under `admin-iam`. This package owns no backend,
database, API contract, credentials, or business persistence.

## Public surface

`.` exports `CommercePage`, `createEnterpriseAdminCommerceService`, typed errors, and service view models.
The composition root injects the generated Order and Payment client namespaces directly, preserving class
prototype methods. All list operations use server-side offset pagination; malformed page metadata and
unsupported payment/refund status filters fail closed.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-commerce typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-commerce test
```
