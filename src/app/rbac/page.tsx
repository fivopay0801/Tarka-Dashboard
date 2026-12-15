"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, XCircle } from "lucide-react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge, Breadcrumbs, Button, Card, Input, Modal, Select, useToast } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  ALL_PERMISSIONS,
  FUTURE_ROLES_PREVIEW,
  RBAC_SCREEN_GROUPS,
  ROLE_TEMPLATES,
} from "@/lib/rbac";
import type { ActiveRole, Permission } from "@/types";

interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  locked?: boolean;
  label: string;
  onChange: () => void;
}

function PermissionSwitch({ checked, disabled, locked, label, onChange }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || locked}
      onClick={onChange}
      title={locked ? "Required for Chairman access" : disabled ? "Click Edit Access to modify" : label}
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-bold border transition-all whitespace-nowrap ${
        locked
          ? "bg-emerald-50 border-emerald-200 text-emerald-700 cursor-not-allowed opacity-85"
          : disabled
          ? checked
            ? "bg-emerald-50 border-emerald-200 text-emerald-700 cursor-default"
            : "bg-neutral-100 border-neutral-200 text-neutral-500 cursor-default"
          : checked
          ? "bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100 cursor-pointer shadow-2xs"
          : "bg-neutral-100 border-neutral-300 text-neutral-600 hover:bg-neutral-200/80 cursor-pointer"
      }`}
    >
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-emerald-600" : "bg-neutral-400"
        }`}
      >
        <span
          className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
            checked ? "translate-x-3.5" : "translate-x-0.5"
          }`}
        />
      </span>
      <span className="min-w-8 text-left">{checked ? "Allowed" : "Off"}</span>
      {locked && <Lock className="h-3 w-3 text-emerald-600" />}
    </button>
  );
}

export default function RbacMatrixPage() {
  const {
    user,
    isBackendSession,
    roles,
    rolePermissions,
    togglePermission,
    setAllRolePermissions,
    createRole,
    deleteRole,
    resetRbacDefaults,
  } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  const canModifyRbac = !isBackendSession || user?.role === "admin";
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newRoleForm, setNewRoleForm] = useState({
    label: "",
    description: "",
    templateId: "loan_officer",
  });

  const countScreensForRole = (roleId: ActiveRole) =>
    RBAC_SCREEN_GROUPS.filter((g) => (rolePermissions[roleId] || []).includes(g.viewPermission)).length;

  const handleToggle = async (
    roleId: ActiveRole,
    roleLabel: string,
    permission: Permission,
    label: string
  ) => {
    if (!canModifyRbac) return;
    const res = await togglePermission(roleId, permission);
    if (!res.ok) {
      addToast({ type: "error", message: res.error || "Could not update permission" });
      return;
    }
    addToast({
      type: "info",
      message: `Updated "${label}" for ${roleLabel}`,
    });
  };

  const handleGrantAllManager = async () => {
    if (!canModifyRbac || isSaving) return;
    setIsSaving(true);
    const res = await setAllRolePermissions({
      ...rolePermissions,
      branch_manager: [...ALL_PERMISSIONS],
    });
    setIsSaving(false);
    if (!res.ok) {
      addToast({ type: "error", message: res.error || "Could not update manager permissions" });
      return;
    }
    addToast({ type: "success", message: "Granted all screen & action permissions to Society Manager" });
  };

  const handleResetDefaults = async () => {
    if (!canModifyRbac || isSaving) return;
    setIsSaving(true);
    const res = await resetRbacDefaults();
    setIsSaving(false);
    if (!res.ok) {
      addToast({ type: "error", message: res.error || "Could not reset defaults" });
      return;
    }
    setIsEditing(false);
    addToast({ type: "success", message: "Built-in role permissions reset to defaults" });
  };

  const handleCreateRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canModifyRbac || isSaving) return;
    const template = ROLE_TEMPLATES.find((tpl) => tpl.id === newRoleForm.templateId) || ROLE_TEMPLATES[0];
    setIsSaving(true);
    const result = await createRole({
      label: newRoleForm.label,
      description: newRoleForm.description,
      initialPermissions: template.permissions,
    });
    setIsSaving(false);

    if (!result.ok || !result.role) {
      addToast({ type: "error", message: result.error || "Could not create role" });
      return;
    }

    setIsCreateOpen(false);
    setNewRoleForm({ label: "", description: "", templateId: "loan_officer" });
    setIsEditing(true);
    addToast({
      type: "success",
      message: `Role "${result.role.label}" created and added to Add Employee`,
    });
  };

  const selectedTemplate =
    ROLE_TEMPLATES.find((tpl) => tpl.id === newRoleForm.templateId) || ROLE_TEMPLATES[0];

  return (
    <DashboardLayout>
      <div className="space-y-5">
        {/* Hero Header */}
        <div className="rounded-2xl bg-linear-to-r from-[#0A2463] via-[#1340A8] to-[#1D5BF2] p-6 text-white shadow-stripe flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Breadcrumbs
              items={[
                { label: t("common.dashboard", "Dashboard"), href: "/dashboard" },
                { label: t("nav.rbac", "RBAC Matrix") },
              ]}
            />
            <h1 className="text-2xl font-extrabold text-white">{t("rbac.title", "RBAC Role & Access Matrix")}</h1>
            <p className="text-sm text-blue-100">
              Create society roles, customize screen &amp; action access, and assign them in Add Employee.
            </p>
          </div>

          {canModifyRbac && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                disabled={isSaving}
                className="bg-white/15 border border-white/25 text-white hover:bg-white/25 font-bold"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleResetDefaults}
              >
                {t("rbac.resetDefaults", "Reset Defaults")}
              </Button>
              <Button
                size="sm"
                disabled={isSaving}
                className="bg-emerald-500 text-white hover:bg-emerald-600 font-bold shadow-sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setIsCreateOpen(true)}
              >
                {t("rbac.createRole", "Create Role")}
              </Button>
              <Button
                disabled={isSaving}
                className="bg-white text-primary-800 hover:bg-blue-50 font-bold shadow-sm"
                icon={isEditing ? <CheckCircle2 className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                onClick={() => {
                  setIsEditing((prev) => !prev);
                  if (isEditing) {
                    addToast({
                      type: "success",
                      message: isBackendSession
                        ? "RBAC changes synced with backend."
                        : "Access changes saved. Switch role in top bar to preview.",
                    });
                  }
                }}
              >
                {isEditing
                  ? t("rbac.saveExitEdit", "Save & Lock")
                  : t("rbac.editPermissions", "Edit Access")}
              </Button>
            </div>
          )}
        </div>

        {/* Dynamic Role Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {roles.map((role) => {
            const isCurrent = user?.role === role.id;
            const enabledScreens = countScreensForRole(role.id);
            const enabledPerms = (rolePermissions[role.id] || []).length;
            const roleTitle = role.isSystem ? t(`roles.${role.id}`, role.label) : role.label;

            const tintClass =
              role.id === "admin"
                ? "bg-linear-to-br from-blue-50 via-white to-blue-50/70 border-blue-200/80"
                : role.id === "branch_manager"
                ? "bg-linear-to-br from-cyan-50 via-white to-teal-50/70 border-cyan-200/80"
                : "bg-linear-to-br from-emerald-50 via-white to-emerald-50/60 border-emerald-200/80";

            return (
              <div key={role.id} className={`rounded-2xl border p-5 shadow-xs space-y-3 ${tintClass}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="h-5 w-5 text-primary-600 shrink-0" />
                    <h2 className="text-base font-bold text-neutral-900 truncate">{roleTitle}</h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCurrent && <Badge variant="success">{t("rbac.activeSession", "Active Session")}</Badge>}
                    <Badge variant={role.badgeColor}>
                      {enabledScreens} / {RBAC_SCREEN_GROUPS.length} Screens
                    </Badge>
                    {!role.isSystem && canModifyRbac && (
                      <button
                        type="button"
                        title={`Delete ${role.label}`}
                        aria-label={`Delete ${role.label}`}
                        onClick={async () => {
                          const res = await deleteRole(role.id);
                          if (!res.ok) {
                            addToast({ type: "error", message: res.error || "Could not delete role" });
                            return;
                          }
                          addToast({ type: "info", message: `Deleted role "${role.label}"` });
                        }}
                        className="p-1 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-neutral-600">{role.description}</p>
                <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500">
                  <span>
                    {enabledPerms} of {ALL_PERMISSIONS.length} permissions enabled
                  </span>
                  {!role.isSystem && <Badge variant="neutral">Custom Role</Badge>}
                </div>
              </div>
            );
          })}
        </div>

        {isEditing && (
          <div className="rounded-2xl border border-primary-200 bg-blue-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-semibold text-primary-900">
              Edit Mode Active — Toggle screen views or actions below. Screen toggles update sidebar navigation and page access immediately.
            </p>
            <Button size="sm" variant="outline" onClick={handleGrantAllManager}>
              {t("rbac.allowAllManager", "Allow All for Manager")}
            </Button>
          </div>
        )}

        {/* Detailed Toggles Matrix */}
        <Card padding="none" className="rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border-light bg-neutral-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-neutral-900">
                Detailed Screen &amp; Action Access Matrix
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {isEditing
                  ? "Click switches to allow or restrict screens and actions for each role"
                  : 'Click "Edit Access" above to customize role permissions, or "+ Create Role" to add a new role'}
              </p>
            </div>
            <Badge variant={isEditing ? "warning" : "neutral"}>
              {isEditing ? "Editing Unlocked" : "Read-Only View"}
            </Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-neutral-50 border-b border-border-light text-xs font-bold uppercase text-neutral-600">
                <tr>
                  <th className="px-6 py-3 min-w-60">{t("rbac.colScreenPermission", "Screen & Permission")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{t("rbac.colAccessType", "Access Type")}</th>
                  {roles.map((role) => (
                    <th key={role.id} className="px-5 py-3 text-center whitespace-nowrap">
                      {role.isSystem ? t(`roles.${role.id}`, role.label) : role.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-sm">
                {RBAC_SCREEN_GROUPS.map((group) => (
                  <React.Fragment key={group.id}>
                    <tr className="bg-blue-50/35">
                      <td colSpan={2 + roles.length} className="px-6 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs uppercase tracking-wider text-primary-800">
                            {group.screen}
                          </span>
                          <span className="font-mono text-[11px] text-neutral-500">{group.route}</span>
                        </div>
                      </td>
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.permission} className="hover:bg-neutral-50/80 transition-colors">
                        <td className="px-6 py-3 pl-9 font-medium text-neutral-800">
                          {item.label}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant={item.kind === "view" ? "info" : "neutral"}>
                            {item.kind === "view" ? "Screen View" : "Action"}
                          </Badge>
                        </td>
                        {roles.map((role) => {
                          const allowed = (rolePermissions[role.id] || []).includes(item.permission);
                          const isLocked = role.id === "admin" && Boolean(item.lockedForAdmin);
                          const roleDisplayName = role.isSystem ? t(`roles.${role.id}`, role.label) : role.label;

                          return (
                            <td key={role.id} className="px-5 py-3 text-center">
                              {isEditing || isLocked ? (
                                <PermissionSwitch
                                  checked={allowed}
                                  disabled={!isEditing}
                                  locked={isLocked}
                                  label={`${item.label} for ${roleDisplayName}`}
                                  onChange={() =>
                                    handleToggle(role.id, roleDisplayName, item.permission, item.label)
                                  }
                                />
                              ) : allowed ? (
                                <CheckCircle2 className="h-4 w-4 text-success-600 inline-block" />
                              ) : (
                                <XCircle className="h-4 w-4 text-rose-400 inline-block" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Suggested Co-op Role Ideas */}
        <Card className="rounded-2xl space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-neutral-900">
              Quick Role Templates Available in Create Role
            </h2>
            <Badge variant="neutral">Instant Setup</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FUTURE_ROLES_PREVIEW.map((item) => (
              <div key={item.role} className="p-3.5 rounded-xl border border-border-light bg-neutral-50/70">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-neutral-800">{item.label}</p>
                  <span className="font-mono text-[11px] text-neutral-500">{item.role}</span>
                </div>
                <p className="text-xs text-neutral-500 mt-1">{item.plannedScope}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Create New Role Modal */}
        <Modal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          title={t("rbac.modalTitle", "Create Society Role")}
          subtitle={t("rbac.modalSubtitle", "Create a new role and assign it to staff in Add Employee")}
          icon={<ShieldCheck className="h-5 w-5" />}
          size="md"
          footer={
            <>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" form="create-role-form">
                {t("rbac.createRole", "Create Role")}
              </Button>
            </>
          }
        >
          <form id="create-role-form" onSubmit={handleCreateRoleSubmit} className="space-y-4">
            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 space-y-3.5">
              <Input
                label={t("rbac.roleNameLabel", "Role Name *")}
                placeholder={t("rbac.roleNamePh", "e.g. Gold Loan Officer, Cashier, Accountant")}
                value={newRoleForm.label}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, label: e.target.value })}
                required
              />
              <Input
                label={t("rbac.roleDescLabel", "Role Description (Optional)")}
                placeholder={t("rbac.roleDescPh", "e.g. Handles gold appraisal, loan applications, and EMI collection")}
                value={newRoleForm.description}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, description: e.target.value })}
              />
            </div>

            <div className="rounded-xl border border-blue-200/70 bg-blue-50/35 p-4 space-y-3">
              <Select
                label={t("rbac.presetLabel", "Starter Permission Preset *")}
                value={newRoleForm.templateId}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, templateId: e.target.value })}
                options={ROLE_TEMPLATES.map((tpl) => ({
                  label: tpl.label,
                  value: tpl.id,
                }))}
                helperText={t(
                  "rbac.presetHelp",
                  "You can fine-tune every toggle in the matrix right after creating the role"
                )}
              />

              <div className="text-xs text-primary-900 bg-white rounded-xl border border-blue-100 p-3">
                <p className="font-bold">
                  {t("rbac.includedPermissions", "Included Permissions")} ({selectedTemplate.permissions.length}):
                </p>
                <p className="text-neutral-600 mt-1">
                  {selectedTemplate.permissions.join(" • ")}
                </p>
              </div>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
