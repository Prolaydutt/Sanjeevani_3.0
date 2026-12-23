'use client';

import { LayoutProvider } from '@/context/layout-context';
import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import type { UserProfile } from '@/lib/api-client';

interface DashboardShellProps {
  user: UserProfile;
  children: React.ReactNode;
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  return (
    <LayoutProvider>
      <div className="flex min-h-screen bg-secondary/30">
        <AppSidebar user={user} />
        <div className="flex flex-1 flex-col min-w-0">
          <Header user={user} />
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </LayoutProvider>
  );
}
