"use client";

import React from "react";
import { Shield } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import type { ActiveRole } from "@/types";

export function RoleSwitcher() {
  const { user, roles, switchRole, isBackendSession, isDemoModeEnabled } = useAuth();
  const { t } = useLanguage();
  const { addToast } = useToast();

  if (!user || isBackendSession || !isDemoModeEnabled) return null;

  const handleChange = (roleId: ActiveRole) => {
    switchRole(roleId);
    const roleDef = roles.find((r) => r.id === roleId);
    const label = roleDef?.isSystem ? t(`roles.${roleId}`, roleDef.label) : roleDef?.label || roleId;
    addToast({
      type: "info",
      message: `Switched active view to ${label}`,
    });
  };

  return (
    <div className="inline-flex items-center gap-1.5 rounded-stripe border border-primary-200 bg-primary-50/70 px-2.5 py-1.5">
      <Shield className="h-3.5 w-3.5 text-primary-700 shrink-0" />
      <select
        aria-label="Switch demo role"
        value={user.role}
        onChange={(e) => handleChange(e.target.value as ActiveRole)}
        className="bg-transparent text-xs font-bold text-primary-800 focus:outline-none cursor-pointer"
      >
        {roles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.isSystem ? t(`roles.${role.id}`, role.label) : role.label}
          </option>
        ))}
      </select>
    </div>
  );
}
