'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { IconArrowLeft } from '@tabler/icons-react';
import { Button, Spinner, Text } from 'opub-ui';
import { getAssignmentOrganization } from '@/features/dashboard/utils/assignment-organization';
import { useAppSession } from '@/hooks/use-app-session';
import { useGraphQL } from '@/lib/graphql-client';
import { isActiveAssignmentStatus } from '@/constants';
import NewEvaluationContent from '../../../ai-maker/[orgId]/evaluations/components/NewEvaluationContent';
import { OrganizationContext } from '../../../ai-maker/[orgId]/OrganizationContext';

const GET_MY_ASSIGNMENTS_FOR_MODEL = `
  query GetMyAssignmentsForModel($modelId: String) {
    myAssignments(modelId: $modelId) {
      id
      organizationId
      organizationName
      organizationLogoUrl
      modelId
      modelName
      modelVersionId
      status
    }
  }
`;

type Assignment = {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationLogoUrl: string | null;
  modelId: string;
  modelName: string;
  modelVersionId: number;
  status: string;
};

const AuditorNewEvaluationPage = () => {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = params?.locale || 'en';
  const { request, isAuthenticated, isLoading: isSessionLoading } = useGraphQL();
  const { user } = useAppSession();

  const modelId = searchParams.get('modelId');
  const versionId = searchParams.get('versionId');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validAssignment, setValidAssignment] = useState<Assignment | null>(null);

  useEffect(() => {
    if (!isAuthenticated || isSessionLoading) return;

    const checkAssignment = async () => {
      if (!modelId) {
        setError('No model specified. Please select a model from your assignments.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const response = await request(GET_MY_ASSIGNMENTS_FOR_MODEL, {
          modelId,
        });

        const assignments = response?.myAssignments || [];

        const assignment = assignments.find((a: any) => {
          const statusValid = isActiveAssignmentStatus(a.status);
          if (versionId) {
            return statusValid && a.modelVersionId === parseInt(versionId);
          }
          return statusValid;
        });

        if (assignment) {
          setValidAssignment(assignment);
        } else {
          setError(
            "You don't have an accepted assignment for this model. Please accept the invitation first."
          );
        }
      } catch (err: any) {
        console.error('Error checking assignment:', err);
        setError(err?.message || 'Failed to verify assignment');
      } finally {
        setLoading(false);
      }
    };

    checkAssignment();
  }, [isAuthenticated, isSessionLoading, modelId, versionId, request]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <Spinner />
        <Text variant="bodySm" className="text-gray-600">
          Verifying your assignment...
        </Text>
      </div>
    );
  }

  if (error) {
    return (
      <>
        <div className="mb-6">
          <Link
            href={`/${locale}/dashboard/auditor`}
            className="text-purple-600 hover:text-purple-800 inline-flex items-center"
          >
            <IconArrowLeft size={18} className="mr-2" />
            Back to Dashboard
          </Link>
        </div>

        <div className="rounded-lg border border-gray-200 flex flex-col items-center justify-center bg-white py-20">
          <Text variant="bodyMd" className="text-red-600 mb-4">
            {error}
          </Text>
          <div className="flex gap-4">
            <Button kind="primary" onClick={() => router.push(`/${locale}/dashboard/auditor`)}>
              View My Assignments
            </Button>
            {modelId && (
              <Button
                kind="secondary"
                onClick={() => router.push(`/${locale}/dashboard/auditor/models/${modelId}`)}
              >
                View Model Details
              </Button>
            )}
          </div>
        </div>
      </>
    );
  }

  if (validAssignment) {
    // Render the evaluation form inline, with the inviting organisation's name and logo from the invitation
    return (
      <OrganizationContext.Provider
        value={{ organization: getAssignmentOrganization([validAssignment]), isLoading: false }}
      >
        <NewEvaluationContent orgId={validAssignment.organizationId} fromAuditor={true} />
      </OrganizationContext.Provider>
    );
  }

  return null;
};

export default AuditorNewEvaluationPage;
