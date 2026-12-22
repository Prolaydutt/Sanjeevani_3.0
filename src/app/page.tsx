import { AuthGuard } from '@/components/auth/auth-guard';
import DashboardHome from '@/components/dashboard/dashboard-home';

export default function HomePage() {
  return (
    <AuthGuard>
      <DashboardHome />
    </AuthGuard>
  );
}
