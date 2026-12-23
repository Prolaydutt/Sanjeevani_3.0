"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Hospital,
  LayoutDashboard,
  Leaf,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  Pill,
  Stethoscope,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/symptoms", label: "Ayurvedic Symptom Checker", icon: Leaf },
  { href: "/dashboard/reports", label: "Medical Report Summarizer", icon: FileText },
  { href: "/dashboard/prescriptions", label: "Prescription Parser", icon: Stethoscope },
  { href: "/dashboard/medicines", label: "Medicine Comparison", icon: Pill },
  { href: "/dashboard/cost-estimator", label: "Hospital Cost Estimator", icon: Hospital },
  { href: "/dashboard/news", label: "Health News", icon: Newspaper },
  { href: "/dashboard/facilities", label: "Nearby Medical Facilities", icon: MapPin },
  { href: "/dashboard/support", label: "Contact Support", icon: LifeBuoy },
];

interface DashboardShellProps {
  userName: string;
  userEmail: string;
  children: React.ReactNode;
}

export function DashboardShell({ userName, userEmail, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await apiClient.logout();
    } finally {
      router.push("/login");
    }
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <Link href="/" className="flex items-center gap-2.5 px-4 py-5 border-b border-border">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
            <Leaf className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Sanjeevani</p>
            <p className="text-[11px] text-muted-foreground">FastAPI + Next.js</p>
          </div>
        </Link>

        <nav className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-secondary-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-border p-4">
        <div className="mb-3 rounded-lg bg-muted/70 px-3 py-2">
          <p className="truncate text-xs font-semibold text-foreground">{userName}</p>
          <p className="truncate text-[11px] text-muted-foreground">{userEmail}</p>
        </div>
        <Button type="button" variant="outline" size="sm" className="w-full justify-start" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden lg:block w-68 shrink-0 border-r border-border bg-white">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/30" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 bg-white shadow-xl">{navContent}</aside>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-primary" />
            <span className="font-bold text-sm">Sanjeevani Dashboard</span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle navigation">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
