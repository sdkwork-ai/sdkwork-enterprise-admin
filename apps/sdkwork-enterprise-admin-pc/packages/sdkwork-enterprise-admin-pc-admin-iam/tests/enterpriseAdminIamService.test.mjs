import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEnterpriseAdminIamConsolePort,
  createEnterpriseAdminIamService,
  EnterpriseAdminIamServiceError,
  EnterpriseAdminIamValidationError,
  generateRoleCode,
  IAM_ROLE_CODE_PATTERN,
  isPlatformStandardIamRole,
  isStandardIamRole,
  ORG_SEAT_ADMIN_ROLE_CODE,
  localizedRoleName,
  parseIamAuditEvent,
  parseIamPermission,
  parseIamRole,
  parseIamRoleBinding,
  parseIamUser,
  STANDARD_IAM_ROLE_CODES,
  toIamAuditRecord,
} from '../src/index.ts';

const pageInfo = {
  mode: 'offset',
  page: 1,
  pageSize: 20,
  totalItems: '1',
  totalPages: 1,
  hasMore: false,
};

const user = {
  id: 'iamu-1',
  userId: 'iamu-1',
  username: 'lin.zhiyuan',
  displayName: '林知远',
  status: 'active',
  email: 'lin@example.com',
  phone: '13800000000',
  lastLoginAt: '2026-11-28T09:00:00Z',
  createdAt: '2026-11-01T09:00:00Z',
};

const role = {
  id: 'iamr-1',
  roleId: 'iamr-1',
  code: 'department_admin',
  name: '部门管理员',
  status: 'active',
  roleClass: 'custom',
  standard: false,
  labels: { zh: '部门管理员' },
  descriptions: { 'zh-CN': '管理授权部门成员' },
};

const permission = {
  id: 'iamp-1', permissionId: 'iamp-1', code: 'iam.users.read', name: '查看用户', resource: 'users', action: 'read',
};

const roleBinding = {
  id: 'iamrb-1', roleId: 'iamr-1', roleCode: 'department_admin', principalKind: 'organization_membership',
  principalId: 'iamom-1', principalDisplayName: null, principalUsername: null, scopeKind: 'organization', scopeId: 'iamorg-1', effect: 'allow',
  dataScopeKind: 'department', effectiveFrom: null, effectiveTo: null, status: 'active',
};

const standardRole = { ...role, id: 'iamr-standard', roleId: 'iamr-standard', code: 'org_admin', standard: true };
const group = { id: 'iamgrp-1', code: 'engineering', name: 'Engineering', organizationId: 'iamorg-1', status: 'active' };
const serviceAccount = { id: 'iamsa-1', code: 'release-bot', name: 'Release bot', organizationId: 'iamorg-1', status: 'active' };

const enterpriseOrder = {
  id: 'iaeo-1', orderNo: 'EO-2026-001', applicationId: 'sdkwork-enterprise-admin', enterpriseTenantId: 'iamtenant-1', enterpriseOrganizationId: 'iamorg-1', enterpriseName: '示例企业', authorizationMode: 'seat', managementScope: 'organization', seatName: '企业专业版', seatCount: 20, activeSeatCount: 7, durationMonths: 12, orderStatus: 'active', expiresAt: '2027-11-28T00:00:00Z',
};
const enterpriseSeat = {
  id: 'iaes-1', orderId: 'iaeo-1', applicationId: 'sdkwork-enterprise-admin', userId: 'iamu-1', displayName: '林知远', organizationId: 'iamorg-1', allocationMethod: 'manual', blacklisted: false, seatStatus: 'active', assignedBy: 'iamu-admin', assignedAt: '2026-11-28T09:00:00Z', releasedBy: null, releasedAt: null,
};
const enterpriseSeatPolicy = {
  id: 'iaesp-1', tenantId: 'iamtenant-1', orderId: 'iaeo-1', applicationId: 'sdkwork-enterprise-admin',
  organizationId: 'iamorg-1', departmentId: 'iamd-1', departmentName: '产品部', allocationType: 'auto',
  createdBy: 'iamu-admin', createdAt: '2026-11-28T09:00:00Z', updatedAt: null,
};
const enterpriseOrderEvent = {
  id: 'iaeev-1', orderId: 'iaeo-1', eventType: 'seat_assigned', actorKind: 'enterprise_admin',
  actorId: 'iamu-admin', payload: { userId: 'iamu-1' }, createdAt: '2026-11-28T09:00:00Z',
};
const enterpriseSeatBlacklistEntry = {
  id: 'iaesb-1', tenantId: 'iamtenant-1', orderId: 'iaeo-1', applicationId: 'sdkwork-enterprise-admin',
  userId: 'iamu-2', displayName: '周宁', oneIdId: null, departmentName: '产品部', reason: '离职', createdBy: 'iamu-admin', createdAt: '2026-11-28T09:00:00Z',
};

const auditEvent = {
  id: 'iamae-1',
  auditEventId: 'iamae-1',
  action: 'iam.user.update',
  resourceType: 'iam_user',
  resourceId: 'iamu-1',
  actorUserId: 'iamu-admin',
  actorName: '林知远',
  environment: 'production',
  createdAt: '2026-11-28T09:00:00Z',
};

