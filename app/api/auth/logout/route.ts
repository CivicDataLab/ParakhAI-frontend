import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/options';

export async function GET() {
  const session = await getServerSession(authOptions);
  const idToken = session?.id_token;
  const appUrl = process.env.NEXTAUTH_URL || '/';

  // Keycloak only skips its "Do you want to log out?" confirmation page when it
  // gets a valid id_token_hint (plus client_id). Without a usable token, skip the
  // Keycloak end-session call and send the user straight back to the app.
  if (session && idToken && session.error !== 'RefreshAccessTokenError') {
    const params = new URLSearchParams({
      id_token_hint: idToken,
      post_logout_redirect_uri: appUrl,
      client_id: process.env.KEYCLOAK_CLIENT_ID || '',
    });
    const url = `${process.env.AUTH_ISSUER}/protocol/openid-connect/logout?${params.toString()}`;

    return new Response(JSON.stringify({ url }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ url: appUrl }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
