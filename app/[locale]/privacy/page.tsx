import { notFound, redirect } from 'next/navigation';

// ParakhAI signs users in with CivicDataSpace accounts, so the privacy policy
// lives on DataSpace. The shared Keycloak login theme links to `<app>/privacy`,
// so forward that path to the DataSpace page.
const getDataspaceOrigin = (): string | null => {
  const configured = (
    process.env.NEXT_PUBLIC_DATASPACE_HOST ||
    process.env.NEXT_PUBLIC_AI_MAKER_URL ||
    ''
  ).trim();
  if (!configured) return null;

  try {
    // The env value may carry a path (e.g. `/dashboard`); only the origin is wanted.
    const href = /^https?:\/\//i.test(configured) ? configured : `https://${configured}`;
    return new URL(href).origin;
  } catch {
    return null;
  }
};

export default function PrivacyPage() {
  const dataspaceOrigin = getDataspaceOrigin();
  if (!dataspaceOrigin) {
    notFound();
  }

  redirect(`${dataspaceOrigin}/privacy`);
}
