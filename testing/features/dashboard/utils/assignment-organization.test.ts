import { describe, expect, it } from 'vitest';
import { getAssignmentOrganization } from '@/features/dashboard/utils/assignment-organization';

const invitation = (status: string, organizationId = '7') => ({
  organizationId,
  organizationName: 'Acme Agri',
  organizationLogoUrl: 'https://cdn.example.org/acme-agri.png',
  status,
});

describe('getAssignmentOrganization', () => {
  it('names the organisation once the evaluator has accepted an invitation from it', () => {
    expect(getAssignmentOrganization([invitation('ACCEPTED')])).toEqual({
      id: '7',
      name: 'Acme Agri',
      logoUrl: 'https://cdn.example.org/acme-agri.png',
      orgIdToName: '7',
    });
  });

  it.each(['PENDING', 'DECLINED', 'COMPLETED'])(
    'shows the organisation but names none while the only invitation is %s',
    (status) => {
      const organization = getAssignmentOrganization([invitation(status)]);
      expect(organization?.name).toBe('Acme Agri');
      expect(organization?.orgIdToName).toBeNull();
    }
  );

  it('names the organisation when any one of several invitations is accepted', () => {
    const organization = getAssignmentOrganization([
      invitation('DECLINED'),
      invitation('accepted'),
    ]);
    expect(organization?.orgIdToName).toBe('7');
  });

  it('gives no organisation to someone who was never invited', () => {
    expect(getAssignmentOrganization([])).toBeNull();
  });

  it('has no logo when the organisation has none', () => {
    const organization = getAssignmentOrganization([
      { organizationId: '7', organizationName: 'Acme Agri', status: 'ACCEPTED' },
    ]);
    expect(organization?.logoUrl).toBeNull();
  });
});