function createApis(overrides = {}) {
  const calls = [];
  const apis = {
    users: {
      async list(params) {
        calls.push(['users.list', params]);
        return { items: [user], pageInfo };
      },
      async create(body) {
        calls.push(['users.create', body]);
        return { ...user, id: 'iamu-2', userId: 'iamu-2' };
      },
      async update(userId, body) {
        calls.push(['users.update', userId, body]);
        return { ...user, ...body };
      },
      async delete(userId) {
        calls.push(['users.delete', userId]);
      },
    },
    roles: {
      async list(params) {
        calls.push(['roles.list', params]);
        return { items: [role], pageInfo };
      },
      async retrieve(roleId) {
        calls.push(['roles.retrieve', roleId]);
        return roleId === standardRole.id ? standardRole : role;
      },
      async create(body) {
        calls.push(['roles.create', body]);
        return { ...role, id: 'iamr-2', roleId: 'iamr-2', ...body };
      },
      async update(roleId, body) {
        calls.push(['roles.update', roleId, body]);
        return { ...role, ...body };
      },
      async delete(roleId) {
        calls.push(['roles.delete', roleId]);
      },
      menuPolicy: {
        async retrieve(roleId) {
          calls.push(['roles.menuPolicy.retrieve', roleId]);
          return {
            roleId,
            entries: [
              { targetKind: 'default', targetId: '*', visibility: 'locked' },
              { targetKind: 'page', targetId: 'roles', visibility: 'hidden' },
            ],
          };
        },
        async update(roleId, body) {
          calls.push(['roles.menuPolicy.update', roleId, body]);
          return { roleId, entries: body.entries };
        },
      },
      permissions: {
        async list(roleId, params) {
          calls.push(['roles.permissions.list', roleId, params]);
          return { items: [permission], pageInfo };
        },
        async create(roleId, body) {
          calls.push(['roles.permissions.create', roleId, body]);
          return { ...permission, ...body };
        },
        async delete(roleId, permissionId) {
          calls.push(['roles.permissions.delete', roleId, permissionId]);
        },
      },
    },
    permissions: {
      async list(params) {
        calls.push(['permissions.list', params]);
        return { items: [permission], pageInfo };
      },
      resources: {
        async list(params) {
          calls.push(['permissions.resources.list', params]);
          return { items: [{ resource: permission.resource, permissionCount: '1' }], pageInfo };
        },
      },
    },
    roleBindings: {
      async list(params) {
        calls.push(['roleBindings.list', params]);
        return { items: [roleBinding], pageInfo };
      },
      async create(body) {
        calls.push(['roleBindings.create', body]);
        return { ...roleBinding, ...body, id: 'iamrb-2' };
      },
      async update(roleBindingId, body) {
        calls.push(['roleBindings.update', roleBindingId, body]);
        return { ...roleBinding, ...body, id: roleBindingId };
      },
      async delete(roleBindingId) {
        calls.push(['roleBindings.delete', roleBindingId]);
      },
    },
    auditEvents: {
      async list(params) {
        calls.push(['auditEvents.list', params]);
        return { items: [auditEvent], pageInfo };
      },
      async retrieve(auditEventId) {
        calls.push(['auditEvents.retrieve', auditEventId]);
        return {
          ...auditEvent,
          payload: {
            before: { status: 'locked' },
            after: { status: 'active' },
            dropped: () => 'not plain data',
            missing: undefined,
            nested: { list: [1, 'two', null, () => 'not plain data'] },
          },
        };
      },
    },
    groups: {
      async list(params) {
        calls.push(['groups.list', params]);
        return { items: [group], pageInfo };
      },
    },
    serviceAccounts: {
      async list(params) {
        calls.push(['serviceAccounts.list', params]);
        return { items: [serviceAccount], pageInfo };
      },
    },
    organizationMemberships: {
      async list(params) {
        calls.push(['organizationMemberships.list', params]);
        return { items: [{
          id: 'iamom-1', membershipId: 'iamom-1', userId: 'iamu-1', organizationId: 'iamorg-1',
          displayName: '林知远', username: 'lin.zhiyuan', email: 'lin@example.com', phone: null,
        }], pageInfo };
      },
    },
    enterpriseGrants: {
      async list(tenantId, params) {
        calls.push(['enterpriseGrants.list', tenantId, params]);
        return { items: [enterpriseOrder], pageInfo };
      },
    },
    enterpriseOrders: {
      async update(tenantId, orderId, body) {
        calls.push(['enterpriseOrders.update', tenantId, orderId, body]);
        return { ...enterpriseOrder, ...body };
      },
      async subscribe(tenantId, body) {
        calls.push(['enterpriseOrders.subscribe', tenantId, body]);
        return { ...enterpriseOrder, ...body, enterpriseTenantId: tenantId };
      },
      events: {
        async list(tenantId, applicationId, orderId, params) {
          calls.push(['enterpriseOrders.events.list', tenantId, applicationId, orderId, params]);
          return { items: [enterpriseOrderEvent], pageInfo };
        },
      },
    },
    enterpriseApplications: {
      async list(tenantId, params) {
        calls.push(['enterpriseApplications.list', tenantId, params]);
        return { items: [{ publisherTenantId: 'publisher-1', applicationId: 'app-1', displayName: 'App One' }], pageInfo };
      },
    },
    enterpriseSeats: {
      async list(tenantId, orderId, params) {
        calls.push(['enterpriseSeats.list', tenantId, orderId, params]);
        return { items: [enterpriseSeat], pageInfo };
      },
      async create(tenantId, orderId, body) {
        calls.push(['enterpriseSeats.create', tenantId, orderId, body]);
        return { ...enterpriseSeat, ...body };
      },
      async delete(tenantId, orderId, seatId) {
        calls.push(['enterpriseSeats.delete', tenantId, orderId, seatId]);
      },
      async bulkRelease(tenantId, orderId, body) {
        calls.push(['enterpriseSeats.bulkRelease', tenantId, orderId, body]);
        return { items: body.items.map((item) => ({ seatId: item.seatId, success: true })), allOrNothing: true };
      },
      async export(tenantId, orderId, body) {
        calls.push(['enterpriseSeats.export', tenantId, orderId, body]);
        return { fileName: 'seats.csv', csv: '姓名,部门\n林知远,产品部' };
      },
    },
    enterpriseSeatPolicies: {
      async list(tenantId, orderId, params) {
        calls.push(['enterpriseSeatPolicies.list', tenantId, orderId, params]);
        return { items: [enterpriseSeatPolicy], pageInfo };
      },
      async create(tenantId, orderId, body) {
        calls.push(['enterpriseSeatPolicies.create', tenantId, orderId, body]);
        return { ...enterpriseSeatPolicy, ...body };
      },
      async update(tenantId, orderId, policyId, body) {
        calls.push(['enterpriseSeatPolicies.update', tenantId, orderId, policyId, body]);
        return { ...enterpriseSeatPolicy, ...body };
      },
      async delete(tenantId, orderId, policyId, params) {
        calls.push(['enterpriseSeatPolicies.delete', tenantId, orderId, policyId, params]);
      },
    },
    enterpriseSeatBlacklist: {
      async list(tenantId, orderId, params) {
        calls.push(['enterpriseSeatBlacklist.list', tenantId, orderId, params]);
        return { items: [enterpriseSeatBlacklistEntry], pageInfo };
      },
      async create(tenantId, orderId, body) {
        calls.push(['enterpriseSeatBlacklist.create', tenantId, orderId, body]);
        return { ...enterpriseSeatBlacklistEntry, ...body };
      },
      async delete(tenantId, orderId, entryId) {
        calls.push(['enterpriseSeatBlacklist.delete', tenantId, orderId, entryId]);
      },
    },
    roleTemplates: {
      async list(params) {
        calls.push(['roleTemplates.list', params]);
        return {
          items: [
            {
              id: 'iamrt-1', code: 'internet-company', industryCode: 'internet',
              industryName: '互联网科技', industryNameEn: 'Internet & technology',
              name: '互联网科技公司角色', nameEn: 'Internet company roles',
              description: '互联网行业角色规划', descriptionEn: 'Internet role plan',
              status: 'active', sortOrder: 10, builtIn: true,
              items: [{
                roleCode: 'product_manager', name: '产品负责人', nameEn: 'Product Manager',
                description: '', descriptionEn: '', sortOrder: 0,
                permissionPatterns: ['ai.*', 'apps.app_center.read'],
              }],
            },
            { id: 'iamrt-2', code: 'old', industryCode: 'general', industryName: '通用', name: '旧角色模板', status: 'disabled', sortOrder: 0, builtIn: false, items: [] },
          ],
          pageInfo,
        };
      },
      async apply(templateId, body) {
        calls.push(['roleTemplates.apply', templateId, body]);
        return {
          templateId, templateCode: 'internet-company', organizationId: 'iamorg-1',
          created: [{ roleId: 'iamr-new', roleCode: 'product_manager', name: 'Product Manager', permissionPatterns: ['ai.*'] }],
          existing: [], permissionGrants: 12,
        };
      },
    },
    ...overrides,
  };
  return { apis, calls };
}

