/**
 * Whether a session organization id represents an organization-bound login
 * rather than the TENANT login's `0` sentinel. Kept in a tiny module so the
 * lazy service registry does not statically import the IAM feature chunk.
 */
export function isOrganizationSession(organizationId: string): boolean {
  const trimmed = organizationId.trim();
  return trimmed.length > 0 && trimmed !== '0';
}
