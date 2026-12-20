"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { apiClient, type UserProfile } from "@/lib/api-client";
import { DashboardShell } from "@/components/layout/dashboard-shell";

/**
 * Layer 1 & 3: Lightweight client-side route guard checking the FastAPI httpOnly JWT session.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    apiClient
      .me()
      .then((profile) => {
        if (active) {
          setUser(profile);
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) {
          router.replace(`/login?callbackUrl=${encodeURIComponent(pathname || "/dashboard")}`);
        }
      });
    return () => {
      active = false;
    };
  }, [pathname, router]);

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Verifying Sanjeevani session...
        </div>
      </div>
    );
  }

  return (
    <DashboardShell
      userName={user.name || "Sanjeevani User"}
      userEmail={user.email || "Authenticated Session"}
    >
      {children}
    </DashboardShell>
  );
}
