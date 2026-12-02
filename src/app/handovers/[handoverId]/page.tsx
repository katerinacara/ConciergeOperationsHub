import HandoverDetailClient from "./handover-detail-client";

export default async function HandoverDetailsPage({
  searchParams,
}: {
  searchParams: Promise<{ organization_id?: string | string[] }>;
}) {
  const { organization_id: value } = await searchParams;
  const organizationId = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  return <HandoverDetailClient organizationId={organizationId} />;
}