const query = { collectionId: 'accounts', keyword: '', status: 'all', category: 'all', page: 1, pageSize: 8 };

test('lists active industry role templates and applies one through the IAM catalog', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis, { organizationId: 'iamorg-1' });
  const templates = await service.listRoleTemplates();
  assert.equal(templates.length, 1);
  assert.equal(templates[0].code, 'internet-company');
  assert.equal(templates[0].builtIn, true);
  assert.deepEqual(templates[0].items[0].permissionPatterns, ['ai.*', 'apps.app_center.read']);
  const applied = await service.applyRoleTemplate(templates[0].id);
  assert.equal(applied.templateCode, 'internet-company');
  assert.equal(applied.organizationId, 'iamorg-1');
  assert.equal(applied.created[0].roleCode, 'product_manager');
  assert.equal(applied.permissionGrants, 12);
  assert.deepEqual(calls[calls.length - 1], ['roleTemplates.apply', 'iamrt-1', {}]);
});

test('parses IAM DTOs without inventing organization or permission fields', () => {
  assert.deepEqual(parseIamUser(user), {
    id: 'iamu-1', username: 'lin.zhiyuan', displayName: '林知远', status: 'active',
    email: 'lin@example.com', phone: '13800000000',
    lastLoginAt: '2026-11-28T09:00:00Z', createdAt: '2026-11-01T09:00:00Z',
  });
  assert.deepEqual(parseIamRole(role), {
    id: 'iamr-1', code: 'department_admin', name: '部门管理员', status: 'active',
    organizationId: '0',
    roleClass: 'custom', standard: false, labels: { zh: '部门管理员' },
    descriptions: { 'zh-CN': '管理授权部门成员' },
  });
  assert.deepEqual(parseIamAuditEvent(auditEvent), {
    id: 'iamae-1', action: 'iam.user.update', resourceType: 'iam_user', resourceId: 'iamu-1',
    actorUserId: 'iamu-admin', actorName: '林知远', environment: 'production', createdAt: '2026-11-28T09:00:00Z',
  });
  assert.equal(parseIamAuditEvent({ ...auditEvent, actorName: undefined }).actorName, null);
  assert.deepEqual(parseIamPermission(permission), {
    id: 'iamp-1', code: 'iam.users.read', name: '查看用户', resource: 'users', action: 'read',
  });
  assert.deepEqual(parseIamRoleBinding(roleBinding), roleBinding);
  assert.throws(() => parseIamRoleBinding({ ...roleBinding, effect: 'inherit' }), EnterpriseAdminIamValidationError);
  assert.throws(() => parseIamRoleBinding({ ...roleBinding, principalId: ' ' }), EnterpriseAdminIamValidationError);
  assert.equal(isStandardIamRole(parseIamRole({ ...role, code: 'org_admin', standard: false })), true);
  for (const code of [
    'app_creator',
    'app_guest',
    'org_merchant_admin',
    'org_commerce_operator',
    'org_marketing_operator',
    'org_customer_service',
    'org_content_creator',
    'org_live_host',
    'org_moderator',
    'org_ai_operator',
    'org_data_analyst',
    'org_team_seat_admin',
    'platform_security_admin',
    'platform_auditor',
    'platform_support',
    'platform_commerce_operator',
    'platform_media_operator',
    'platform_moderator',
    'platform_ai_operator',
    'platform_data_analyst',
    'platform_developer',
    'open_platform_developer',
    'platform_ops',
    'platform_finance',
    'platform_content_operator',
  ]) {
    assert.equal(STANDARD_IAM_ROLE_CODES.has(code), true, code);
    assert.equal(isStandardIamRole(parseIamRole({ ...role, code, standard: false })), true, code);
  }
  // The seat administrator is a platform standard role: its tenant-level
  // template stays read-only here, while the organization clone stamped at
  // organization initialization remains editable by the organization.
  assert.equal(ORG_SEAT_ADMIN_ROLE_CODE, 'org_seat_admin');
  const seatAdminTemplate = parseIamRole({ ...role, code: 'org_seat_admin', organizationId: '0', standard: false });
  assert.equal(isStandardIamRole(seatAdminTemplate), true);
  assert.equal(isPlatformStandardIamRole(seatAdminTemplate), true);
  const seatAdminClone = parseIamRole({ ...role, code: 'org_seat_admin', organizationId: 'iamorg-1', standard: false });
  assert.equal(isStandardIamRole(seatAdminClone), true);
  assert.equal(isPlatformStandardIamRole(seatAdminClone), false);
  const auditRecord = toIamAuditRecord(parseIamAuditEvent(auditEvent));
  assert.equal(auditRecord.status, 'unknown');
  assert.equal(auditRecord.owner, '林知远');
  assert.deepEqual(auditRecord.meta, ['iamu-1', 'production', 'iamu-admin']);
  assert.equal(toIamAuditRecord(parseIamAuditEvent({ ...auditEvent, actorName: null })).owner, 'iamu-admin');
});

test('maps server pagination and status without client tenant selectors', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const result = await service.listUsers({ page: 2, pageSize: 20, keyword: '林', status: 'inactive' });
  assert.equal(result.total, 1);
  assert.equal(result.page, 1);
  assert.equal(result.items[0]?.subtitle, 'lin.zhiyuan');
  assert.equal(result.items[0]?.status, 'active');
  assert.deepEqual(calls[0], ['users.list', { page: 2, pageSize: 20, q: '林', status: 'disabled' }]);
  assert.ok(!('tenantId' in calls[0][1]));
});

test('binds organization member queries to the organization selected during login', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis, { organizationId: 'iamorg-2' });
  const result = await service.listOrganizationMembers({ page: 1, pageSize: 8, keyword: '', status: 'all' });
  assert.equal(result.items[0].membershipId, 'iamom-1');
  assert.deepEqual(calls[0], ['organizationMemberships.list', { page: 1, pageSize: 8, organizationId: 'iamorg-2' }]);

  await assert.rejects(
    service.listOrganizationMembers({ page: 1, pageSize: 8, keyword: '', status: 'all' }, 'iamorg-1'),
    /outside the signed-in organization/,
  );
  assert.equal(calls.length, 1);
});

