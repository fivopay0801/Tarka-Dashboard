"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldCheck, UserPlus } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Breadcrumbs, Button, Card, Input, Select, Stepper, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { MOCK_EMPLOYEES } from "@/lib/mockData";
import type { EmployeeRecord } from "@/types";

const EMPLOYEES_STORAGE_KEY = "tarka_employees_v1";

const STEPS = [
  { id: "personal", title: "Personal Info", description: "Identity & contact" },
  { id: "address", title: "Address & Emergency", description: "Residence & contact" },
  { id: "role", title: "Role & Access", description: "Office & privileges" },
];

const PRIVILEGE_OPTIONS = [
  { id: "dashboard_all", label: "Full Dashboard Visibility", desc: "Access all current society modules" },
  { id: "member_onboard", label: "Member Onboarding", desc: "Add and view member profiles & KYC documents" },
  { id: "share_fd", label: "Share Purchase & FD Booking", desc: "Issue member shares and book fixed deposits" },
  { id: "gold_loan_ui", label: "Gold Loan Intake & EMI", desc: "Create Gold Loan applications and record EMI" },
  { id: "ledger_exports", label: "Ledger & Report Exports", desc: "Post vouchers and export PDF / Excel / CSV" },
];

export default function AddEmployeePage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { roles, rolePermissions } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    address: "",
    city: "Pune",
    emergencyName: "",
    emergencyPhone: "",
    role: roles.find((r) => r.id === "branch_manager")?.id || roles[0]?.id || "branch_manager",
    department: "Society Operations",
    designation: "",
    branch: "Tarka Main Office",
    dateOfJoining: "",
    employmentType: "Full-Time" as "Full-Time" | "Contract",
    privileges: ["dashboard_all", "member_onboard"],
  });

  const selectedRoleDef = roles.find((r) => r.id === form.role);
  const selectedRolePermCount = (rolePermissions[form.role] || []).length;

  const togglePrivilege = (id: string) => {
    setForm((prev) => ({
      ...prev,
      privileges: prev.privileges.includes(id)
        ? prev.privileges.filter((p) => p !== id)
        : [...prev.privileges, id],
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim() || "New Society Staff";
    const email = form.email.trim() || `${fullName.toLowerCase().replace(/\s+/g, ".")}@tarkacoop.in`;

    let existing: EmployeeRecord[] = MOCK_EMPLOYEES;
    try {
      const saved = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          existing = parsed;
        }
      }
    } catch {
      // fallback to default list
    }

    const newEmployee: EmployeeRecord = {
      id: `emp-${Date.now()}`,
      employeeId: `TARKA-STF-${String(existing.length + 1).padStart(3, "0")}`,
      fullName,
      email,
      phone: form.phone.trim() || "+91 98220 00000",
      role: form.role,
      department: form.department,
      designation: form.designation.trim() || selectedRoleDef?.label || "Society Staff",
      branch: form.branch,
      employmentType: form.employmentType,
      dateOfJoining: form.dateOfJoining || new Date().toISOString().slice(0, 10),
      status: "Active",
      privileges: form.privileges,
    };

    localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify([newEmployee, ...existing]));
    addToast({
      type: "success",
      message: `${newEmployee.fullName} added as ${selectedRoleDef?.label || form.role}`,
    });
    router.push("/employees");
  };

  return (
    <DashboardLayout>
      <div className="w-full space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "Employees", href: "/employees" },
                { label: "Add Employee" },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">Add Employee</h1>
            <p className="text-sm text-blue-100">
              Onboard society staff and assign built-in or custom RBAC roles.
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
                  placeholder="+91 98XXXXXXXX"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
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
                  placeholder="+91 98XXXXXXXX"
                  value={form.emergencyPhone}
                  onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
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
                      options={roles.map((role) => ({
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
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700">
                    <ShieldCheck className="h-4 w-4" />
                    <span>System Privileges (UI Preview)</span>
                  </div>
                  <div className="space-y-2.5">
                    {PRIVILEGE_OPTIONS.map((priv) => {
                      const checked = form.privileges.includes(priv.id);
                      return (
                        <label
                          key={priv.id}
                          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            checked ? "bg-blue-50/80 border-blue-300" : "bg-white border-border-light"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePrivilege(priv.id)}
                            className="mt-1 rounded text-primary-600 focus:ring-primary-500"
                          />
                          <div>
                            <p className="text-sm font-bold text-neutral-900">{priv.label}</p>
                            <p className="text-xs text-neutral-500">{priv.desc}</p>
                          </div>
                        </label>
                      );
                    })}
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
                Previous
              </Button>
              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
                  Next Step
                </Button>
              ) : (
                <Button type="submit" variant="success" icon={<CheckCircle2 className="h-4 w-4" />}>
                  Create Employee
                </Button>
              )}
            </div>
          </Card>
        </form>
      </div>
    </DashboardLayout>
  );
}
