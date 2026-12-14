'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertDialog, Text } from 'opub-ui';
import BreadCrumbs from '@/components/common/Breadcrumbs';
import { Loading } from '@/components/common/loading';
import { useGraphQL } from '@/lib/graphql-client';
import { useDashboardStore } from '@/stores';

const GET_MY_ORGANIZATIONS = `
  query GetMyOrganizations {
    myOrganizations {
      id
      name
      slug
      description
      logoUrl
    }
  }
`;

const UserDashboard = () => {
  const params = useParams();
  const locale = (params?.locale as string) || 'en';
  const router = useRouter();
  const { request, isAuthenticated } = useGraphQL();
  const { setAllEntityDetails } = useDashboardStore();

  const [organizations, setOrganizations] = useState<{ id: string }[]>([]);
  const [orgsLoading, setOrgsLoading] = useState(true);
  const [showRedirectPrompt, setShowRedirectPrompt] = useState(false);

  const aiMakerLink = `/${locale}/dashboard/ai-maker`;
  const inAppPath = aiMakerLink;
  const externalHost =
    process.env.NEXT_PUBLIC_DATASPACE_HOST || process.env.NEXT_PUBLIC_AI_MAKER_URL || '';
  const externalPath = '/dashboard/organization';

  const { addOrganizationUrl, externalUrl } = useMemo(() => {
    let builtExternalUrl = '';
    if (externalHost.trim() !== '') {
      const host = externalHost.replace(/\/$/, '');
      if (/\/dashboard$/.test(host)) {
        builtExternalUrl = `${host}${externalPath.replace(/^\/dashboard/, '')}`;
      } else {
        builtExternalUrl = `${host}${externalPath}`;
      }
    }
    return {
      externalUrl: builtExternalUrl,
      addOrganizationUrl: builtExternalUrl || inAppPath,
    };
  }, [externalHost, inAppPath]);

  useEffect(() => {
    const fetchOrgs = async () => {
      try {
        const response = await request(GET_MY_ORGANIZATIONS);
        const orgs = response?.myOrganizations || [];
        setOrganizations(orgs);
        setAllEntityDetails({ organizations: orgs });
      } catch (error) {
        console.error('Failed to fetch organizations:', error);
      } finally {
        setOrgsLoading(false);
      }
    };

    // Wait for the sign-in to finish before asking for the person's organisations
    if (isAuthenticated) {
      fetchOrgs();
    }
  }, [request, isAuthenticated, setAllEntityDetails]);

  const handleRoleCardClick = (event: React.MouseEvent<HTMLAnchorElement>, label: string) => {
    if (label === 'AI Maker' && !orgsLoading && organizations.length === 0) {
      event.preventDefault();
      setShowRedirectPrompt(true);
    }
  };

  const list = [
    {
      label: 'AI Maker',
      description: 'Connect AI models to run evaluations',
      icon: '/images/icons/topology-star-3.png',
      path: aiMakerLink,
    },
    {
      label: 'Evaluator',
      description: "Evaluate AI Models you've been invited to review",
      icon: '/images/icons/file-analytics.png',
      path: '/dashboard/auditor',
    },
  ];

  return (
    <>
      <BreadCrumbs
        data={[
          { href: '/', label: 'Home' },
          {
            href: '/dashboard',
            label: 'Evaluation Workspace',
          },
        ]}
      />

      {!isAuthenticated ? (
        <Loading />
      ) : (
        <div className="role-selection-container mx-auto max-w-7xl overflow-visible px-4 pb-10 pt-6 sm:px-6 md:px-8 lg:px-12 xl:px-32">
          <div className="flex flex-col items-start pt-4 sm:pt-6 md:pt-8">
            {/* Main Title */}
            <div className="role-selection-title mb-8 w-full text-left sm:mb-10 md:mb-12 lg:mb-16">
              <h1 className="text-2xl sm:text-3xl leading-tight font-bold text-[#0A0704] sm:leading-[40px] md:text-[32px]">
                Select Your Role
              </h1>
            </div>

            {/* Role Selection Cards */}
            <div className="role-cards-wrapper flex w-full flex-col justify-start gap-4 sm:gap-6 md:flex-row md:gap-8">
              {list.map((item, index) => {
                const isExternal =
                  item.path.startsWith('http://') || item.path.startsWith('https://');
                const card = (
                  <Link
                    href={item.path}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    onClick={(event) => handleRoleCardClick(event, item.label)}
                    className="role-card flex w-full flex-col items-center justify-center gap-2 rounded-[16px] border-2 border-secondaryGreen bg-secondaryGreen 
                               px-3 py-4 transition-all duration-300 
                               sm:w-auto sm:min-w-0 sm:flex-1 sm:gap-3 sm:px-4 sm:py-5 
                               lg:flex-1"
                  >
                    <div className="flex items-center justify-center">
                      <img
                        src={item.icon}
                        alt={item.label}
                        width={60}
                        height={60}
                        className="h-12 w-12 object-contain sm:h-14 sm:w-14 md:h-[60px] md:w-[60px]"
                      />
                    </div>
                    <Text
                      variant="headingLg"
                      className="text-gray-900 font-semibold text-lg sm:text-xl text-center"
                    >
                      {item.label}
                    </Text>
                    <Text variant="bodySm" className="text-gray-600 text-center">
                      {item.description}
                    </Text>
                  </Link>
                );

                return (
                  <div key={index} className="w-full sm:w-auto sm:min-w-0 sm:flex-1 lg:flex-1">
                    {card}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <AlertDialog open={showRedirectPrompt} onOpenChange={setShowRedirectPrompt}>
        <AlertDialog.Content
          title="Redirect to CivicDataSpace"
          primaryAction={
            {
              content: 'Yes, continue',
              onAction: () => {
                setShowRedirectPrompt(false);
                if (externalUrl) {
                  window.open(addOrganizationUrl, '_blank', 'noopener,noreferrer');
                } else {
                  router.push(addOrganizationUrl);
                }
              },
              className: 'bg-primaryPurple2 hover:bg-[#6849EE] text-white hover:text-white',
            } as any
          }
          secondaryActions={[
            {
              content: 'No',
              onAction: () => setShowRedirectPrompt(false),
              className: 'bg-primaryPurple2 hover:bg-[#6849EE] text-white hover:text-white',
            } as any,
          ]}
        >
          You are being redirected to CivicDataSpace to add an organisation. Do you want to
          continue?
        </AlertDialog.Content>
      </AlertDialog>
    </>
  );
};

export default UserDashboard;
