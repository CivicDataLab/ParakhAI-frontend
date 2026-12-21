/**
 * The organisation an evaluator's model page belongs to, read from their own
 * invitations for that model.
 *
 * A model belongs to a single organisation, so its invitations all name the
 * same one; the page shows that organisation's name and logo beside the model.
 *
 * `orgIdToName` is the organisation the page names when it loads the model's
 * details, so the backend checks the model against the evaluator's invitations
 * there. The backend accepts that only from someone who has accepted an
 * invitation from the organisation, so while none is accepted (still pending,
 * declined or completed) it is null and the request names no organisation.
 *
 * Returns null when there are no invitations: the person wasn't invited to
 * evaluate this model, and the page shows them nothing of it.
 */
import { ASSIGNMENT_STATUS } from '@/constants';

export type AssignmentOrganizationSource = {
  organizationId: string;
  organizationName?: string | null;
  organizationLogoUrl?: string | null;
  status: string;
};

export type AssignmentOrganization = {
  id: string;
  name: string;
  logoUrl: string | null;
  orgIdToName: string | null;
};

const isAccepted = (status?: string | null) => status?.toUpperCase() === ASSIGNMENT_STATUS.ACCEPTED;

export function getAssignmentOrganization(
  assignments: AssignmentOrganizationSource[]
): AssignmentOrganization | null {
  const accepted = assignments.find((assignment) => isAccepted(assignment.status));
  const invitation = accepted ?? assignments[0];
  if (!invitation) return null;

  return {
    id: invitation.organizationId,
    name: invitation.organizationName ?? '',
    logoUrl: invitation.organizationLogoUrl ?? null,
    orgIdToName: accepted ? accepted.organizationId : null,
  };
}
