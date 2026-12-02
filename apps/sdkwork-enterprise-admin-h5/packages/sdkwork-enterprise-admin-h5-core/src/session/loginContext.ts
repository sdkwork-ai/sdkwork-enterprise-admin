export type H5LoginScope = 'TENANT' | 'ORGANIZATION';

export type H5LoginContextChallengeType =
  | 'LOGIN_CONTEXT_SELECTION'
  | 'ORGANIZATION_SELECTION';

export interface H5OrganizationChoice {
  readonly organizationId: string;
  readonly displayName?: string;
  readonly membershipKind?: string;
  readonly name?: string;
  readonly tenantId?: string;
}

export interface H5OrganizationSelectionRequired {
  readonly kind: 'organization-selection';
  readonly challengeType: H5LoginContextChallengeType;
  readonly organizations: readonly H5OrganizationChoice[];
  readonly expiresAt?: number | string;
}

export interface H5LoginContextChallenge {
  readonly challengeType: H5LoginContextChallengeType;
  readonly continuationToken: string;
  readonly organizations: readonly H5OrganizationChoice[];
  readonly expiresAt?: number | string;
}

function optionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

function optionalIdentifier(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return String(value);
  }
  return optionalString(value);
}

function normalizeRecord(value: unknown): Record<string, unknown> | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

// TODO(iam-contracts): the platform organization sentinel ("0") rule is owned by
// `@sdkwork/iam-contracts` (IAM_LOGIN_INTEGRATION_SPEC §5.1). The fork cannot be
// removed yet: that package transitively imports `@sdkwork/utils` TypeScript that
// Node's strip-only module loader rejects, so `pnpm test` here cannot load it.
// See REVIEW-20261202-enterprise-admin-iam-login-integration §6.
export function isLoginEligibleOrganizationId(value: string): boolean {
  const organizationId = value.trim();
  return Boolean(organizationId) && organizationId !== '0';
}

function normalizeOrganizationChoice(value: unknown): H5OrganizationChoice | undefined {
  const source = normalizeRecord(value);
  if (!source) return undefined;
  const organizationId = optionalIdentifier(source.organizationId)
    ?? optionalIdentifier(source.organization_id)
    ?? optionalIdentifier(source.id);
  if (!organizationId || !isLoginEligibleOrganizationId(organizationId)) return undefined;

  const displayName = optionalString(source.displayName) ?? optionalString(source.display_name);
  const membershipKind = optionalString(source.membershipKind) ?? optionalString(source.membership_kind);
  const name = optionalString(source.name);
  const tenantId = optionalIdentifier(source.tenantId) ?? optionalIdentifier(source.tenant_id);

  return {
    organizationId,
    ...(displayName ? { displayName } : {}),
    ...(membershipKind ? { membershipKind } : {}),
    ...(name ? { name } : {}),
    ...(tenantId ? { tenantId } : {}),
  };
}

function normalizeChallengeRecord(value: unknown): H5LoginContextChallenge | undefined {
  const source = normalizeRecord(value);
  if (!source) return undefined;
  const challengeType = optionalString(source.challengeType) ?? optionalString(source.challenge_type);
  if (challengeType !== 'LOGIN_CONTEXT_SELECTION' && challengeType !== 'ORGANIZATION_SELECTION') {
    return undefined;
  }

  const continuationToken = optionalString(source.continuationToken)
    ?? optionalString(source.continuation_token);
  if (!continuationToken) return undefined;

  const organizations = Array.isArray(source.organizations)
    ? source.organizations
      .map(normalizeOrganizationChoice)
      .filter((organization): organization is H5OrganizationChoice => Boolean(organization))
    : [];
  const expiresAt = typeof source.expiresAt === 'number' || typeof source.expiresAt === 'string'
    ? source.expiresAt
    : undefined;

  return {
    challengeType,
    continuationToken,
    organizations,
    ...(expiresAt !== undefined ? { expiresAt } : {}),
  };
}

export function normalizeH5LoginContextChallenge(
  value: unknown,
): H5LoginContextChallenge | undefined {
  const record = normalizeRecord(value);
  if (!record) return undefined;
  const data = normalizeRecord(record.data);
  const candidates = [record, record.session, record.item, data, data?.session, data?.item];
  for (const candidate of candidates) {
    const challenge = normalizeChallengeRecord(candidate);
    if (challenge) return challenge;
  }
  return undefined;
}

export function toH5OrganizationSelection(
  challenge: H5LoginContextChallenge,
): H5OrganizationSelectionRequired {
  return {
    kind: 'organization-selection',
    challengeType: challenge.challengeType,
    organizations: challenge.organizations,
    ...(challenge.expiresAt !== undefined ? { expiresAt: challenge.expiresAt } : {}),
  };
}