test('fails closed when organization member queries have no selected organization context', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(
    service.listOrganizationMembers({ page: 1, pageSize: 8, keyword: '', status: 'all' }),
    /organization context/,
  );
  assert.equal(calls.length, 0);
});

test('sends only evidenced users and roles command fields', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await service.createUser({ username: 'lin.zhiyuan', displayName: '林知远', email: 'lin@example.com', initialPassword: 'password123' });
  await service.createRole({ code: 'department_admin', nameEn: 'Department Admin', nameZh: '部门管理员' });
  assert.deepEqual(calls[0], ['users.create', {
    username: 'lin.zhiyuan', displayName: '林知远', email: 'lin@example.com', initialPassword: 'password123',
  }]);
  assert.deepEqual(calls[1], ['roles.create', {
    code: 'department_admin', name: 'Department Admin',
    labels: { 'en-US': 'Department Admin', 'zh-CN': '部门管理员' },
  }]);
});

test('rejects invalid IAM commands before SDK dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.createUser({ username: '', displayName: '' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRole({ code: '', nameEn: '', nameZh: '' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRole({ code: 'department_admin', nameEn: 'Department Admin', nameZh: '' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRole({ code: 'Department_Admin', nameEn: 'Department Admin', nameZh: '部门管理员' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRole({ code: 'department-admin', nameEn: 'Department Admin', nameZh: '部门管理员' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateRole('iamr-1', { nameZh: '  ' }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateUser('iamu-1', {}), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateRole('iamr-1', {}), EnterpriseAdminIamValidationError);
  await assert.rejects(service.grantRolePermission('iamr-1', ' '), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);
});

test('preserves the server-side role assignment projection on permission pages', async () => {
  const { apis, calls } = createApis();
  apis.permissions.list = async (params) => {
    calls.push(['permissions.list', params]);
    return { items: [{ ...permission, assigned: true }], pageInfo };
  };
  const service = createEnterpriseAdminIamService(apis);
  const result = await service.listPermissions({ page: 1, pageSize: 8, resource: 'iam.roles', roleId: 'iamr-1' });
  assert.equal(result.items[0].assigned, true);
  assert.deepEqual(calls, [['permissions.list', { page: 1, pageSize: 8, resource: 'iam.roles', roleId: 'iamr-1' }]]);
});

test('loads grouped permission resources through the generated SDK with server pagination', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const result = await service.listPermissionResources({ page: 2, pageSize: 8, keyword: 'users' });
  assert.deepEqual(result.items, [{ resource: 'users', permissionCount: 1 }]);
  assert.equal(result.total, 1);
  assert.deepEqual(calls, [['permissions.resources.list', { page: 2, pageSize: 8, q: 'users' }]]);
});

test('retrieves roles and paginates the permission catalog and role permissions through IAM', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const roleResult = await service.listRoles({ page: 2, pageSize: 16, keyword: '部门' });
  assert.equal(roleResult.items[0].code, 'department_admin');
  assert.equal(roleResult.total, 1);
  assert.equal((await service.retrieveRole('iamr-1')).id, 'iamr-1');
  const catalog = await service.listPermissions({ page: 3, pageSize: 20, keyword: 'users' });
  assert.equal(catalog.items[0].code, 'iam.users.read');
  const assigned = await service.listRolePermissions('iamr-1', { page: 4, pageSize: 8, keyword: 'read' });
  assert.equal(assigned.items[0].id, 'iamp-1');
  await service.grantRolePermission('iamr-1', 'iamp-1');
  await service.revokeRolePermission('iamr-1', 'iamp-1');
  assert.deepEqual(calls.map(([name]) => name), [
    'roles.list', 'roles.retrieve', 'permissions.list', 'roles.permissions.list',
    'roles.retrieve', 'roles.permissions.create', 'roles.retrieve', 'roles.permissions.delete',
  ]);
  assert.deepEqual(calls[0][1], { page: 2, pageSize: 16, q: '部门' });
  assert.deepEqual(calls[2][1], { page: 3, pageSize: 20, q: 'users' });
  assert.deepEqual(calls[3], ['roles.permissions.list', 'iamr-1', { page: 4, pageSize: 8, q: 'read' }]);
  assert.deepEqual(calls[5], ['roles.permissions.create', 'iamr-1', { permissionId: 'iamp-1' }]);
  assert.deepEqual(calls[7], ['roles.permissions.delete', 'iamr-1', 'iamp-1']);
});

test('retrieves and replaces role menu policies through IAM with parsed entries', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const policy = await service.retrieveRoleMenuPolicy('iamr-1');
  assert.deepEqual(policy, {
    roleId: 'iamr-1',
    entries: [
      { targetKind: 'default', targetId: '*', visibility: 'locked' },
      { targetKind: 'page', targetId: 'roles', visibility: 'hidden' },
    ],
  });
  const replaced = await service.replaceRoleMenuPolicy('iamr-1', [
    { targetKind: 'group', targetId: 'settings', visibility: 'hidden' },
  ]);
  assert.deepEqual(replaced.entries, [{ targetKind: 'group', targetId: 'settings', visibility: 'hidden' }]);
  assert.deepEqual(calls.map(([name]) => name), ['roles.menuPolicy.retrieve', 'roles.retrieve', 'roles.menuPolicy.update']);
  assert.deepEqual(calls[2], ['roles.menuPolicy.update', 'iamr-1', {
    entries: [{ targetKind: 'group', targetId: 'settings', visibility: 'hidden' }],
  }]);
  // Standard preset roles reject replacement before dispatch.
  await assert.rejects(
    service.replaceRoleMenuPolicy(standardRole.id, []),
    /Menu policies of system preset roles cannot be modified/,
  );
});

