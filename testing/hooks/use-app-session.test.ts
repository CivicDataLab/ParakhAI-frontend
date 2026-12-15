import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppSession } from '@/hooks/use-app-session';
import { useDashboardStore } from '@/stores';

const useSession = vi.fn();
vi.mock('next-auth/react', () => ({ useSession: () => useSession() }));

// A login token as Keycloak issues it; only its claims are read, never its signature
const tokenFor = (claims: Record<string, string>) =>
  [{ alg: 'RS256', typ: 'JWT' }, claims].map((part) => btoa(JSON.stringify(part))).join('.') +
  '.signature';

describe('useAppSession', () => {
  beforeEach(() => {
    useSession.mockReset();
  });

  it('starts with no stored profile, so nobody is a placeholder user', () => {
    expect(useDashboardStore.getState().userDetails).toBeNull();
  });

  it("takes the signed-in person's name and email from their own login token", () => {
    useSession.mockReturnValue({
      status: 'authenticated',
      data: {
        access_token: tokenFor({ email: 'asha@example.org', name: 'Asha Rao' }),
        user: { name: 'Session Name', email: 'session@example.org' },
      },
    });

    const { result } = renderHook(() => useAppSession());

    expect(result.current.user?.email).toBe('asha@example.org');
    expect(result.current.user?.name).toBe('Asha Rao');
    expect(result.current.user?.id).toBeNull();
  });

  it('has no user while signed out', () => {
    useSession.mockReturnValue({ status: 'unauthenticated', data: null });

    const { result } = renderHook(() => useAppSession());

    expect(result.current.user).toBeNull();
  });
});
