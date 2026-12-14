'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Spinner, Text } from 'opub-ui';
import { useOrganizationDetails } from '@/features/ai-maker/api/use-organizations';
import { OrganizationContext } from '@/features/ai-maker/context/OrganizationContext';
import { getOrgDashboardAccess } from '@/features/ai-maker/utils/organization-access';
import WelcomeSection from '@/features/dashboard/components/WelcomeSection';
import BreadCrumbs from '@/components/common/Breadcrumbs';

export default function AIMakerLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const orgId = params?.orgId as string;
  const locale = params?.locale || 'en';

  const { data: organization, isLoading, isInitialLoading, error } = useOrganizationDetails(orgId);
  // Only the organisation's makers see its dashboard; auditors and outsiders get a no-access screen
  const access = getOrgDashboardAccess({ isLoading: isInitialLoading, data: organization, error });

  return (
    <OrganizationContext.Provider value={{ organization: organization ?? null, isLoading }}>
      <div className="flex min-h-screen flex-col overflow-x-visible bg-[var(--page-background)]">
        <BreadCrumbs
          data={[
            { href: '/', label: 'Home' },
            { href: '/dashboard', label: 'Evaluation Workspace' },
            { href: `/${locale}/dashboard/ai-maker`, label: 'AI Maker' },
            {
              href: `/${locale}/dashboard/ai-maker/${orgId}`,
              label: organization?.name || 'Dashboard',
            },
          ]}
        />
        <div className="flex w-full flex-1 overflow-x-visible px-4 pt-0 sm:px-6 md:pt-5 lg:px-10 lg:pt-0">
          <div className="flex h-full w-full flex-col gap-6 md:flex-row md:items-stretch md:gap-8">
            <div className="w-full flex-shrink-0 self-start max-md:self-center md:sticky md:top-4 md:w-auto lg:[&>.welcome-section]:min-h-[calc(100vh-120px)]">
              <WelcomeSection orgName={organization?.name} orgLogo={organization?.logoUrl} />
            </div>

            <div className="bg-gray-50 mt-6 h-full w-full min-w-0 max-w-full flex-1 overflow-x-auto p-4 sm:p-6 md:mt-0 lg:p-10">
              <div className="w-full min-w-0 max-lg:mx-auto max-lg:max-w-4xl">
                {access === 'loading' && (
                  <div className="flex justify-center py-20">
                    <Spinner />
                  </div>
                )}
                {access === 'denied' && (
                  <div className="rounded-lg border border-gray-200 flex flex-col items-center justify-center gap-4 bg-white py-20">
                    <Text variant="bodyMd">You don&apos;t have access to this organization.</Text>
                    <Link
                      href={`/${locale}/dashboard/ai-maker`}
                      className="text-purple-600 hover:text-purple-800"
                    >
                      Back to your organizations
                    </Link>
                  </div>
                )}
                {(access === 'allowed' || access === 'unknown') && children}
              </div>
            </div>
          </div>
        </div>
      </div>
    </OrganizationContext.Provider>
  );
}
