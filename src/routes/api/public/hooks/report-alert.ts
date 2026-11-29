import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/hooks/report-alert')({
  server: { handlers: { POST: async ({ request }) => {
    const { handleReportAlert } = await import('@/lib/report-alert.server');
    return handleReportAlert(request);
  } } },
});
