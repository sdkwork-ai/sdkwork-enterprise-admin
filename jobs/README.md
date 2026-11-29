# jobs

Scheduled jobs, queue bindings, batch descriptors, maintenance runbooks, and non-Rust job packages.

No job is defined at scaffold time. Worker implementations belong to the owning independent module; this frontend-only repository owns only schedule, binding, and operational descriptors (currently none).

Follow `../sdkwork-specs/EVENT_SPEC.md` and `../sdkwork-specs/OPERATIONS_SPEC.md`.
