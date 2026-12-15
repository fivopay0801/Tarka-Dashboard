"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, ShieldCheck, UserPlus } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, Select, Stepper, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { RBAC_SCREEN_GROUPS } from "@/lib/rbac";
import { mapFrontendRoleToBackend, tarkaApi } from "@/services/tarkaApi";

const STEPS = [
  { id: "personal", title: "Personal Info", description: "Identity & contact" },
  { id: "address", title: "Address & Emergency", description: "Residence & contact" },
  { id: "role", title: "Role & Access", description: "Office & RBAC preview" },
];

export default function AddEmployeePage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const { roles, rolePermissions, isBackendSession } = useAuth();
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const assignableRoles = roles.filter((r) => r.id !== "admin");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    address: "",
    city: "Pune",
    emergencyName: "",
    emergencyPhone: "",
    role:
      assignableRoles.find((r) => r.id === "branch_manager")?.id ||
      assignableRoles[0]?.id ||
      "branch_manager",
    department: "Society Operations",
    designation: "",
    branch: "Tarka Urban Co-op Credit Society - Main Branch",
    dateOfJoining: "",
    employmentType: "Full-Time" as "Full-Time" | "Contract",
  });

  const selectedRoleDef = roles.find((r) => r.id === form.role);
  const selectedRolePerms = rolePermissions[form.role] || [];
  const selectedRolePermCount = selectedRolePerms.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < STEPS.length - 1) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
      return;
    }
    if (isSubmitting) return;
    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim() || "New Society Staff";
    const email = form.email.trim() || `${fullName.toLowerCase().replace(/\s+/g, ".")}@tarkacoop.in`;

    if (isBackendSession) {
      const cleanPhone = form.phone.replace(/\D/g, "");
      if (!/^\d{10}$/.test(cleanPhone)) {
        addToast({ type: "error", message: "Please enter a valid 10-digit phone number" });
        setStep(0);
        return;
      }
      if (!form.password || form.password.length < 6) {
        addToast({ type: "error", message: "Please set an initial password (minimum 6 characters)" });
        setStep(0);
        return;
      }
      if (form.password !== form.confirmPassword) {
        addToast({ type: "error", message: "Password and Confirm Password do not match" });
        setStep(0);
        return;
      }
      setIsSubmitting(true);
      try {
        await tarkaApi.createEmployee({
          name: fullName,
          email,
          phone: cleanPhone,
          password: form.password,
          role: mapFrontendRoleToBackend(form.role),
          branch: form.branch,
          metadata: {
            department: form.department,
            designation: form.designation.trim() || selectedRoleDef?.label || "Society Staff",
            employmentType: form.employmentType,
            dateOfJoining: form.dateOfJoining || new Date().toISOString().slice(0, 10),
          },
        });
        addToast({
          type: "success",
          message: `${fullName} created in backend as ${selectedRoleDef?.label || form.role}`,
        });
        router.push("/employees");
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to create employee",
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    addToast({
      type: "error",
      message: "Sign in with a backend session to create staff accounts.",
    });
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("employees.title", "Employees"), href: "/employees" },
                { label: t("employeeAdd.breadcrumb", "Add Employee") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("employeeAdd.title", "Add Employee")}</h1>
            <p className="text-sm text-blue-100">
              {t("employeeAdd.subtitle", "Onboard a new society staff member with branch assignment and role access.")}
            </p>
          </div>
          <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-white/15 items-center justify-center">
            <UserPlus className="h-5 w-5 text-white" />
          </div>
        </div>

        <Card className="rounded-2xl bg-linear-to-r from-blue-50/70 via-white to-violet-50/60">
          <Stepper steps={STEPS} currentStep={step} onStepClick={setStep} />
        </Card>

        <form onSubmit={handleSubmit}>
          <Card className="rounded-2xl space-y-6">
            {step === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="First Name *"
                  placeholder="e.g. Amit"
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                />
                <Input
                  label="Last Name *"
                  placeholder="e.g. Deshmukh"
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                />
                <Input
                  label="Official Email *"
                  type="email"
                  placeholder="name@tarkacoop.in"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <Input
                  label="Phone Number *"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="98XXXXXXXX"
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                  }
                />
                <div className="space-y-1.5">
                  <label htmlFor="emp-password" className="block text-xs font-semibold text-neutral-700">
                    {isBackendSession
                      ? "Initial Login Password *"
                      : "Initial Login Password (Optional in Demo)"}
                  </label>
                  <div className="relative">
                    <input
                      id="emp-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Minimum 6 characters"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="h-10 w-full rounded-xl border border-border bg-white px-3 pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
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

                <div className="space-y-1.5">
                  <label htmlFor="emp-confirm-password" className="block text-xs font-semibold text-neutral-700">
                    {isBackendSession
                      ? "Confirm Password *"
                      : "Confirm Password (Optional in Demo)"}
                  </label>
                  <div className="relative">
                    <input
                      id="emp-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter password"
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      className={`h-10 w-full rounded-xl border bg-white px-3 pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 ${
                        form.confirmPassword && form.confirmPassword !== form.password
                          ? "border-error-500 focus:border-error-500"
                          : "border-border focus:border-primary-500"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {form.confirmPassword && form.confirmPassword !== form.password && (
                    <p className="text-xs text-error-600 font-medium">Passwords do not match</p>
                  )}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Residential Address"
                  placeholder="Street / Locality"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                <Input
                  label="City"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
                <Input
                  label="Emergency Contact Name"
                  placeholder="Family member name"
                  value={form.emergencyName}
                  onChange={(e) => setForm({ ...form, emergencyName: e.target.value })}
                />
                <Input
                  label="Emergency Contact Phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="98XXXXXXXX"
                  value={form.emergencyPhone}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      emergencyPhone: e.target.value.replace(/\D/g, "").slice(0, 10),
                    })
                  }
                />
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Select
                      label="Assigned Role *"
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                      options={assignableRoles.map((role) => ({
                        label: role.isSystem ? `${role.label}` : `${role.label} (Custom Role)`,
                        value: role.id,
                      }))}
                    />
                    <div className="flex items-center justify-between text-xs text-neutral-500">
                      <span>{selectedRolePermCount} RBAC permissions active for this role</span>
                      <Link href="/rbac" className="font-bold text-primary-700 hover:underline">
                        + Create / Edit Roles
                      </Link>
                    </div>
                  </div>

                  <Select
                    label="Department *"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    options={[
                      { label: "Administration", value: "Administration" },
                      { label: "Society Operations", value: "Society Operations" },
                      { label: "Loans & Gold Appraisal", value: "Loans" },
                      { label: "Accounts & Ledger", value: "Accounts" },
                    ]}
                  />
                  <Input
                    label="Official Designation *"
                    placeholder="e.g. Gold Loan Officer"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  />
                  <Input
                    label="Society Office"
                    value={form.branch}
                    disabled
                    helperText="Single-branch society setup"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Joining Date"
                      type="date"
                      value={form.dateOfJoining}
                      onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
                    />
                    <Select
                      label="Employment Type"
                      value={form.employmentType}
                      onChange={(e) =>
                        setForm({ ...form, employmentType: e.target.value as "Full-Time" | "Contract" })
                      }
                      options={[
                        { label: "Full-Time", value: "Full-Time" },
                        { label: "Contract", value: "Contract" },
                      ]}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Role Access Preview (from RBAC)</span>
                    </div>
                    <Badge variant="primary">{selectedRolePermCount} active</Badge>
                  </div>
                  <p className="text-xs text-neutral-500">
                    Permissions below are automatically inherited from{" "}
                    <span className="font-bold text-neutral-800">{selectedRoleDef?.label || form.role}</span>{" "}
                    and managed centrally in{" "}
                    <Link href="/rbac" className="font-semibold text-primary-700 hover:underline">
                      RBAC Matrix
                    </Link>
                    .
                  </p>
                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {RBAC_SCREEN_GROUPS.map((group) => {
                      const activeItems = group.items.filter((item) =>
                        selectedRolePerms.includes(item.permission)
                      );
                      if (activeItems.length === 0) return null;
                      return (
                        <div
                          key={group.id}
                          className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3 space-y-1.5"
                        >
                          <p className="text-xs font-extrabold text-neutral-900">{group.screen}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeItems.map((item) => (
                              <span
                                key={item.permission}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200/80 text-[11px] font-semibold text-primary-800"
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                                {item.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    {selectedRolePermCount === 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-800">
                        This role currently has no permissions assigned in RBAC Matrix.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-border-light">
              <Button
                type="button"
                variant="outline"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                {t("employees.previous", "Previous")}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button
                  key="next-step-btn"
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setStep((s) => Math.min(STEPS.length - 1, s + 1));
                  }}
                >
                  {t("employees.nextStep", "Next Step")}
                </Button>
              ) : (
                <Button
                  key="submit-employee-btn"
                  type="submit"
                  variant="success"
                  disabled={isSubmitting}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  {isSubmitting
                    ? t("employees.creatingEmployee", "Creating Employee...")
                    : t("employeeAdd.createEmployee", "Create Employee")}
                </Button>
              )}
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
