# Review — Seat Management Department Scope and Seat Administrator Role

Status: implemented this round
Owner: `sdkwork-enterprise-admin` (frontend-only integration) with owning module `sdkwork-iam`
(sdkwork-iam standard role catalog + seat reconcile semantics)
Date: 2026-12-16
Specs: `APP_SDK_INTEGRATION_SPEC.md`, `BACKEND_UI_SPEC.md`, `IAM_SPEC.md` §5.1,
`REVIEW-20261129-enterprise-admin-page-sdk-matrix.md` seats/roles rows,
prior rounds `REVIEW-20261130-seat-usage-commerce-alignment.md` and
`REVIEW-20261213-seat-management-full-capability.md`.

## 1. What was asked

Seat management (席位管理） must support two assignment shapes — one seat bound to a
single member, or bound through a department policy — over the WorkBuddy reference layout:

- an overview card with the seat name, total seats, assigned count and remaining seats;
- the allocation detail below it (assigned-member roster and department policies) with
  assign / manage / release operations;
- a sub-administrator whose department management scope is 全企业 sees every assigned
  member and can configure department policies;
- a new dedicated role, 席位管理员；
- seat shortage handling: release allocated seats first, or expand capacity from the
  overview card's 变配席位 action.

The allocation table supplied with the request:

| 方式 | 策略 | 时机 | 场景 |
| --- | --- | --- | --- |
| 指定成员 | 指定成员分配 | 分配后立即占用席位 | 精确控制到人（管理层、核心项目组） |
| 指定部门 | 自动分配 | 配置后立即为部门全部成员占用席位 | 部门成员均需使用，希望立即分配 |
| 指定部门 | 登录分配 | 部门成员首次登录应用时才占用席位 | 部门人数多、实际使用人数少，按需占用 |

Warm tips: department policies auto-apply to new department members; when a member
leaves the department, a seat granted through that policy is released; a member covered
by direct assignment and several department policies still occupies exactly one seat.

## 2. Q1–Q15 disposition

The seat page and the IAM backend already implemented the allocation engine in the
2026-11-30 / 2026-12-13 rounds (verified this round against the owning code, not just
the copy):

- **Q1/Q2 (what a seat is; one member = one seat).** `iam_reconcile_enterprise_seats`
  in `sdkwork-iam` only allocates to users with no active seat for the order
  (`NOT EXISTS` active seat), manual assignment is likewise unique per member/order,
  and the console picker excludes already-seated and blacklisted members. One member
  therefore occupies one seat regardless of how many policies cover them.
- **Q3 (who may use seat management).** Page gate `iam.enterprise_orders.read`; every
  mutation resolves `iam.enterprise_orders.manage` and the export resolves
  `iam.enterprise_seats.export` (`operation_permissions.rs`). The effective scope is
  server-resolved from the caller's role bindings (`resolve_enterprise_management_scope`:
  tenant / organization / department / department_and_children / self, deny bindings
  fail closed) and projected as `managementScope` on `enterpriseGrants.list`. This round
  adds the dedicated standard role that carries exactly those permission points (§3).
