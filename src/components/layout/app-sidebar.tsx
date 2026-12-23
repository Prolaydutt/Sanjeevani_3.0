'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  HeartPulse,
  LayoutDashboard,
  Pill,
  FileText,
  LogOut,
  Clipboard,
  Settings,
  Shuffle,
  MapPin,
  IndianRupee,
  ShieldCheck,
  Stethoscope,
  LifeBuoy,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useLayout } from '@/context/layout-context';
import { cn } from '@/lib/utils';
import { apiClient, type UserProfile } from '@/lib/api-client';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/dashboard/medicines', label: 'Compare Medicines', icon: Shuffle },
  { href: '/dashboard/biodata', label: 'Health Tracking', icon: Clipboard },
  { href: '/dashboard/medications', label: 'Medications', icon: Pill },
  { href: '/dashboard/reports', label: 'Documents', icon: FileText },
  { href: '/dashboard/prescriptions', label: 'Prescriptions', icon: Stethoscope },
  { href: '/dashboard/facilities', label: 'Locations', icon: MapPin },
  { href: '/dashboard/cost-estimator', label: 'Cost Estimator', icon: IndianRupee },
  { href: '/dashboard/news', label: 'Health Alerts', icon: ShieldCheck },
  { href: '/dashboard/support', label: 'Contact Support', icon: LifeBuoy },
];

export default function AppSidebar({ user }: { user: UserProfile }) {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed } = useLayout();

  const userName = user.name || 'User';
  const userEmail = user.email || 'user@example.com';
  const userInitials =
    userName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'U';

  const handleSignOut = async () => {
    try {
      await apiClient.logout();
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <aside
      className={cn(
        'flex flex-col bg-card text-card-foreground border-r transition-all duration-300 h-screen sticky top-0 shrink-0',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      <Link
        href="/dashboard"
        className={cn(
          'flex items-center gap-2 p-4 border-b h-16',
          collapsed && 'justify-center px-2'
        )}
      >
        <HeartPulse className="h-8 w-8 text-primary shrink-0" />
        {!collapsed && <span className="text-lg font-semibold text-primary">Sanjeevani</span>}
      </Link>

      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            item.href === '/dashboard'
              ? pathname === '/dashboard' || pathname === '/'
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-md p-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors',
                isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground',
                collapsed && 'justify-center'
              )}
              title={collapsed ? item.label : undefined}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="p-2 border-t">
        <div className={cn('p-2 rounded-lg bg-secondary', collapsed ? 'p-1' : 'p-2')}>
          <div className={cn('flex items-center gap-3', collapsed && 'justify-center')}>
            <Link href="/dashboard/profile" title="Profile">
              <Avatar className={cn(collapsed ? 'h-9 w-9' : 'h-10 w-10')}>
                <AvatarImage src={user.image ?? undefined} alt={userName} />
                <AvatarFallback>{userInitials}</AvatarFallback>
              </Avatar>
            </Link>
            {!collapsed && (
              <Link href="/dashboard/profile" className="flex-1 overflow-hidden">
                <p className="truncate text-sm font-semibold text-secondary-foreground">
                  {userName}
                </p>
                <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
              </Link>
            )}
          </div>
        </div>

        <Link
          href="/dashboard/settings"
          className={cn(
            'flex items-center gap-3 rounded-md p-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground w-full mt-2',
            pathname === '/dashboard/settings'
              ? 'bg-accent text-accent-foreground'
              : 'text-muted-foreground',
            collapsed && 'justify-center'
          )}
          title={collapsed ? 'Settings' : undefined}
        >
          <Settings className="h-5 w-5 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </Link>

        <Button
          variant="outline"
          className={cn('w-full mt-2', collapsed && 'justify-center px-0')}
          onClick={handleSignOut}
          title={collapsed ? 'Logout' : undefined}
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!collapsed && <span className="ml-2">Logout</span>}
        </Button>
      </div>
    </aside>
  );
}
