import type { TeamSubscriptionMessages } from './i18n/index.ts';
import type { TeamSeatSource, TeamSeatState } from './services/teamSubscriptionService.ts';

type SeatAssignmentState = 'active' | 'suspended' | 'revoked';
type SeatClaimState = 'active' | 'released' | 'revoked';
type SeatChangeOutcome = 'success' | 'skipped' | 'failure';

export function seatSourceLabel(
  source: TeamSeatSource | null | undefined,
  messages: TeamSubscriptionMessages,
): string {
  switch (source) {
    case 'direct': return messages.sourceDirect;
    case 'dept_auto': return messages.sourceDeptAuto;
    case 'dept_login': return messages.sourceDeptLogin;
    case 'external': return messages.sourceExternal;
    case null:
    case undefined: return messages.sourceNone;
    default: return messages.sourceUnknown;
  }
}

export function firstSourceLabel(
  source: TeamSeatSource | null | undefined,
  messages: TeamSubscriptionMessages,
): string {
  return source === null || source === undefined ? messages.firstSourceUnknown : seatSourceLabel(source, messages);
}

export function seatStateLabel(state: TeamSeatState | undefined, messages: TeamSubscriptionMessages): string {
  return state === 'suspended' ? messages.seatStateSuspended : messages.seatStateActive;
}

export function assignmentStateLabel(state: SeatAssignmentState, messages: TeamSubscriptionMessages): string {
  switch (state) {
    case 'active': return messages.assignmentStateActive;
    case 'suspended': return messages.assignmentStateSuspended;
    case 'revoked': return messages.assignmentStateRevoked;
    default: return messages.outcomeUnknown;
  }
}

export function claimStateLabel(state: SeatClaimState, messages: TeamSubscriptionMessages): string {
  switch (state) {
    case 'active': return messages.claimStateActive;
    case 'released': return messages.claimStateReleased;
    case 'revoked': return messages.claimStateRevoked;
    default: return messages.outcomeUnknown;
  }
}

export function changeOutcomeLabel(outcome: SeatChangeOutcome, messages: TeamSubscriptionMessages): string {
  switch (outcome) {
    case 'success': return messages.outcomeSuccess;
    case 'skipped': return messages.outcomeSkipped;
    case 'failure': return messages.outcomeFailure;
    default: return messages.outcomeUnknown;
  }
}