test('loads role members by backend role filter with server pagination and performs CRUD', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const members = await service.listRoleBindings('iamr-1', { page: 2, pageSize: 16, keyword: 'iamom' });
  assert.equal(members.items[0].principalId, 'iamom-1');
  assert.equal(members.total, 1);
  assert.deepEqual(calls[0], ['roleBindings.list', { page: 2, pageSize: 16, q: 'iamom', roleId: 'iamr-1' }]);
  const created = await service.createRoleBinding('iamr-1', {
    principalKind: 'organization_membership', principalId: ' iamom-2 ', scopeKind: 'tenant', scopeId: 'ignored',
    effect: 'deny', dataScopeKind: 'self', effectiveFrom: '2026-12-01T08:00:00+08:00', effectiveTo: null,
  });
  assert.equal(created.id, 'iamrb-2');
  assert.deepEqual(calls[1], ['roleBindings.create', {
    roleId: 'iamr-1', principalKind: 'organization_membership', principalId: 'iamom-2', scopeKind: 'tenant', scopeId: '0',
    effect: 'deny', dataScopeKind: 'self', effectiveFrom: '2026-12-01T00:00:00.000Z', effectiveTo: null,
  }]);
  await service.updateRoleBinding('iamrb-2', { effect: 'allow', effectiveFrom: null });
  assert.deepEqual(calls[2], ['roleBindings.update', 'iamrb-2', { effect: 'allow', effectiveFrom: null }]);
  await service.deleteRoleBinding('iamrb-2');
  assert.deepEqual(calls[3], ['roleBindings.delete', 'iamrb-2']);
});

test('rejects invalid role membership commands before dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.listRoleBindings(' ', { page: 1, pageSize: 8 }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRoleBinding('iamr-1', {
    principalKind: 'organization_membership', principalId: '', scopeKind: 'organization', scopeId: 'iamorg-1',
  }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.createRoleBinding('iamr-1', {
    principalKind: 'organization_membership', principalId: 'iamom-1', scopeKind: 'department', scopeId: 'dept-1',
    effectiveFrom: '2026-12-02T00:00:00Z', effectiveTo: '2026-12-01T00:00:00Z',
  }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateRoleBinding('iamrb-1', {}), EnterpriseAdminIamValidationError);
  await assert.rejects(service.deleteRoleBinding(' '), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);
});

test('maps role membership conflicts without exposing backend transport details', async () => {
  const conflict = Object.assign(new Error('duplicate or SoD response'), { httpStatus: 409 });
  const { apis } = createApis({ roleBindings: {
    async list() { return { items: [], pageInfo }; },
    async create() { throw conflict; },
    async update() { throw conflict; },
    async delete() { throw conflict; },
  } });
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.createRoleBinding('iamr-1', {
    principalKind: 'organization_membership', principalId: 'iamom-1', scopeKind: 'organization', scopeId: 'iamorg-1',
  }), (reason) => reason.code === 'CONFLICT' && reason.cause === conflict);
});

test('protects standard roles before every mutation dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.updateRole(standardRole.id, { nameEn: 'Modify' }), /read-only/);
  await assert.rejects(service.deleteRole(standardRole.id), /cannot be deleted/);
  await assert.rejects(service.grantRolePermission(standardRole.id, 'iamp-1'), /cannot be modified/);
  await assert.rejects(service.revokeRolePermission(standardRole.id, 'iamp-1'), /cannot be modified/);
  assert.deepEqual(calls, [
    ['roles.retrieve', standardRole.id], ['roles.retrieve', standardRole.id],
    ['roles.retrieve', standardRole.id], ['roles.retrieve', standardRole.id],
  ]);
});

test('updates custom roles with code, bilingual names and evidenced status', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const updated = await service.updateRole('iamr-1', { code: 'department_admin_v2', nameEn: 'Department Admin', nameZh: '部门管理员', status: 'disabled' });
  assert.equal(updated.status, 'disabled');
  assert.deepEqual(calls, [
    ['roles.retrieve', 'iamr-1'],
    ['roles.update', 'iamr-1', {
      code: 'department_admin_v2', name: 'Department Admin',
      labels: { 'en-US': 'Department Admin', 'zh-CN': '部门管理员' },
      status: 'disabled',
    }],
  ]);
});

test('updates custom roles with a Chinese-name-only label patch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await service.updateRole('iamr-1', { nameZh: '部门管理负责人' });
  assert.deepEqual(calls, [
    ['roles.retrieve', 'iamr-1'],
    ['roles.update', 'iamr-1', { labels: { 'zh-CN': '部门管理负责人' } }],
  ]);
});

test('generates role codes from the English name with a random suffix', () => {
  const generated = generateRoleCode('Department Admin');
  assert.match(generated, /^department_admin_[a-z0-9]{8}$/);
  assert.match(generated, IAM_ROLE_CODE_PATTERN);
  assert.match(generateRoleCode('  Weird---Name!! 2026 '), /^weird_name_2026_[a-z0-9]{8}$/);
  assert.match(generateRoleCode('部门管理员'), /^role_[a-z0-9]{8}$/);
  assert.match(generateRoleCode(''), /^role_[a-z0-9]{8}$/);
  assert.match(generateRoleCode('123 ops'), /^role_123_ops_[a-z0-9]{8}$/);
  assert.notEqual(generateRoleCode('Department Admin'), generateRoleCode('Department Admin'));
});

test('resolves the localized role name with canonical fallbacks', () => {
  const bilingual = parseIamRole({
    ...role, name: 'Department Admin',
    labels: { 'en-US': 'Department Admin', 'zh-CN': '部门管理员' },
  });
  assert.equal(localizedRoleName(bilingual, 'en-US'), 'Department Admin');
  assert.equal(localizedRoleName(bilingual, 'zh-CN'), '部门管理员');
  const unlabeled = parseIamRole({ ...role, name: 'Department Admin', labels: {} });
  assert.equal(localizedRoleName(unlabeled, 'zh-CN'), 'Department Admin');
  assert.equal(localizedRoleName(unlabeled, 'en-US'), 'Department Admin');
});

test('uses enterprise grants and server-side seat status pagination', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const orders = await service.listEnterpriseOrders('iamtenant-1', { page: 2, pageSize: 20, keyword: 'EO' });
  assert.equal(orders.items[0].seatCount, 20);
  assert.equal(orders.items[0].authorizationMode, 'seat');
  const seats = await service.listSeats('iamtenant-1', 'iaeo-1', { page: 3, pageSize: 8, keyword: '林' }, 'active');
  assert.equal(seats.total, 1);
  await service.assignSeat('iamtenant-1', 'iaeo-1', 'iamu-1', 'iamorg-1');
  await service.releaseSeat('iamtenant-1', 'iaeo-1', 'iaes-1');
  assert.deepEqual(calls, [
    ['enterpriseGrants.list', 'iamtenant-1', { page: 2, pageSize: 20, q: 'EO', authorizationMode: 'seat' }],
    ['enterpriseSeats.list', 'iamtenant-1', 'iaeo-1', { page: 3, pageSize: 8, q: '林', status: 'active' }],
    ['enterpriseSeats.create', 'iamtenant-1', 'iaeo-1', { userId: 'iamu-1', organizationId: 'iamorg-1' }],
    ['enterpriseSeats.delete', 'iamtenant-1', 'iaeo-1', 'iaes-1'],
  ]);
});