- **Q4 (自动分配 vs 登录分配）.** `allocation_type` `auto` allocates immediately to the
  department's active primary-assignment members; `login` allocates only when the
  authorization reconciliation runs with `include_login` (first sign-in authorization).
  Both are chosen per policy in the 指定部门 dialog, with the seat bar and notes from
  the reference screenshots.
- **Q5 (new department members).** Triggers on department assignment / membership
  inserts reconcile auto policies immediately; the policy stays in force, so new
  members are seated without re-configuration (capacity permitting, see Q6).
- **Q6 (partial department coverage).** Allocation stops at capacity
  (`EXIT WHEN v_active >= v_cap`); uncovered members simply hold no seat. The page
  shows the 席位已满 warning with release/resize guidance and keeps 分配席位 disabled
  until capacity returns.
- **Q7 (parent/child policies).** An existing ancestor policy blocks any descendant
  policy; an existing descendant policy blocks an ancestor policy of the same
  allocation type only (a different type may coexist, both applying to the child
  department's members under the one-seat rule). Enforced in IAM
  (`validate_policy_department`) and pre-checked in the console dialog
  (`seatPolicyModel.ts`) with the conflict copy.
- **Q8 (member deletion recycles seats).** Membership/assignment/user triggers call
  the reconcile function; the shipped baseline additionally releases manual seats when
  the tenant membership or user is no longer active (pinned by
  `enterprise_seat_management_postgres.rs`: deactivate tenant member → manual seat
  recycled; department change alone keeps the manual seat, matching the warm-tip
  wording that only policy-granted seats are recycled on leaving a department).
- **Q9 (release keeps member data).** Release only flips seat status; member and
  organization records are untouched (release dialog copy states this).
- **Q10 (delete policy vs release member).** Deleting a policy offers the disposition
  choice （同时释放已分配成员 / 保留并转为指定成员分配）; releasing a member keeps the
  policy in force for future members.
- **Q11 (批量释放 disabled).** The button stays disabled until at least one selectable
  row is checked; department-auto seats are never individually releasable (disabled
  with the policy hint), login seats warn about re-allocation on next sign-in.
- **Q12 (released seat reusable immediately).** Release returns capacity at once; the
  roster refresh restores the remaining count and re-enables assignment.
- **Q13/Q14 (stock migration).** Data-plane semantics owned by `sdkwork-iam`: existing
  manual assignments carry over as 指定成员分配； upgrading tenants converge on the
  suite order's seats through the same reconcile path. No console-side migration logic
  exists or is needed; nothing is fabricated locally.
- **Q15 (member insists they have no permission).** The roster search, allocation-method
  filter, department-policy tab and member-detail seat state are the排查 surface; a
  login-policy member is re-seated on next sign-in authorization when capacity exists.
  Expiry is surfaced by the overview/order warnings.

## 3. Changes this round

### Owning module `sdkwork-iam`

- `crates/sdkwork-iam-context-service/src/permission_standard.rs` (+ `lib.rs` re-export):
  new standard role code `org_seat_admin` （席位管理员 / Seat Administrator,
  organization surface), registered in `IAM_STANDARD_ROLE_CODES` and
  `IAM_STANDARD_ROLE_DEFINITIONS`, with a unit test.
- `crates/sdkwork-iam-bootstrap/src/role_catalog.rs`: grants for `org_seat_admin` —
  `iam:self`, `iam.enterprise_orders.read`, `iam.enterprise_orders.manage`,
  `iam.enterprise_seats.export`, `iam.organizations.read`, `iam.memberships.read`,
  `iam.departments.read`. No role/user/department administration, no commerce, no
  wildcard. Unit test pins both the inclusions and the forbidden prefixes.
- `iam/modules/iam-kernel/iam.module.manifest.json`: matching `roleGrantExtensions`
  entry (the manifest is the runtime materialization source; validated by
  `sdkwork-iam-module-registry`).
- Seeds: bootstrap catalog row (`004_iam_role_catalog_seed.sql`) and zh-CN/en-US
  display labels （席位管理员 / Seat Administrator) so provisioned tenants render the
  localized name.

Materialization needs no migration: standard roles are upserted per tenant from the
definitions + manifest at provisioning/bootstrap sync, and organization initialization
clones the presets into the organization (editable there, platform template read-only —
the same rule the console already applies).

### Console `sdkwork-enterprise-admin`

- `enterpriseAdminIamService.ts`: `org_seat_admin` joins `STANDARD_IAM_ROLE_CODES`
  (exported as `ORG_SEAT_ADMIN_ROLE_CODE`, also re-exported from the package index).
- `RoleMembersPanel.tsx`: for the seat-administrator role only, the member drawer
  renders the 部门管理范围 preset （全企业 / 成员所在部门和下级部门 / 特定部门） from the
  reference screenshots. The preset writes the existing binding fields
  (`scopeKind`/`scopeId`/`dataScopeKind`): 全企业 → tenant scope, or organization scope
  pinned to the role's organization for org clones; the department presets →
  `scopeKind=department` with `dataScopeKind=department_and_children` /
  `department`. The specific-department choice comes from the injected organization
  port's directory (new optional `organizationPort` threading
  RolesPage → RoleWorkspace → RoleMembersPanel → drawer, wired in
  `EnterpriseAdminConsole`); without a directory the raw identifier input remains.
  Switching from the enterprise preset clears a stale organization identifier.
  A stored binding whose shape no preset represents （仅本人） keeps the generic
  selects, so saving never silently widens it. The member table's scope column reads
  部门管理范围 for this role and labels rows by preset.
- i18n (zh-CN/en-US parity): `departmentScopeTitle`, `departmentScopeAll`,
  `departmentScopeOwnTree`, `departmentScopeSpecific`, `departmentScopeHint`,
  `selectDepartmentScope` in the roles catalog.
