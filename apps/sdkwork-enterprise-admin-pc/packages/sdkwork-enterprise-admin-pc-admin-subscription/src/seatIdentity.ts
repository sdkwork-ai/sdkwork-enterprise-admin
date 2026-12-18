import type { TeamSeatAssignment } from '@sdkwork/membership-app-sdk';
import type { TeamSubscriptionMessages } from './i18n/index.ts';

export interface SeatIdentityField {
  readonly key: 'username' | 'oneId' | 'email' | 'phone';
  readonly label: string;
  readonly value: string;
}

function present(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Scoped identity projected by the membership service. When the backend
 * supplies any scoped field, the raw member id is never used as the display
 * name — this matters for restricted managers who cannot read the IAM roster.
 */
export function scopedSeatIdentityName(
  seat: Pick<TeamSeatAssignment, 'memberName' | 'memberUsername' | 'memberOneId' | 'memberEmail' | 'memberPhone'>,
  rosterName: string | undefined,
  messages: TeamSubscriptionMessages,
  userId: string,
): string {
  const scoped = present(seat.memberName)
    ?? present(seat.memberUsername)
    ?? present(seat.memberOneId)
    ?? present(seat.memberEmail)
    ?? present(seat.memberPhone);
  if (scoped !== undefined) return scoped;
  const fromRoster = present(rosterName);
  if (fromRoster !== undefined) return fromRoster;
  return messages.memberFallback.replace('{id}', userId);
}

export function scopedSeatIdentityFields(
  seat: Pick<TeamSeatAssignment, 'memberUsername' | 'memberOneId' | 'memberEmail' | 'memberPhone'>,
  messages: TeamSubscriptionMessages,
): readonly SeatIdentityField[] {
  const fields: SeatIdentityField[] = [];
  const username = present(seat.memberUsername);
  if (username !== undefined) fields.push({ key: 'username', label: messages.memberUsername, value: username });
  const oneId = present(seat.memberOneId);
  if (oneId !== undefined) fields.push({ key: 'oneId', label: messages.memberOneId, value: oneId });
  const email = present(seat.memberEmail);
  if (email !== undefined) fields.push({ key: 'email', label: messages.memberEmail, value: email });
  const phone = present(seat.memberPhone);
  if (phone !== undefined) fields.push({ key: 'phone', label: messages.memberPhone, value: phone });
  return fields;
}