test('dispatches paginated policy, blocklist, bulk release, export and resize commands', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await service.listSeatPolicies('iamtenant-1', 'iaeo-1', { page: 2, pageSize: 8 });
  await service.createSeatPolicy('iamtenant-1', 'iaeo-1', { departmentId: 'iamd-1', allocationType: 'auto' });
  await service.updateSeatPolicy('iamtenant-1', 'iaeo-1', 'iaesp-1', { allocationType: 'login' });
  await service.deleteSeatPolicy('iamtenant-1', 'iaeo-1', 'iaesp-1', 'keep');
  await service.listSeatBlacklist('iamtenant-1', 'iaeo-1', { page: 3, pageSize: 8, keyword: '周' });
  await service.addSeatBlacklistEntry('iamtenant-1', 'iaeo-1', { userId: 'iamu-2', reason: ' 离职 ' });
  await service.removeSeatBlacklistEntry('iamtenant-1', 'iaeo-1', 'iaesb-1');
  const released = await service.bulkReleaseSeats('iamtenant-1', 'iaeo-1', { items: [{ seatId: 'iaes-1' }] });
  assert.equal(released.allOrNothing, true);
  const exported = await service.exportSeats('iamtenant-1', 'iaeo-1', { status: 'active', keyword: ' 林 ' });
  assert.equal(exported.fileName, 'seats.csv');
  await service.updateEnterpriseOrder('iamtenant-1', 'iaeo-1', { seatName: ' 专业版 ', seatCount: 30 });
  const subscribed = await service.subscribeEnterpriseOrder('iamtenant-1', { publisherTenantId: 'publisher-1', applicationId: 'app-1', seatName: ' 专业版 ', seatCount: 30, durationMonths: 6 });
  assert.equal(subscribed.orderStatus, 'active');
  const applications = await service.listEnterpriseApplications('iamtenant-1', { page: 1, pageSize: 20, keyword: 'App' });
  assert.equal(applications.items[0].displayName, 'App One');
  assert.deepEqual(calls, [
    ['enterpriseSeatPolicies.list', 'iamtenant-1', 'iaeo-1', { page: 2, pageSize: 8 }],
    ['enterpriseSeatPolicies.create', 'iamtenant-1', 'iaeo-1', { departmentId: 'iamd-1', allocationType: 'auto' }],
    ['enterpriseSeatPolicies.update', 'iamtenant-1', 'iaeo-1', 'iaesp-1', { allocationType: 'login' }],
    ['enterpriseSeatPolicies.delete', 'iamtenant-1', 'iaeo-1', 'iaesp-1', { disposition: 'keep' }],
    ['enterpriseSeatBlacklist.list', 'iamtenant-1', 'iaeo-1', { page: 3, pageSize: 8, q: '周' }],
    ['enterpriseSeatBlacklist.create', 'iamtenant-1', 'iaeo-1', { userId: 'iamu-2', reason: '离职' }],
    ['enterpriseSeatBlacklist.delete', 'iamtenant-1', 'iaeo-1', 'iaesb-1'],
    ['enterpriseSeats.bulkRelease', 'iamtenant-1', 'iaeo-1', { items: [{ seatId: 'iaes-1' }] }],
    ['enterpriseSeats.export', 'iamtenant-1', 'iaeo-1', { status: 'active', q: '林' }],
    ['enterpriseOrders.update', 'iamtenant-1', 'iaeo-1', { seatName: '专业版', seatCount: 30 }],
    ['enterpriseOrders.subscribe', 'iamtenant-1', { publisherTenantId: 'publisher-1', applicationId: 'app-1', seatName: '专业版', seatCount: 30, durationMonths: 6 }],
    ['enterpriseApplications.list', 'iamtenant-1', { page: 1, pageSize: 20, q: 'App' }],
  ]);
});

test('rejects invalid seat management commands before SDK dispatch', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.bulkReleaseSeats('iamtenant-1', 'iaeo-1', { items: [] }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.bulkReleaseSeats('iamtenant-1', 'iaeo-1', { items: [{ seatId: 'iaes-1' }, { seatId: 'iaes-1' }] }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.addSeatBlacklistEntry('iamtenant-1', 'iaeo-1', { userId: 'iamu-2', reason: 'x'.repeat(501) }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.subscribeEnterpriseOrder('iamtenant-1', { publisherTenantId: 'publisher-1', applicationId: 'app-1', seatCount: 0, durationMonths: 12 }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.subscribeEnterpriseOrder('iamtenant-1', { publisherTenantId: 'publisher-1', applicationId: 'app-1', seatCount: 5, durationMonths: 9 }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateEnterpriseOrder('iamtenant-1', 'iaeo-1', { seatCount: 1_000_001 }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.updateEnterpriseOrder('iamtenant-1', 'iaeo-1', { seatName: 'x'.repeat(101) }), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);
});

test('lists enterprise order events through the tenant, application and order scope', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const events = await service.listOrderEvents('iamtenant-1', 'sdkwork-enterprise-admin', 'iaeo-1', { page: 2, pageSize: 8, keyword: 'seat' });
  assert.equal(events.items[0].eventType, 'seat_assigned');
  assert.equal(events.items[0].actorKind, 'enterprise_admin');
  assert.deepEqual(events.items[0].payload, { userId: 'iamu-1' });
  assert.deepEqual(calls, [['enterpriseOrders.events.list', 'iamtenant-1', 'sdkwork-enterprise-admin', 'iaeo-1', { page: 2, pageSize: 8, q: 'seat' }]]);
  await assert.rejects(service.listOrderEvents('iamtenant-1', '  ', 'iaeo-1', { page: 1, pageSize: 8 }), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 1);
});

test('loads real organization members for scoped seat assignment', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis, { organizationId: 'iamorg-1' });
  const members = await service.listOrganizationMembers({ page: 1, pageSize: 30, keyword: '林' }, 'iamorg-1');
  assert.equal(members.items[0].displayName, '林知远');
  assert.deepEqual(calls, [[
    'organizationMemberships.list',
    { page: 1, pageSize: 30, q: '林', organizationId: 'iamorg-1' },
  ]]);
});

test('loads all supported role principal types through their generated SDK namespaces', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis, { organizationId: 'iamorg-1' });
  const query = { page: 1, pageSize: 8, keyword: ' eng ' };
  const { listRolePrincipalCandidates } = service;
  const membership = await listRolePrincipalCandidates('organization_membership', query);
  const user = await service.listRolePrincipalCandidates('user', query);
  const group = await service.listRolePrincipalCandidates('group', query);
  const serviceAccount = await service.listRolePrincipalCandidates('service_account', query);
  assert.deepEqual(membership.items[0], {
    id: 'iamom-1', kind: 'organization_membership', displayName: '林知远',
    subtitle: 'lin.zhiyuan · lin@example.com', organizationId: 'iamorg-1',
  });
  assert.equal(user.items[0].id, 'iamu-1');
  assert.equal(user.items[0].kind, 'user');
  assert.equal(group.items[0].id, 'iamgrp-1');
  assert.equal(group.items[0].subtitle, 'engineering');
  assert.equal(serviceAccount.items[0].id, 'iamsa-1');
  assert.equal(serviceAccount.items[0].subtitle, 'release-bot');
  assert.deepEqual(calls, [
    ['organizationMemberships.list', { page: 1, pageSize: 8, q: 'eng', organizationId: 'iamorg-1' }],
    ['organizationMemberships.list', { page: 1, pageSize: 8, q: 'eng', organizationId: 'iamorg-1' }],
    ['groups.list', { page: 1, pageSize: 8, q: 'eng' }],
    ['serviceAccounts.list', { page: 1, pageSize: 8, q: 'eng' }],
  ]);
});

