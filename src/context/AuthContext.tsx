"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ALL_PERMISSIONS,
  canAccessRoute,
  DEMO_USERS,
  getDefaultRolePermissions,
  getDemoUserForRole,
  hasPermission,
  RBAC_SCREEN_GROUPS,
  ROLE_DEFINITIONS,
  type RoleDefinition,
} from "@/lib/rbac";
import type { ActiveRole, AuthUser, Permission } from "@/types";

export interface CreateRoleInput {
  label: string;
  description: string;
  initialPermissions: Permission[];
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  roles: RoleDefinition[];
  rolePermissions: Record<string, Permission[]>;
  loginAsRole: (role: ActiveRole) => void;
  switchRole: (role: ActiveRole) => void;
  logout: () => void;
  can: (permission: Permission) => boolean;
  canVisit: (pathname: string) => boolean;
  togglePermission: (role: ActiveRole, permission: Permission) => void;
  setAllRolePermissions: (next: Record<string, Permission[]>) => void;
  createRole: (input: CreateRoleInput) => { ok: boolean; error?: string; role?: RoleDefinition };
  deleteRole: (roleId: ActiveRole) => void;
  resetRbacDefaults: () => void;
}

const STORAGE_KEY = "tarka_demo_role";
const RBAC_STORAGE_KEY = "tarka_rbac_matrix_v1";
const CUSTOM_ROLES_STORAGE_KEY = "tarka_custom_roles_v1";

const DEFAULT_ROLES: RoleDefinition[] = [
  ROLE_DEFINITIONS.admin,
  ROLE_DEFINITIONS.branch_manager,
  ROLE_DEFINITIONS.cashier,
];

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  roles: DEFAULT_ROLES,
  rolePermissions: getDefaultRolePermissions(),
  loginAsRole: () => {},
  switchRole: () => {},
  logout: () => {},
  can: () => false,
  canVisit: () => false,
  togglePermission: () => {},
  setAllRolePermissions: () => {},
  createRole: () => ({ ok: false }),
  deleteRole: () => {},
  resetRbacDefaults: () => {},
});

function toRoleSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [customRoles, setCustomRoles] = useState<RoleDefinition[]>([]);
  const [rolePermissions, setRolePermissions] = useState<Record<string, Permission[]>>(
    getDefaultRolePermissions
  );

  const roles = useMemo(() => [...DEFAULT_ROLES, ...customRoles], [customRoles]);

  useEffect(() => {
    let loadedCustom: RoleDefinition[] = [];
    try {
      const savedCustom = localStorage.getItem(CUSTOM_ROLES_STORAGE_KEY);
      if (savedCustom) {
        const parsedCustom = JSON.parse(savedCustom);
        if (Array.isArray(parsedCustom)) {
          loadedCustom = parsedCustom.filter(
            (r): r is RoleDefinition =>
              Boolean(
                r &&
                  typeof r.id === "string" &&
                  typeof r.label === "string" &&
                  r.id !== "admin" &&
                  r.id !== "branch_manager" &&
                  r.id !== "cashier"
              )
          );
          setCustomRoles(loadedCustom);
        }
      }
    } catch {
      // ignore invalid custom roles
    }

    const allAvailableRoles = [...DEFAULT_ROLES, ...loadedCustom];

    const validSet = new Set<Permission>(ALL_PERMISSIONS);
    const filterValid = (perms: Permission[]) => perms.filter((p) => validSet.has(p));

    try {
      const savedMatrix = localStorage.getItem(RBAC_STORAGE_KEY);
      const defaults = getDefaultRolePermissions();
      if (savedMatrix) {
        const parsed = JSON.parse(savedMatrix) as Record<string, Permission[]>;
        const nextMatrix: Record<string, Permission[]> = {
          ...defaults,
          ...Object.fromEntries(
            Object.entries(parsed).map(([k, v]) => [k, Array.isArray(v) ? filterValid(v) : []])
          ),
          admin: Array.from(
            new Set<Permission>([
              ...filterValid(parsed.admin || defaults.admin),
              "dashboard:view",
              "disbursements:view",
              "disbursements:process",
              "notifications:view",
              "notifications:publish",
              "rbac:view",
            ])
          ),
          branch_manager: Array.isArray(parsed.branch_manager)
            ? Array.from(
                new Set<Permission>([
                  ...filterValid(parsed.branch_manager),
                  ...(parsed.branch_manager.includes("disbursements:view")
                    ? []
                    : (["disbursements:view", "disbursements:process"] as Permission[])),
                  ...(parsed.branch_manager.includes("notifications:view")
                    ? []
                    : (["notifications:view", "notifications:publish"] as Permission[])),
                ])
              )
            : defaults.branch_manager,
          cashier: Array.isArray(parsed.cashier) ? filterValid(parsed.cashier) : defaults.cashier,
        };
        loadedCustom.forEach((cr) => {
          if (!Array.isArray(nextMatrix[cr.id])) {
            nextMatrix[cr.id] = filterValid(cr.permissions || ["dashboard:view"]);
          }
        });
        setRolePermissions(nextMatrix);
      } else if (loadedCustom.length > 0) {
        const nextMatrix = { ...defaults };
        loadedCustom.forEach((cr) => {
          nextMatrix[cr.id] = filterValid(cr.permissions || ["dashboard:view"]);
        });
        setRolePermissions(nextMatrix);
      }
    } catch {
      // fallback to defaults
    }

    const savedRole = localStorage.getItem(STORAGE_KEY) as ActiveRole | null;
    const matchedRole = savedRole ? allAvailableRoles.find((r) => r.id === savedRole) : null;
    if (matchedRole) {
      setUser(getDemoUserForRole(matchedRole));
    } else {
      setUser(DEMO_USERS.admin);
      localStorage.setItem(STORAGE_KEY, "admin");
    }

    setIsLoading(false);
  }, []);

  const persistMatrix = useCallback((next: Record<string, Permission[]>) => {
    const safeAdmin = Array.from(new Set<Permission>([...(next.admin || []), "dashboard:view", "rbac:view"]));
    const sanitized: Record<string, Permission[]> = {
      ...next,
      admin: safeAdmin,
    };
    setRolePermissions(sanitized);
    localStorage.setItem(RBAC_STORAGE_KEY, JSON.stringify(sanitized));
  }, []);

  const loginAsRole = useCallback(
    (roleId: ActiveRole) => {
      const def = roles.find((r) => r.id === roleId) || ROLE_DEFINITIONS.admin;
      localStorage.setItem(STORAGE_KEY, def.id);
      setUser(getDemoUserForRole(def));
    },
    [roles]
  );

  const switchRole = useCallback(
    (roleId: ActiveRole) => {
      const def = roles.find((r) => r.id === roleId) || ROLE_DEFINITIONS.admin;
      localStorage.setItem(STORAGE_KEY, def.id);
      setUser(getDemoUserForRole(def));
    },
    [roles]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  const can = useCallback(
    (permission: Permission) => hasPermission(user?.role, permission, rolePermissions),
    [user?.role, rolePermissions]
  );

  const canVisit = useCallback(
    (pathname: string) => canAccessRoute(user?.role, pathname, rolePermissions),
    [user?.role, rolePermissions]
  );

  const togglePermission = useCallback(
    (role: ActiveRole, permission: Permission) => {
      if (role === "admin" && (permission === "dashboard:view" || permission === "rbac:view")) {
        return;
      }

      const current = new Set<Permission>(rolePermissions[role] || []);
      const group = RBAC_SCREEN_GROUPS.find(
        (g) => g.viewPermission === permission || g.items.some((i) => i.permission === permission)
      );

      if (current.has(permission)) {
        current.delete(permission);
        if (group && group.viewPermission === permission) {
          group.items.forEach((item) => current.delete(item.permission));
        }
      } else {
        current.add(permission);
        if (group) {
          current.add(group.viewPermission);
        }
      }

      persistMatrix({
        ...rolePermissions,
        [role]: Array.from(current),
      });
    },
    [rolePermissions, persistMatrix]
  );

  const setAllRolePermissions = useCallback(
    (next: Record<string, Permission[]>) => {
      persistMatrix(next);
    },
    [persistMatrix]
  );

  const createRole = useCallback(
    (input: CreateRoleInput): { ok: boolean; error?: string; role?: RoleDefinition } => {
      const cleanLabel = input.label.trim();
      if (!cleanLabel) {
        return { ok: false, error: "Please enter a role name" };
      }
      const slug = toRoleSlug(cleanLabel);
      if (!slug) {
        return { ok: false, error: "Role name must include letters or numbers" };
      }
      if (roles.some((r) => r.id === slug || r.label.toLowerCase() === cleanLabel.toLowerCase())) {
        return { ok: false, error: `Role "${cleanLabel}" already exists` };
      }

      const initialPerms = Array.from(new Set<Permission>(["dashboard:view", ...input.initialPermissions]));
      const newRole: RoleDefinition = {
        id: slug,
        label: cleanLabel,
        description:
          input.description.trim() || `Custom society role with ${initialPerms.length} configured permissions.`,
        defaultHome: "/dashboard",
        badgeColor: "success",
        permissions: initialPerms,
        isSystem: false,
      };

      const nextCustom = [...customRoles, newRole];
      setCustomRoles(nextCustom);
      localStorage.setItem(CUSTOM_ROLES_STORAGE_KEY, JSON.stringify(nextCustom));

      persistMatrix({
        ...rolePermissions,
        [newRole.id]: initialPerms,
      });

      return { ok: true, role: newRole };
    },
    [roles, customRoles, rolePermissions, persistMatrix]
  );

  const deleteRole = useCallback(
    (roleId: ActiveRole) => {
      if (roleId === "admin" || roleId === "branch_manager" || roleId === "cashier") return;
      const nextCustom = customRoles.filter((r) => r.id !== roleId);
      setCustomRoles(nextCustom);
      localStorage.setItem(CUSTOM_ROLES_STORAGE_KEY, JSON.stringify(nextCustom));

      const nextMatrix = { ...rolePermissions };
      delete nextMatrix[roleId];
      persistMatrix(nextMatrix);

      if (user?.role === roleId) {
        localStorage.setItem(STORAGE_KEY, "admin");
        setUser(DEMO_USERS.admin);
      }
    },
    [customRoles, rolePermissions, persistMatrix, user?.role]
  );

  const resetRbacDefaults = useCallback(() => {
    const defaults = getDefaultRolePermissions();
    const nextMatrix: Record<string, Permission[]> = { ...defaults };
    customRoles.forEach((cr) => {
      nextMatrix[cr.id] = rolePermissions[cr.id] || cr.permissions || ["dashboard:view"];
    });
    persistMatrix(nextMatrix);
  }, [customRoles, rolePermissions, persistMatrix]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      roles,
      rolePermissions,
      loginAsRole,
      switchRole,
      logout,
      can,
      canVisit,
      togglePermission,
      setAllRolePermissions,
      createRole,
      deleteRole,
      resetRbacDefaults,
    }),
    [
      user,
      isLoading,
      roles,
      rolePermissions,
      loginAsRole,
      switchRole,
      logout,
      can,
      canVisit,
      togglePermission,
      setAllRolePermissions,
      createRole,
      deleteRole,
      resetRbacDefaults,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
