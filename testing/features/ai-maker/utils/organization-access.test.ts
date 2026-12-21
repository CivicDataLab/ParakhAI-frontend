import { describe, expect, it } from 'vitest';
import { getOrgDashboardAccess } from '@/features/ai-maker/utils/organization-access';

describe('getOrgDashboardAccess', () => {
  it('waits while the organisation is loading', () => {
    expect(getOrgDashboardAccess({ isLoading: true })).toBe('loading');
  });

  it('shows the dashboard to a maker of the organisation', () => {
    expect(getOrgDashboardAccess({ isLoading: false, data: { id: '11', name: 'Acme Agri' } })).toBe(
      'allowed'
    );
  });

  it('denies an auditor, whom the backend answers with no organisation', () => {
    expect(getOrgDashboardAccess({ isLoading: false, data: null })).toBe('denied');
  });

  it('denies someone the backend refuses for not belonging to the organisation', () => {
    const error = new Error("GraphQL Error: You don't have access to this organization.");
    expect(getOrgDashboardAccess({ isLoading: false, error })).toBe('denied');
  });

  it('does not treat other failures as a refusal', () => {
    expect(getOrgDashboardAccess({ isLoading: false, error: new Error('Failed to fetch') })).toBe(
      'unknown'
    );
  });

  it('does not decide before the organisation has been asked for', () => {
    expect(getOrgDashboardAccess({ isLoading: false, data: undefined })).toBe('unknown');
  });
});
