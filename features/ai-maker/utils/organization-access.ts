/**
 * Whether an organisation's AI Maker dashboard may be shown to the signed-in user.
 *
 * The backend returns an organisation's details only to its makers (members in
 * any role but auditor). It refuses outright anyone who doesn't belong to the
 * organisation at all, with the error "You don't have access to this
 * organization.". Either answer means the no-access screen, never the dashboard.
 * Any other failure (a network error, say) is not a refusal: the dashboard
 * renders as before and its own requests report the problem.
 *
 * Pass React Query's `isInitialLoading` as `isLoading`: in v4 a disabled query
 * (not signed in yet) reports `isLoading` forever.
 */
export type OrgDashboardAccess = 'loading' | 'allowed' | 'denied' | 'unknown';

const REFUSAL_MESSAGE = "you don't have access to this organization";

export function getOrgDashboardAccess(query: {
  isLoading: boolean;
  data?: unknown;
  error?: unknown;
}): OrgDashboardAccess {
  if (query.isLoading) return 'loading';
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : String(query.error);
    return message.toLowerCase().includes(REFUSAL_MESSAGE) ? 'denied' : 'unknown';
  }
  if (query.data === null) return 'denied';
  return query.data ? 'allowed' : 'unknown';
}
