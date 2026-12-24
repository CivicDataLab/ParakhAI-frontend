/**
 * A failed GraphQL request as an error that holds only what the server said.
 *
 * graphql-request puts the whole request into its error message: the query and its variables, so a
 * person's own prompts. That message is logged and searched for sign-out words, so a prompt saying
 * "unauthorized" would sign its author out. A server that refuses a variable also repeats its value,
 * so that part is cut too. `response` keeps its status, which is what a refused sign-in is told by.
 * An error without a response (the server couldn't be reached) is returned as it is.
 */
type ServerError = { message: string; extensions?: { code?: string } };
type ServerResponse = { status?: number; errors?: ServerError[] };

const REPEATED_VALUE = / got invalid value [\s\S]*/;

export function withoutRequest(error: unknown): Error & { response?: ServerResponse } {
  const failed = error as Error & { response?: ServerResponse };
  if (!failed?.response) return failed;

  const { status, errors } = failed.response;
  const said = Array.isArray(errors)
    ? errors.map((e) => ({
        ...e,
        message: e.message?.replace(REPEATED_VALUE, ' was refused') ?? '',
      }))
    : undefined;
  const message = said
    ? `GraphQL Error: ${said.map((e) => e.message).join('; ')}`
    : `The server answered with an error (${status})`;
  return Object.assign(new Error(message), { response: { status, errors: said } });
}
