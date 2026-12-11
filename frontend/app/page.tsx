import { AppShell } from '@/components/shared/AppShell';
import { DashboardOverview } from '@/components/dashboard/DashboardOverview';

export default function HomePage() {
  return (
    <AppShell>
      <DashboardOverview />
    </AppShell>
  );
}
