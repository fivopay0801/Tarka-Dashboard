"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button, Card, PageLoader } from "@/components/ui";

function isPublicPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/login" || pathname.startsWith("/login/");
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, canVisit, loginAsRole, logout, isBackendSession, isDemoModeEnabled } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isPublic = isPublicPath(pathname);

  useEffect(() => {
    if (isLoading || isPublic) return;
    if (!user) {
      router.replace("/login");
      const timer = setTimeout(() => {
        if (typeof window !== "undefined" && !isPublicPath(window.location.pathname)) {
          window.location.assign("/login");
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isLoading, isPublic, user, router]);

  if (isLoading) {
    return <PageLoader variant="fullscreen" label="Loading Tarka Co-op Workspace..." />;
  }

  if (isPublic) {
    return <>{children}</>;
  }

  if (!user) {
    return (
      <PageLoader variant="fullscreen" label="Signing out — redirecting to Staff Sign In...">
        <Link href="/login" className="text-xs font-bold text-primary-700 hover:underline pt-1">
          Click here if not redirected
        </Link>
      </PageLoader>
    );
  }

  if (!canVisit(pathname)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background-primary">
        <Card className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-error-50 text-error-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-neutral-900">403 — Access Restricted</h1>
          <p className="text-sm text-neutral-600">
            Your active role (<span className="font-semibold">{user.role}</span>) does not have permission to view this screen.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button variant="outline" onClick={() => router.push("/dashboard")}>
              Go to Dashboard
            </Button>
            {isDemoModeEnabled && !isBackendSession ? (
              <Button
                onClick={() => {
                  loginAsRole("admin");
                  router.refresh();
                }}
              >
                Switch to Director
              </Button>
            ) : (
              <Button
                onClick={() => {
                  logout();
                  router.replace("/login");
                }}
              >
                Sign Out &amp; Switch Account
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