test('rejects invalid enterprise seat DTOs and commands before dispatch', async () => {
  const { apis, calls } = createApis({
    enterpriseGrants: { async list() { return { items: [{ ...enterpriseOrder, seatCount: 0 }], pageInfo }; } },
  });
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.listEnterpriseOrders('iamtenant-1', { page: 1, pageSize: 20 }), EnterpriseAdminIamValidationError);
  await assert.rejects(service.assignSeat(' ', 'iaeo-1', 'iamu-1'), EnterpriseAdminIamValidationError);
  await assert.rejects(service.releaseSeat('iamtenant-1', 'iaeo-1', ' '), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);
});

test('maps SDK failures to typed errors with locale-neutral diagnostics', async () => {
  const { apis } = createApis({
    users: {
      async list() { throw new Error('non-open-api request requires Access-Token before request dispatch'); },
      async create() { throw new Error('must not create'); },
      async update() { throw new Error('must not update'); },
      async delete() { throw new Error('must not delete'); },
    },
  });
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.listUsers({ page: 1, pageSize: 8 }), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminIamServiceError);
    assert.equal(reason.code, 'AUTH_REQUIRED');
    assert.equal(reason.message, 'The session has no valid access token. Sign in again and retry.');
    assert.equal(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(reason.message), false, 'diagnostics must stay locale-neutral');
    assert.ok(reason.cause instanceof Error);
    return true;
  });
});

test('console adapter delegates non-IAM collections and settings unchanged', async () => {
  const { apis } = createApis();
  const delegated = [];
  const delegate = {
    async list(value) { delegated.push(['list', value]); return { items: [], total: 0, page: 1, pageSize: 8 }; },
    async create(collectionId, values) { delegated.push(['create', collectionId, values]); return {}; },
    async update(value) { delegated.push(['update', value]); return value; },
    async remove(collectionId, ids) { delegated.push(['remove', collectionId, ids]); },
    async readSettings() { delegated.push(['readSettings']); return { values: {} }; },
    async saveSettings(values) { delegated.push(['saveSettings', values]); return { values }; },
  };
  const port = createEnterpriseAdminIamConsolePort(delegate, apis);
  await port.list({ ...query, collectionId: 'models' });
  await port.create('models', { title: '模型' });
  await port.readSettings();
  await port.saveSettings({ companyName: '企业' });
  assert.deepEqual(delegated.map(([name]) => name), ['list', 'create', 'readSettings', 'saveSettings']);
});

test('describes only IAM operations and filters supported by the backend', () => {
  const { apis } = createApis();
  const port = createEnterpriseAdminIamConsolePort({
    async list() { return { items: [], total: 0, page: 1, pageSize: 8 }; },
    async create() { return {}; },
    async update(value) { return value; },
    async remove() {},
    async readSettings() { return { values: {} }; },
    async saveSettings(values) { return { values }; },
    describeCollection(collectionId) {
      return { source: 'preview', canCreate: true, canUpdate: true, canRemove: true, canSearch: true, canFilterStatus: true, canFilterCategory: collectionId !== 'models' };
    },
  }, apis);

  assert.deepEqual(port.describeCollection('accounts'), {
    source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
    canSearch: true, canFilterStatus: true, canFilterCategory: false,
  });
  assert.deepEqual(port.describeCollection('roles'), {
    source: 'backend', canCreate: true, canUpdate: true, canRemove: true,
    canSearch: true, canFilterStatus: false, canFilterCategory: false,
  });
  assert.deepEqual(port.describeCollection('admin-logs'), {
    source: 'backend', canCreate: false, canUpdate: false, canRemove: false,
    canSearch: true, canFilterStatus: false, canFilterCategory: false,
  });
  assert.equal(port.describeCollection('models')?.canFilterCategory, false);
});

test('console adapter routes IAM list, create, update, delete and keeps audit read-only', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminIamConsolePort({
    async list() { throw new Error('must not delegate IAM list'); },
    async create() { throw new Error('must not delegate IAM create'); },
    async update() { throw new Error('must not delegate IAM update'); },
    async remove() { throw new Error('must not delegate IAM remove'); },
    async readSettings() { return { values: {} }; },
    async saveSettings(values) { return { values }; },
  }, apis);

  const users = await port.list(query);
  const created = await port.create('accounts', { title: '林知远', subtitle: 'lin.zhiyuan', email: 'lin@example.com' });
  await port.update({ ...users.items[0], title: '林知远（更新）' });
  await port.remove('accounts', [created.id]);
  const roles = await port.list({ ...query, collectionId: 'roles' });
  const createdRole = await port.create('roles', { title: 'Auditor', titleZh: '审计员', code: 'auditor' });
  await port.update({ ...createdRole, title: 'Auditor updated', subtitle: 'auditor_v2' });
  await port.remove('roles', [createdRole.id]);
  assert.equal(roles.items[0].subtitle, 'department_admin');
  const audits = await port.list({ ...query, collectionId: 'admin-logs' });
  await assert.rejects(port.create('admin-logs', { title: 'x' }), EnterpriseAdminIamValidationError);
  await assert.rejects(port.update(audits.items[0]), /read-only/);

  assert.deepEqual(calls.map(([name]) => name), [
    'users.list', 'users.create', 'users.update', 'users.delete', 'roles.list', 'roles.create',
    'roles.retrieve', 'roles.update', 'roles.retrieve', 'roles.delete', 'auditEvents.list',
  ]);
});

