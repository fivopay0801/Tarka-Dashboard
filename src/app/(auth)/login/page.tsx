"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Banknote, BookOpen, Coins, Eye, EyeOff, Landmark, Loader2, Lock, Mail, Shield, ShieldCheck, UserCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { Button, Input, TarkaLogo, useToast } from "@/components/ui";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ROLE_DEFINITIONS } from "@/lib/rbac";
import type { BuiltInRole } from "@/types";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithBackend, loginAsRole, isDemoModeEnabled } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [email, setEmail] = useState("admin@tarkacoop.in");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<BuiltInRole>("admin");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleRoleSelect = (role: BuiltInRole) => {
    setSelectedRole(role);
    setEmail(
      role === "admin"
        ? "admin@tarkacoop.in"
        : role === "branch_manager"
        ? "manager@tarkacoop.in"
        : "cashier@tarkacoop.in"
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSigningIn) return;
    setIsSigningIn(true);
    const res = await loginWithBackend(email.trim(), password, selectedRole);
    setIsSigningIn(false);

    if (!res.ok) {
      addToast({
        type: "error",
        message: res.error || "Sign in failed. Check credentials or backend server.",
      });
      return;
    }

    addToast({
      type: "success",
      message: `Signed in as ${t(`roles.${selectedRole}`, ROLE_DEFINITIONS[selectedRole].label)}`,
    });
    router.push("/dashboard");
  };

  const handleDemoLogin = () => {
    if (!isDemoModeEnabled) return;
    loginAsRole(selectedRole);
    addToast({
      type: "info",
      message: `Previewing offline demo as ${t(`roles.${selectedRole}`, ROLE_DEFINITIONS[selectedRole].label)}`,
    });
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Executive Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-linear-to-br from-[#081C4C] via-[#0F3389] to-[#1D5BF2] text-white flex-col justify-between p-10 xl:p-14">
        {/* Top Tricolour Accent Bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-linear-to-r from-saffron-500 via-white to-success-500" />

        {/* Subtle Architectural Background Rings */}
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full border border-white/10 pointer-events-none" />
        <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full border border-white/10 pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-80 h-80 rounded-full bg-white/5 pointer-events-none" />

        <div className="relative space-y-8">
          <div className="inline-flex items-center rounded-2xl bg-white px-5 py-3 shadow-lg">
            <TarkaLogo className="rounded-xl" />
          </div>

          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/20 px-3.5 py-1 text-xs font-semibold backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              <span>Tarka Urban Co-op Credit Society Ltd.</span>
            </div>
            <h1 className="text-3xl xl:text-4xl font-extrabold tracking-tight leading-tight">
              Society Banking &amp; Member Operations Portal
            </h1>
            <p className="text-sm xl:text-base text-blue-100/90 leading-relaxed">
              Manage member onboarding, share allotments, fixed deposits, gold loans, account books, and official reports from one unified workspace.
            </p>
          </div>
        </div>

        <div className="relative space-y-3 max-w-xl my-8">
          {[
            {
              icon: <Landmark className="h-5 w-5 text-blue-200" />,
              title: "Shares & Fixed Deposits",
              desc: "Automated FD scheme yields, member share certificates & PDF downloads.",
            },
            {
              icon: <Coins className="h-5 w-5 text-amber-300" />,
              title: "Gold Loans & Live Rates",
              desc: "Configurable LTV caps, P.A. interest tracking & monthly principal repayments.",
            },
            {
              icon: <BookOpen className="h-5 w-5 text-emerald-300" />,
              title: "Account Books & Branded Exports",
              desc: "Category-wise ledgers with date filtering and watermarked PDF reports.",
            },
          ].map((feature) => (
            <div
              key={feature.title}
              className="flex items-start gap-3.5 rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                {feature.icon}
              </div>
              <div>
                <p className="text-sm font-bold text-white">{feature.title}</p>
                <p className="text-xs text-blue-100/80 mt-0.5">{feature.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="relative flex items-center justify-between text-xs text-blue-100/75 border-t border-white/15 pt-5">
          <span>Tarka Main Office</span>
          <span className="font-bold text-white">Trust is Power !</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-linear-to-b from-slate-50 to-blue-50/30">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <TarkaLogo header className="rounded-xl border border-neutral-200/80 px-2 py-1 shadow-2xs" />
          </div>
          <div className="ml-auto">
            <LanguageSwitcher />
          </div>
        </div>

        {/* Centered Sign-In Card */}
        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="bg-white rounded-3xl border border-neutral-200/90 border-t-4 border-t-primary-700 shadow-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700">
                <Shield className="h-4 w-4" />
                <span>Staff Access</span>
              </div>
              <h2 className="text-2xl font-extrabold text-neutral-900">
                {t("login.title", "Staff Sign In")}
              </h2>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Select your role and sign in to access your Tarka Society workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Role Selector Cards */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-neutral-700">{t("login.roleLabel", "Select Role")}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: "admin" as BuiltInRole, sub: "Full Access", icon: <Shield className="h-4 w-4" /> },
                    { id: "branch_manager" as BuiltInRole, sub: "Operations", icon: <UserCheck className="h-4 w-4" /> },
                    { id: "cashier" as BuiltInRole, sub: "Disbursements", icon: <Banknote className="h-4 w-4" /> },
                  ].map((item) => {
                    const active = selectedRole === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleRoleSelect(item.id)}
                        className={`flex flex-col items-start gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-blue-50 border-primary-600 ring-2 ring-primary-500/15"
                            : "bg-white border-border hover:bg-neutral-50"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? "bg-primary-600 text-white" : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {item.icon}
                        </div>
                        <div className="min-w-0 w-full">
                          <p className="text-[11px] font-extrabold text-neutral-900 leading-tight">
                            {t(`roles.${item.id}`, ROLE_DEFINITIONS[item.id].label)}
                          </p>
                          <p className="text-[10px] text-neutral-500 mt-0.5 leading-tight">{item.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Input
                label={t("login.emailLabel", "Employee Email")}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="h-4 w-4" />}
                required
              />

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-xs font-semibold text-neutral-700">
                  {t("login.passwordLabel", "Password")}
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-xl border border-border bg-white pl-9 pr-10 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                fullWidth
                disabled={isSigningIn}
                className="h-11 bg-[#1D5BF2] hover:bg-primary-700 font-bold text-sm shadow-sm mt-2"
                icon={isSigningIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              >
                {isSigningIn ? "Signing in to workspace..." : t("login.signIn", "Sign In to Dashboard")}
              </Button>

              {isDemoModeEnabled && (
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="w-full text-center text-xs font-semibold text-neutral-500 hover:text-primary-700 pt-1 cursor-pointer"
                >
                  Continue in Offline Demo Mode (without backend)
                </button>
              )}
            </form>
          </div>
        </div>

        <p className="text-center text-xs text-neutral-400">
          Tarka Urban Co-op Credit Society Ltd. • Secure Staff Portal
        </p>
      </div>
    </div>
  );
}
