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
  ROUTE_PERMISSIONS,
  type RoleDefinition,
} from "@/lib/rbac";
import type { ActiveRole, AuthUser, BuiltInRole, Permission } from "@/types";
import {
  AUTH_USER_KEY,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
  UNAUTHORIZED_EVENT,
} from "@/services/api";
import {
  mapBackendRbacRole,
  mapDirectorToAuthUser,
  mapEmployeeToAuthUser,
  mapFrontendRoleToBackend,
  tarkaApi,
} from "@/services/tarkaApi";

export interface CreateRoleInput {
  label: string;
  description: string;
  initialPermissions: Permission[];
}

export interface RbacActionResult {
  ok: boolean;
  error?: string;
  role?: RoleDefinition;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isBackendSession: boolean;
  isDemoModeEnabled: boolean;
  roles: RoleDefinition[];
  rolePermissions: Record<string, Permission[]>;
  loginWithBackend: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; redirectTo?: string; user?: AuthUser }>;
  loginAsRole: (role: ActiveRole) => void;
  switchRole: (role: ActiveRole) => void;
  logout: () => void;
  can: (permission: Permission) => boolean;
  canVisit: (pathname: string) => boolean;
  refreshRbac: () => Promise<void>;
  togglePermission: (role: ActiveRole, permission: Permission) => Promise<RbacActionResult>;
  setAllRolePermissions: (next: Record<string, Permission[]>) => Promise<RbacActionResult>;
  createRole: (input: CreateRoleInput) => Promise<RbacActionResult>;
  deleteRole: (roleId: ActiveRole) => Promise<RbacActionResult>;
  resetRbacDefaults: () => Promise<RbacActionResult>;
}

const IS_DEMO_MODE_ENABLED =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === "true";

const DEFAULT_ROLES: RoleDefinition[] = [
  ROLE_DEFINITIONS.admin,
  ROLE_DEFINITIONS.branch_manager,
  ROLE_DEFINITIONS.cashier,
];

const okResult: RbacActionResult = { ok: true };

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  isBackendSession: false,
  isDemoModeEnabled: false,
  roles: DEFAULT_ROLES,
  rolePermissions: getDefaultRolePermissions(),
  loginWithBackend: async () => ({ ok: false }),
  loginAsRole: () => {},
  switchRole: () => {},
  logout: () => {},
  can: () => false,
  canVisit: () => false,
  refreshRbac: async () => {},
  togglePermission: async () => ({ ok: false }),
  setAllRolePermissions: async () => ({ ok: false }),
  createRole: async () => ({ ok: false }),
  deleteRole: async () => ({ ok: false }),
  resetRbacDefaults: async () => ({ ok: false }),
});

function toRoleSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildMatrixFromRoles(roleDefs: RoleDefinition[]): Record<string, Permission[]> {
  return Object.fromEntries(
    roleDefs.map((role) => [
      role.id,
      role.id === "admin"
        ? Array.from(new Set<Permission>([...role.permissions, "audit_logs:view"]))
        : role.permissions,
    ])
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBackendSession, setIsBackendSession] = useState(false);
  const [roles, setRoles] = useState<RoleDefinition[]>(DEFAULT_ROLES);
  const [rolePermissions, setRolePermissions] = useState<Record<string, Permission[]>>(
    getDefaultRolePermissions
  );

  const fetchAndApplyBackendRbac = useCallback(async () => {
    const backendRoles = await tarkaApi.getRbacRoles();
    if (!Array.isArray(backendRoles) || backendRoles.length === 0) return;
    const mappedRoles = backendRoles.map(mapBackendRbacRole);
    setRoles(mappedRoles);
    setRolePermissions(buildMatrixFromRoles(mappedRoles));
  }, []);

  const refreshRbac = useCallback(async () => {
    if (!getAuthToken()) return;
    await fetchAndApplyBackendRbac();
  }, [fetchAndApplyBackendRbac]);

  useEffect(() => {
    const restoreSession = async () => {
      const token = getAuthToken();
      if (token) {
        try {
          const savedUserRaw = localStorage.getItem(AUTH_USER_KEY);
          const savedUser = savedUserRaw ? (JSON.parse(savedUserRaw) as AuthUser) : null;
          if (savedUser?.role === "admin") {
            const [director] = await Promise.all([
              tarkaApi.getDirectorProfile(),
              fetchAndApplyBackendRbac().catch(() => {}),
            ]);
            const mapped = mapDirectorToAuthUser(director);
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(mapped));
            setUser(mapped);
            setIsBackendSession(true);
            setIsLoading(false);
            return;
          }
          const [employee] = await Promise.all([
            tarkaApi.getEmployeeProfile(),
            fetchAndApplyBackendRbac().catch(() => {}),
          ]);
          const mapped = mapEmployeeToAuthUser(employee);
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(mapped));
          setUser(mapped);
          setIsBackendSession(true);
          setIsLoading(false);
          return;
        } catch {
          clearAuthToken();
          setIsBackendSession(false);
          setUser(null);
          setIsLoading(false);
          return;
        }
      }

      if (!IS_DEMO_MODE_ENABLED) {
        setIsBackendSession(false);
        setUser(null);
        setIsLoading(false);
        return;
      }

      setUser(DEMO_USERS.admin);
      setIsLoading(false);
    };

    void restoreSession();
  }, [fetchAndApplyBackendRbac]);

  useEffect(() => {
    const onUnauthorized = () => {
      setIsBackendSession(false);
      setUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    };
  }, []);

  const persistDemoMatrix = useCallback((next: Record<string, Permission[]>) => {
    const safeAdmin = Array.from(
      new Set<Permission>([
        ...(next.admin || []),
        "dashboard:view",
        "rbac:view",
        "audit_logs:view",
      ])
    );
    const sanitized: Record<string, Permission[]> = {
      ...next,
      admin: safeAdmin,
    };
    setRolePermissions(sanitized);
  }, []);

  const loginWithBackend = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; redirectTo?: string; user?: AuthUser }> => {
      try {
        const res = await tarkaApi.loginStaff(email, password);
        setAuthToken(res.token);
        const mapped =
          res.user_type === "director"
            ? mapDirectorToAuthUser(res.user)
            : mapEmployeeToAuthUser(res.user);
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(mapped));

        let activeMatrix = rolePermissions;
        try {
          const backendRoles = await tarkaApi.getRbacRoles();
          if (Array.isArray(backendRoles) && backendRoles.length > 0) {
            const mappedRoles = backendRoles.map(mapBackendRbacRole);
            setRoles(mappedRoles);
            activeMatrix = buildMatrixFromRoles(mappedRoles);
            setRolePermissions(activeMatrix);
          }
        } catch {
          // Keep current RBAC matrix if roles endpoint is unreachable
        }

        const candidateHome = res.default_home || "/dashboard";
        let redirectTo = "/dashboard";
        if (canAccessRoute(mapped.role, candidateHome, activeMatrix)) {
          redirectTo = candidateHome;
        } else {
          const firstPermitted = Object.keys(ROUTE_PERMISSIONS).find((route) =>
            canAccessRoute(mapped.role, route, activeMatrix)
          );
          if (firstPermitted) {
            redirectTo = firstPermitted;
          }
        }

        setUser(mapped);
        setIsBackendSession(true);
        return { ok: true, redirectTo, user: mapped };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Unable to connect to backend API",
        };
      }
    },
    [rolePermissions]
  );

  const loginAsRole = useCallback(
    (roleId: ActiveRole) => {
      if (!IS_DEMO_MODE_ENABLED) return;
      clearAuthToken();
      setIsBackendSession(false);
      const def = roles.find((r) => r.id === roleId) || ROLE_DEFINITIONS.admin;
      setUser(getDemoUserForRole(def));
    },
    [roles]
  );

  const switchRole = useCallback(
    (roleId: ActiveRole) => {
      if (!IS_DEMO_MODE_ENABLED || isBackendSession) return;
      clearAuthToken();
      setIsBackendSession(false);
      const def = roles.find((r) => r.id === roleId) || ROLE_DEFINITIONS.admin;
      setUser(getDemoUserForRole(def));
    },
    [roles, isBackendSession]
  );

  const logout = useCallback(() => {
    if (getAuthToken()) {
      void tarkaApi.logoutStaff().catch((error) => {
        console.error("Failed to record staff logout", error);
      });
    }
    clearAuthToken();
    setIsBackendSession(false);
    setRoles(DEFAULT_ROLES);
    setRolePermissions(getDefaultRolePermissions());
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
    async (role: ActiveRole, permission: Permission): Promise<RbacActionResult> => {
      if (
        role === "admin" &&
        ["dashboard:view", "rbac:view", "audit_logs:view"].includes(permission)
      ) {
        return { ok: false, error: "Core Chairman permissions cannot be disabled" };
      }

      const previousMatrix = rolePermissions;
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

      const nextPermissionsForRole = Array.from(current);
      const nextMatrix = {
        ...rolePermissions,
        [role]: nextPermissionsForRole,
      };

      if (!isBackendSession) {
        persistDemoMatrix(nextMatrix);
        return okResult;
      }

      setRolePermissions(nextMatrix);
      try {
        const updated = await tarkaApi.updateRbacRolePermissions(
          mapFrontendRoleToBackend(role),
          nextPermissionsForRole
        );
        const mapped = mapBackendRbacRole(updated);
        setRoles((prev) => prev.map((r) => (r.id === mapped.id ? mapped : r)));
        setRolePermissions((prev) => ({
          ...prev,
          [mapped.id]: mapped.permissions,
        }));
        return okResult;
      } catch (err) {
        setRolePermissions(previousMatrix);
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to update role permissions",
        };
      }
    },
    [rolePermissions, isBackendSession, persistDemoMatrix]
  );

  const setAllRolePermissions = useCallback(
    async (next: Record<string, Permission[]>): Promise<RbacActionResult> => {
      if (!isBackendSession) {
        persistDemoMatrix(next);
        return okResult;
      }

      const previousMatrix = rolePermissions;
      const changedEntries = Object.entries(next).filter(([roleId, perms]) => {
        const prevSet = new Set(rolePermissions[roleId] || []);
        const nextSet = new Set(perms);
        if (prevSet.size !== nextSet.size) return true;
        return Array.from(nextSet).some((p) => !prevSet.has(p));
      });

      setRolePermissions(next);
      try {
        const updatedRoles = await Promise.all(
          changedEntries.map(([roleId, perms]) =>
            tarkaApi.updateRbacRolePermissions(mapFrontendRoleToBackend(roleId), perms)
          )
        );
        const mappedUpdates = updatedRoles.map(mapBackendRbacRole);
        const updateById = new Map(mappedUpdates.map((r) => [r.id, r]));
        setRoles((prev) => prev.map((r) => updateById.get(r.id) || r));
        setRolePermissions((prev) => ({
          ...prev,
          ...Object.fromEntries(mappedUpdates.map((r) => [r.id, r.permissions])),
        }));
        return okResult;
      } catch (err) {
        setRolePermissions(previousMatrix);
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to save permissions to backend",
        };
      }
    },
    [isBackendSession, rolePermissions, persistDemoMatrix]
  );

  const createRole = useCallback(
    async (input: CreateRoleInput): Promise<RbacActionResult> => {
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

      const initialPerms = Array.from(
        new Set<Permission>(["dashboard:view", ...input.initialPermissions])
      );

      if (isBackendSession) {
        try {
          const created = await tarkaApi.createRbacRole({
            label: cleanLabel,
            description: input.description.trim(),
            badge_color: "success",
            permissions: initialPerms,
          });
          const mapped = mapBackendRbacRole(created);
          setRoles((prev) => [...prev, mapped]);
          setRolePermissions((prev) => ({
            ...prev,
            [mapped.id]: mapped.permissions,
          }));
          return { ok: true, role: mapped };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Failed to create role in backend",
          };
        }
      }

      const newRole: RoleDefinition = {
        id: slug,
        label: cleanLabel,
        description:
          input.description.trim() ||
          `Custom society role with ${initialPerms.length} configured permissions.`,
        defaultHome: "/dashboard",
        badgeColor: "success",
        permissions: initialPerms,
        isSystem: false,
      };

      const nextRoles = [...roles, newRole];
      setRoles(nextRoles);

      persistDemoMatrix({
        ...rolePermissions,
        [newRole.id]: initialPerms,
      });

      return { ok: true, role: newRole };
    },
    [roles, rolePermissions, isBackendSession, persistDemoMatrix]
  );

  const deleteRole = useCallback(
    async (roleId: ActiveRole): Promise<RbacActionResult> => {
      if (roleId === "admin" || roleId === "branch_manager" || roleId === "cashier") {
        return { ok: false, error: "Built-in system roles cannot be deleted" };
      }

      if (isBackendSession) {
        try {
          await tarkaApi.deleteRbacRole(mapFrontendRoleToBackend(roleId));
          setRoles((prev) => prev.filter((r) => r.id !== roleId));
          setRolePermissions((prev) => {
            const next = { ...prev };
            delete next[roleId];
            return next;
          });
          return okResult;
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Failed to delete role",
          };
        }
      }

      const nextRoles = roles.filter((r) => r.id !== roleId);
      setRoles(nextRoles);

      const nextMatrix = { ...rolePermissions };
      delete nextMatrix[roleId];
      persistDemoMatrix(nextMatrix);

      if (user?.role === roleId) {
        if (IS_DEMO_MODE_ENABLED) {
          setUser(DEMO_USERS.admin);
        } else {
          logout();
        }
      }

      return okResult;
    },
    [roles, rolePermissions, persistDemoMatrix, user?.role, isBackendSession, logout]
  );

  const resetRbacDefaults = useCallback(async (): Promise<RbacActionResult> => {
    const defaults = getDefaultRolePermissions();

    if (isBackendSession) {
      try {
        const updated = await Promise.all([
          tarkaApi.updateRbacRolePermissions("director", defaults.admin),
          tarkaApi.updateRbacRolePermissions("manager", defaults.branch_manager),
          tarkaApi.updateRbacRolePermissions("cashier", defaults.cashier),
        ]);
        const mappedUpdates = updated.map(mapBackendRbacRole);
        const updateById = new Map(mappedUpdates.map((r) => [r.id, r]));
        setRoles((prev) => prev.map((r) => updateById.get(r.id) || r));
        setRolePermissions((prev) => ({
          ...prev,
          ...Object.fromEntries(mappedUpdates.map((r) => [r.id, r.permissions])),
        }));
        return okResult;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to reset role defaults",
        };
      }
    }

    const nextMatrix: Record<string, Permission[]> = { ...defaults };
    roles
      .filter((r) => !r.isSystem)
      .forEach((cr) => {
        nextMatrix[cr.id] = rolePermissions[cr.id] || cr.permissions || ["dashboard:view"];
      });
    persistDemoMatrix(nextMatrix);
    return okResult;
  }, [roles, rolePermissions, isBackendSession, persistDemoMatrix]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isBackendSession,
      isDemoModeEnabled: IS_DEMO_MODE_ENABLED,
      roles,
      rolePermissions,
      loginWithBackend,
      loginAsRole,
      switchRole,
      logout,
      can,
      canVisit,
      refreshRbac,
      togglePermission,
      setAllRolePermissions,
      createRole,
      deleteRole,
      resetRbacDefaults,
    }),
    [
      user,
      isLoading,
      isBackendSession,
      roles,
      rolePermissions,
      loginWithBackend,
      loginAsRole,
      switchRole,
      logout,
      can,
      canVisit,
      refreshRbac,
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
