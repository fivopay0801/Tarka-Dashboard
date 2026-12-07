import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui";
import { AuthProvider } from "@/context/AuthContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { RouteLoader } from "@/components/layout/RouteLoader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tarka Urban Co-op Credit Society Ltd.",
  description: "Trust is Power ! — Frontend RBAC dashboard for Tarka Urban Co-op Credit Society Ltd.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <LanguageProvider>
            <AuthProvider>
              <RouteLoader />
              <AuthGuard>{children}</AuthGuard>
            </AuthProvider>
          </LanguageProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