- `SeatPolicyDialog` notes: appended the two warm tips (auto-apply to new members /
  release on leaving the department; one seat per member across all coverage) as
  `policyAssignNote3/4` in both seat catalogs, after the two screenshot bullets.
- Docs: matrix decision-log row + seats-row scope sentence, completeness seats row.

No new SDK operation, route, or local persistence is introduced; the preset is a
presentation mapping over the existing `roleBindings.create/update` contract.

## 4. Scope behaviour matrix (server-resolved, unchanged semantics)

| Member binding for `org_seat_admin` | `managementScope` | Seat page |
| --- | --- | --- |
| tenant scope / tenant data scope | `tenant` | full roster, policy tab, 变配席位， blacklist |
| organization scope / organization data scope （全企业 for an org clone) | `organization` | full organization roster, policy tab, 变配席位 (order-bound), blacklist |
| department scope + `department_and_children` | `department_and_children` | in-scope roster only (scoped overview count), direct assign/release in scope, no policy tab, no resize |
| department scope + `department` （特定部门） | `department` | that department's roster only, same limits |
| no binding / deny binding | rejected server-side | permission-denied / empty-scope states, no fabricated data |

Department-policy configuration therefore stays tenant/organization-scoped, exactly
where the IAM backend's `can_manage_order` boundary already puts it; a department-scoped
seat administrator assigns and releases inside the scope but cannot create policies or
resize the order. This matches Q3's "仅可对自身部门管理范围内的部门或成员进行分配与释放"
for the operations a department scope is granted, and the request's statement that the
全企业 scope additionally 配置部门策略.

## 5. Verification (evidence)

IAM (`../sdkwork-iam`):

- `cargo test -p sdkwork-iam-context-service -p sdkwork-iam-bootstrap --lib` — pass
  (51 + 13 tests, including the two new seat-administrator tests; re-run green after
  the changes landed in `sdkwork-iam` commit `6e41c927`).
- `cargo test -p sdkwork-iam-module-registry --lib` — pass (6 tests, including
  bundled-module discovery/validation over the updated kernel manifest).
- `node --test tests/static/governance/iam-app-permission-surface-alignment.test.mjs` —
  fails on a pre-existing dirty-tree drift (`appAccessTokens.create` permission between
  route manifest and the modified OpenAPI yaml) in files this round does not touch;
  recorded here rather than silently absorbed.

Console (`apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam`):

- `node --test tests/enterpriseAdminIamService.test.mjs` — 36 pass (new assertions:
  `org_seat_admin` standard at tenant level, platform-standard read-only template,
  editable organization clone).
- `pnpm exec vitest run tests/rolesWorkspace.ui.test.tsx` — 57 pass, including the new
  seat-administrator binding test （预设默认全企业、特定部门需选部门且保存命令为
  department/department scope、列表回显部门管理范围）.
- `pnpm exec vitest run tests/seatsPage.ui.test.tsx` — 17 pass, 2 fail. The 2 failures
  are the pre-existing toast-migration expectations measured before this round
  (identical 17/2 baseline): operation feedback now goes to toasts while those two
  tests still look for the old inline text. Unrelated to this change; left to the
  toast round's owner.
- `node --test tests/iamI18n.test.mjs tests/seatWorkspace.test.mjs tests/seatAnalytics.test.mjs tests/rolesWorkspace.test.mjs`
  — 30 pass, 1 fail. The failure is the pre-existing dirty-tree `resourcesTab`
  legacy/canonical copy drift （权限设计 vs 角色资源管理） in files this round does not
  renounce; the new keys keep zh/en parity (asserted in the same run before the drift
  assertion) and add no legacy-key mismatch.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` — `own=0` (231 pre-existing
  external sibling errors, out of scope).

## 6. Residual risk / follow-ups

- The IAM PostgreSQL seat-reconcile integration suite was not re-run this round (no
  local database in this environment); the SQL semantics were verified by reading the
  shipped baseline + migration and the existing test expectations. Run
  `enterprise_seat_management_postgres` against a scratch database before deploying
  the IAM role-catalog change broadly.
- Existing tenants receive the `org_seat_admin` role row at their next standard-role
  materialization (provisioning/bootstrap sync); no backfill migration is required by
  the materializer design, but a tenant that never re-materializes will not show the
  role until then.
- 特定部门 binds one department per binding row (the IAM binding model); a seat
  administrator covering several departments holds one binding per department, and the
  server unions them into the management scope. The WorkBuddy multi-select single-row
  presentation is intentionally not replicated over a different data model.
