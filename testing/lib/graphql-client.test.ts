import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { act, renderHook } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGraphQL } from '@/lib/graphql-client';

const logout = vi.fn();
vi.mock('@/lib/auth', () => ({ logout: (...args: unknown[]) => logout(...args) }));
vi.mock('@/lib/rest-client', () => ({ getFreshToken: async () => 'token' }));
vi.mock('@/hooks/use-app-session', () => ({
  useAppSession: () => ({ status: 'authenticated', error: null }),
}));

// A person's own words, which happen to hold what the client signs people out on
const PROMPT = 'My visa says unauthorized, token expired. What now?';
const SAVE = 'mutation Save($text: String!) { save(text: $text) }';

let reply: { status: number; body: unknown };
const answer = (status: number, body: unknown) => {
  reply = { status, body };
};
const server = createServer((_request, response) => {
  const isText = typeof reply.body === 'string';
  response.writeHead(reply.status, { 'Content-Type': isText ? 'text/html' : 'application/json' });
  response.end(isText ? reply.body : JSON.stringify(reply.body));
});

async function failedSave(headers = {}) {
  const { result } = renderHook(() => useGraphQL());
  let error: unknown;
  await act(async () => {
    error = await result.current.request(SAVE, { text: PROMPT }, headers).catch((e) => e);
  });
  return error as Error;
}

describe('a failed request', () => {
  let logged: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  });
  afterAll(() => void server.close());

  beforeEach(() => {
    const { port } = server.address() as AddressInfo;
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', `http://127.0.0.1:${port}/graphql`);
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    logout.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([
    ['a gateway error page', 502, '<html>Bad gateway</html>'],
    ['a refused body', 400, { detail: 'Request too large' }],
    ['a GraphQL error', 200, { errors: [{ message: 'Something broke' }] }],
    [
      'a field the server does not know',
      200,
      {
        errors: [
          {
            message: `Variable '$input' got invalid value {'text': '${PROMPT}'}; Field 'x' is not defined.`,
          },
        ],
      },
    ],
  ])('never signs out or logs because of the words in it: %s', async (_name, status, body) => {
    answer(status, body);
    const error = await failedSave();

    expect(logout).not.toHaveBeenCalled();
    expect(error.message).not.toContain('visa');
    expect(JSON.stringify(logged.mock.calls)).not.toContain('visa');
  });

  it.each([401, 403])('still signs out when the server refuses the sign-in: %s', async (status) => {
    answer(status, 'no');
    await failedSave();
    expect(logout).toHaveBeenCalled();
  });

  it('still signs out when the server says the sign-in is not valid', async () => {
    answer(200, { errors: [{ message: 'Authentication required' }] });
    await failedSave();
    expect(logout).toHaveBeenCalled();
  });

  it('keeps what the server said', async () => {
    answer(200, { errors: [{ message: 'Name is too long' }] });
    expect((await failedSave()).message).toBe('GraphQL Error: Name is too long');
  });

  it('leaves a failure to reach the server as it is', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'http://127.0.0.1:1/graphql');
    // Extra headers make a new client, which reads the address again
    expect((await failedSave({ organization: 'org-1' })).message).toContain('ECONNREFUSED');
    expect(logout).not.toHaveBeenCalled();
  });
});
