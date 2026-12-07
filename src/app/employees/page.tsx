"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, Select, Table, type TableColumn } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { MOCK_EMPLOYEES } from "@/lib/mockData";
import { formatDateIN } from "@/lib/utils";
import type { EmployeeRecord } from "@/types";

const EMPLOYEES_STORAGE_KEY = "tarka_employees_v1";

export default function EmployeesPage() {
  const { t } = useLanguage();
  const { roles } = useAuth();
  const [employees, setEmployees] = useState<EmployeeRecord[]>(MOCK_EMPLOYEES);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setEmployees(parsed);
        }
      }
    } catch {
      // fallback to defaults
    }
  }, []);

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
      header: "Employee ID",
      sortable: true,
      render: (v) => <span className="font-mono text-xs font-bold text-primary-700">{String(v)}</span>,
    },
    {
      key: "fullName",
      header: "Staff Member",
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
      header: "Role",
      render: (v) => {
        const def = roles.find((r) => r.id === v);
        return <Badge variant={def?.badgeColor || "neutral"}>{def?.label || String(v)}</Badge>;
      },
    },
    { key: "department", header: "Department" },
    { key: "designation", header: "Designation" },
    { key: "dateOfJoining", header: "Joined", render: (v) => formatDateIN(String(v)) },
    {
      key: "status",
      header: "Status",
      render: (v) => <Badge dot variant={v === "Active" ? "success" : "warning"}>{String(v)}</Badge>,
    },
  ];

  const kpis = [
    {
      label: t("employees.totalStaff", "Total Staff"),
      value: String(employees.length),
      sub: t("brand.office", "Tarka Main Office"),
      cardClass: "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80",
      iconClass: "bg-blue-100 text-blue-700",
      icon: <Users className="h-4 w-4" />,
    },
    {
      label: "Configured Roles",
      value: String(roles.length),
      sub: "Built-in & custom society roles",
      cardClass: "bg-linear-to-br from-violet-50 via-white to-violet-50/70 border-violet-200/80",
      iconClass: "bg-violet-100 text-violet-700",
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      label: "Active Staff",
      value: String(employees.filter((e) => e.status === "Active").length),
      sub: "Currently active accounts",
      cardClass: "bg-linear-to-br from-cyan-50 via-white to-teal-50/70 border-cyan-200/80",
      iconClass: "bg-cyan-100 text-cyan-700",
      icon: <UserCheck className="h-4 w-4" />,
    },
  ];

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
              Society staff directory with Society Admin, Society Manager, and custom RBAC roles.
            </p>
          </div>
          <Link href="/employees/add">
            <Button
              className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
              icon={<UserPlus className="h-4 w-4" />}
            >
              {t("employees.addEmployee", "Add Employee")}
            </Button>
          </Link>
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
      </div>
    </DashboardLayout>
  );
}