test('console adapter maps member phone fields and does not activate unknown statuses', async () => {
  const { apis, calls } = createApis();
  const port = createEnterpriseAdminIamConsolePort({
    async list() { throw new Error('must not delegate IAM list'); },
    async create() { throw new Error('must not delegate IAM create'); },
    async update() { throw new Error('must not delegate IAM update'); },
    async remove() { throw new Error('must not delegate IAM remove'); },
    async readSettings() { return { values: {} }; },
    async saveSettings(values) { return { values }; },
  }, apis);

  await port.create('accounts', { title: '林知远', subtitle: 'lin.zhiyuan', meta1: '13800000000' });
  assert.equal(calls[0][1].phone, '13800000000');
  const users = await port.list(query);
  await port.update({ ...users.items[0], status: 'unknown', title: '林知远（更新）' });
  assert.ok(!('status' in calls[2][2]));
  const roles = await port.list({ ...query, collectionId: 'roles' });
  await port.update({ ...roles.items[0], status: 'unknown', title: '部门管理员（更新）' });
  assert.ok(!('status' in calls[5][2]));
});

test('retrieves one audit event through the generated SDK and keeps the raw payload as plain data', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  const detail = await service.retrieveAuditEvent('iamae-1');
  assert.deepEqual(detail, {
    id: 'iamae-1',
    action: 'iam.user.update',
    resourceType: 'iam_user',
    resourceId: 'iamu-1',
    actorUserId: 'iamu-admin',
    actorName: '林知远',
    environment: 'production',
    createdAt: '2026-11-28T09:00:00Z',
    payload: {
      before: { status: 'locked' },
      after: { status: 'active' },
      nested: { list: [1, 'two', null, null] },
    },
  });
  assert.equal(typeof detail.payload.dropped, 'undefined');
  assert.deepEqual(calls, [['auditEvents.retrieve', 'iamae-1']]);
});

test('falls back to the requested audit event id and honours the server identity', async () => {
  const withoutId = createApis({
    auditEvents: {
      async list() { return { items: [], pageInfo }; },
      async retrieve() { return { action: 'iam.role.update', resourceType: 'iam_role' }; },
    },
  });
  const requested = await createEnterpriseAdminIamService(withoutId.apis).retrieveAuditEvent('iamae-requested');
  assert.equal(requested.id, 'iamae-requested');
  assert.deepEqual(requested.payload, { action: 'iam.role.update', resourceType: 'iam_role' });

  const serverIdentity = createApis({
    auditEvents: {
      async list() { return { items: [], pageInfo }; },
      async retrieve() { return { auditEventId: 'iamae-server', action: 'iam.role.update', resourceType: 'iam_role' }; },
    },
  });
  const identified = await createEnterpriseAdminIamService(serverIdentity.apis).retrieveAuditEvent('iamae-requested');
  assert.equal(identified.id, 'iamae-server');
});

test('rejects blank audit event ids and non-plain detail responses before projecting fields', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await assert.rejects(service.retrieveAuditEvent('   '), EnterpriseAdminIamValidationError);
  await assert.rejects(service.retrieveAuditEvent(''), EnterpriseAdminIamValidationError);
  assert.equal(calls.length, 0);

  for (const response of [[auditEvent], 'iam.user.update', null, 42]) {
    const malformed = createApis({
      auditEvents: {
        async list() { return { items: [], pageInfo }; },
        async retrieve() { return response; },
      },
    });
    await assert.rejects(
      createEnterpriseAdminIamService(malformed.apis).retrieveAuditEvent('iamae-1'),
      EnterpriseAdminIamValidationError,
    );
  }
});

test('passes the organization scope to the IAM roles list only when scoped', async () => {
  const { apis, calls } = createApis();
  const service = createEnterpriseAdminIamService(apis);
  await service.listRoles({ page: 1, pageSize: 20 });
  await service.listRoles({ page: 1, pageSize: 20, organizationScope: 'current-organization' });
  await service.listRoles({ page: 2, pageSize: 10, organizationScope: 'system' });
  assert.deepEqual(calls, [
    ['roles.list', { page: 1, pageSize: 20 }],
    ['roles.list', { page: 1, pageSize: 20, organizationScope: 'current_organization' }],
    ['roles.list', { page: 2, pageSize: 10, organizationScope: 'system' }],
  ]);
});

test('keeps enterprise-owned standard clones editable and deletable while platform standards stay read-only', async () => {
  const { apis, calls } = createApis();
  const enterpriseClone = { ...role, id: 'iamr-clone', roleId: 'iamr-clone', code: 'org_admin', standard: false, organizationId: 'iamorg-1' };
  const platformStandard = { ...standardRole, organizationId: '0' };
  apis.roles.retrieve = async (roleId) => {
    calls.push(['roles.retrieve', roleId]);
    if (roleId === enterpriseClone.id) return enterpriseClone;
    if (roleId === platformStandard.id) return platformStandard;
    return role;
  };
  const service = createEnterpriseAdminIamService(apis);
  await service.updateRole(enterpriseClone.id, { nameEn: 'Org Admin Renamed', nameZh: 'Organization Admin' });
  await service.deleteRole(enterpriseClone.id);
  await assert.rejects(service.updateRole(platformStandard.id, { nameEn: 'Nope' }), /read-only/);
  await assert.rejects(service.deleteRole(platformStandard.id), /cannot be deleted/);
  assert.deepEqual(calls.map(([name]) => name), [
    'roles.retrieve', 'roles.update',
    'roles.retrieve', 'roles.delete',
    'roles.retrieve',
    'roles.retrieve',
  ]);
});

test('maps audit event detail failures to typed IAM errors', async () => {
  const notFound = Object.assign(new Error('audit event missing'), { httpStatus: 404 });
  const forbidden = Object.assign(new Error('audit event denied'), { httpStatus: 403 });
  for (const [error, code] of [[notFound, 'NOT_FOUND'], [forbidden, 'PERMISSION_DENIED']]) {
    const { apis } = createApis({
      auditEvents: {
        async list() { return { items: [], pageInfo }; },
        async retrieve() { throw error; },
      },
    });
    await assert.rejects(createEnterpriseAdminIamService(apis).retrieveAuditEvent('iamae-1'), (reason) => {
      assert.ok(reason instanceof EnterpriseAdminIamServiceError);
      assert.equal(reason.code, code);
      assert.equal(reason.cause, error);
      return true;
    });
  }
});

test('maps an organization-scope 40304 rejection to ORGANIZATION_LOGIN_REQUIRED', async () => {
  const organizationScope = Object.assign(new Error('organization context required'), {
    code: 'FORBIDDEN',
    httpStatus: 403,
    problem: { status: 403, code: 40304, detail: 'an active organization context is required' },
  });
  const { apis } = createApis({
    auditEvents: {
      async list() { return { items: [], pageInfo }; },
      async retrieve() { throw organizationScope; },
    },
  });
  await assert.rejects(createEnterpriseAdminIamService(apis).retrieveAuditEvent('iamae-1'), (reason) => {
    assert.ok(reason instanceof EnterpriseAdminIamServiceError);
    assert.equal(reason.code, 'ORGANIZATION_LOGIN_REQUIRED');
    return true;
  });
});
