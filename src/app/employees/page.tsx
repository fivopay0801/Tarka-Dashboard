"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Pencil, Power, Search, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Modal,
  PageLoader,
  Select,
  Table,
  useToast,
  type TableColumn,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { mapBackendEmployee, mapFrontendRoleToBackend, tarkaApi } from "@/services/tarkaApi";
import { formatDateIN } from "@/lib/utils";
import type { EmployeeRecord } from "@/types";

export default function EmployeesPage() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const { roles, isBackendSession, can } = useAuth();
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    role: "branch_manager",
    department: "Society Operations",
    designation: "",
    employmentType: "Full-Time" as "Full-Time" | "Contract",
    isActive: true,
  });

  useEffect(() => {
    if (!isBackendSession) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    tarkaApi
      .getEmployees()
      .then((rows) => {
        if (!cancelled) setEmployees(rows.map(mapBackendEmployee));
      })
      .catch(() => {
        // ignore or keep current list if forbidden for non-permitted role
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBackendSession]);

  const canManageEmployees = can("employees:create");
  const assignableRoles = roles.filter((r) => r.id !== "admin");

  const openEditModal = (emp: EmployeeRecord) => {
    setEditingEmployee(emp);
    setEditForm({
      fullName: emp.fullName,
      phone: emp.phone === "—" ? "" : emp.phone.replace(/\D/g, "").slice(-10),
      role: emp.role,
      department: emp.department || "Society Operations",
      designation: emp.designation || "",
      employmentType: emp.employmentType || "Full-Time",
      isActive: emp.status === "Active",
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee || isSaving) return;

    if (!editForm.fullName.trim()) {
      addToast({ type: "error", message: "Staff name is required" });
      return;
    }
    const cleanPhone = editForm.phone.replace(/\D/g, "");
    if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
      addToast({ type: "error", message: "Phone number must be 10 digits" });
      return;
    }

    if (isBackendSession) {
      setIsSaving(true);
      try {
        const updated = await tarkaApi.updateEmployee(editingEmployee.id, {
          name: editForm.fullName.trim(),
          phone: cleanPhone || null,
          role: mapFrontendRoleToBackend(editForm.role),
          is_active: editForm.isActive,
          metadata: {
            department: editForm.department,
            designation: editForm.designation.trim() || editForm.role,
            employmentType: editForm.employmentType,
            dateOfJoining: editingEmployee.dateOfJoining,
            privileges: editingEmployee.privileges,
          },
        });
        const mapped = mapBackendEmployee(updated);
        setEmployees((prev) => prev.map((emp) => (emp.id === mapped.id ? mapped : emp)));
        setEditingEmployee(null);
        addToast({ type: "success", message: `Updated ${mapped.fullName}` });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to update employee",
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const nextList: EmployeeRecord[] = employees.map((emp) =>
      emp.id === editingEmployee.id
        ? {
            ...emp,
            fullName: editForm.fullName.trim(),
            phone: editForm.phone.trim() || "—",
            role: editForm.role,
            department: editForm.department,
            designation: editForm.designation.trim() || emp.designation,
            employmentType: editForm.employmentType,
            status: editForm.isActive ? "Active" : "On Leave",
          }
        : emp
    );
    setEmployees(nextList);
    setEditingEmployee(null);
    addToast({ type: "success", message: "Employee updated" });
  };

  const handleToggleActive = async (emp: EmployeeRecord) => {
    const currentlyActive = emp.status === "Active";
    if (isBackendSession) {
      try {
        const updated = currentlyActive
          ? await tarkaApi.deactivateEmployee(emp.id)
          : await tarkaApi.updateEmployee(emp.id, { is_active: true });
        const mapped = mapBackendEmployee(updated);
        setEmployees((prev) => prev.map((item) => (item.id === mapped.id ? mapped : item)));
        addToast({
          type: currentlyActive ? "info" : "success",
          message: currentlyActive
            ? `${mapped.fullName} deactivated`
            : `${mapped.fullName} reactivated`,
        });
      } catch (err) {
        addToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to update employee status",
        });
      }
      return;
    }

    const nextList: EmployeeRecord[] = employees.map((item) =>
      item.id === emp.id ? { ...item, status: currentlyActive ? "On Leave" : "Active" } : item
    );
    setEmployees(nextList);
  };

  const filtered = employees.filter((emp) => {
    const matchesSearch =
      emp.fullName.toLowerCase().includes(search.toLowerCase()) ||
      emp.employeeId.toLowerCase().includes(search.toLowerCase()) ||
      emp.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === "ALL" || emp.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const columns: TableColumn<EmployeeRecord>[] = [
    {
      key: "employeeId",
      header: t("employees.colEmployeeId", "Employee ID"),
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "fullName",
      header: t("employees.colStaffMember", "Staff Member"),
      render: (_, row) => {
        const initials = row.fullName
          .split(" ")
          .map((n) => n[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        return (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-700 text-xs font-extrabold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div>
              <p className="font-bold text-neutral-900">{row.fullName}</p>
              <p className="text-xs text-neutral-500">{row.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "role",
      header: t("employees.colRole", "Role"),
      render: (v) => {
        const def = roles.find((r) => r.id === v);
        return <Badge variant={def?.badgeColor || "neutral"}>{def?.label || String(v)}</Badge>;
      },
    },
    { key: "department", header: t("employees.colDepartment", "Department") },
    { key: "designation", header: t("employees.colDesignation", "Designation") },
    { key: "dateOfJoining", header: t("employees.colJoined", "Joined"), render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: t("employees.colStatus", "Status"),
      render: (v) => (
        <Badge dot variant={v === "Active" ? "success" : "warning"}>
          {v === "Active" ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    ...(canManageEmployees
      ? [
          {
            key: "id" as const,
            header: t("employees.colActions", "Actions"),
            render: (_: unknown, row: EmployeeRecord) => {
              const active = row.status === "Active";
              return (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Edit Staff Details"
                    aria-label={`Edit ${row.fullName}`}
                    onClick={() => openEditModal(row)}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title={active ? "Deactivate Employee" : "Reactivate Employee"}
                    aria-label={active ? `Deactivate ${row.fullName}` : `Reactivate ${row.fullName}`}
                    onClick={() => handleToggleActive(row)}
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                      active
                        ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                </div>
              );
            },
          },
        ]
      : []),
  ];

  const kpis = [
    {
      label: t("employees.totalStaff", "Total Staff"),
      value: String(employees.length),
      sub: t("brand.office", "Tarka Urban Co-op Credit Society - Main Branch"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Users className="h-4 w-4" />,
    },
    {
      label: t("employees.configuredRoles", "Configured Roles"),
      value: String(roles.length),
      sub: t("employees.configuredRolesSub", "Built-in & custom society roles"),
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      label: t("employees.activeStaff", "Active Staff"),
      value: String(employees.filter((e) => e.status === "Active").length),
      sub: t("employees.activeStaffSub", "Currently active accounts"),
      cardClass: "bg-linear-to-br from-cyan-50 via-white to-teal-50/70 border-cyan-200/80",
      iconClass: "bg-cyan-100 text-cyan-700",
      icon: <UserCheck className="h-4 w-4" />,
    },
  ];

  if (isLoading) {
    return (
      <DashboardLayout>
        <PageLoader variant="page" label="Loading Employees..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("employees.title", "Employees") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("employees.title", "Employees")}</h1>
            <p className="text-sm text-blue-100">
              {t("employees.subtitleRbac", "Society staff directory with Society Admin, Society Manager, and custom RBAC roles.")}
            </p>
          </div>
          {canManageEmployees && (
            <Link href="/employees/add">
              <Button
                className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                icon={<UserPlus className="h-4 w-4" />}
              >
                {t("employees.addEmployee", "Add Employee")}
              </Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {kpis.map((item) => (
            <div key={item.label} className={`rounded-2xl border p-4 shadow-xs ${item.cardClass}`}>
              <div className="flex items-center gap-2.5 mb-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.iconClass}`}>
                  {item.icon}
                </div>
                <p className="text-xs font-bold text-neutral-700">{item.label}</p>
              </div>
              <p className="text-2xl font-extrabold text-neutral-900">{item.value}</p>
              <p className="text-xs text-neutral-500 mt-1">{item.sub}</p>
            </div>
          ))}
        </div>

        <Card className="rounded-2xl flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              placeholder={t("employees.searchPlaceholder", "Search by staff name, employee ID, or email...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={[
                { label: t("employees.allRoles", "All Active Roles"), value: "ALL" },
                ...roles.map((r) => ({
                  label: r.isSystem ? t(`roles.${r.id}`, r.label) : r.label,
                  value: r.id,
                })),
              ]}
            />
          </div>
        </Card>

        <Table data={filtered} columns={columns} />

        {/* Edit Employee Modal */}
        <Modal
          isOpen={!!editingEmployee}
          onClose={() => {
            if (!isSaving) setEditingEmployee(null);
          }}
          title={editingEmployee ? `Edit Staff — ${editingEmployee.fullName}` : "Edit Staff"}
          subtitle={editingEmployee ? `${editingEmployee.employeeId} • ${editingEmployee.email}` : ""}
          icon={<Pencil className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" disabled={isSaving} onClick={() => setEditingEmployee(null)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="submit"
                form="edit-employee-form"
                disabled={isSaving}
                icon={<CheckCircle2 className="h-4 w-4" />}
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </>
          }
        >
          <form id="edit-employee-form" onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Full Name *"
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                required
              />
              <Input
                label="Phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="98XXXXXXXX"
                value={editForm.phone}
                onChange={(e) =>
                  setEditForm({ ...editForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                }
              />
              <Select
                label="Assigned Role *"
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                options={assignableRoles.map((r) => ({
                  label: r.isSystem ? r.label : `${r.label} (Custom)`,
                  value: r.id,
                }))}
              />
              <Select
                label="Department"
                value={editForm.department}
                onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                options={[
                  { label: "Administration", value: "Administration" },
                  { label: "Society Operations", value: "Society Operations" },
                  { label: "Loans & Gold Appraisal", value: "Loans" },
                  { label: "Accounts & Ledger", value: "Accounts" },
                ]}
              />
              <Input
                label="Designation"
                value={editForm.designation}
                onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
              />
              <Select
                label="Employment Type"
                value={editForm.employmentType}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    employmentType: e.target.value as "Full-Time" | "Contract",
                  })
                }
                options={[
                  { label: "Full-Time", value: "Full-Time" },
                  { label: "Contract", value: "Contract" },
                ]}
              />
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border-light bg-neutral-50 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                className="h-4 w-4 rounded text-primary-600"
              />
              <span className="text-xs font-bold text-neutral-800">
                Account Active (allow staff login)
              </span>
            </label>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
