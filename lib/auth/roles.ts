export const USER_ROLES = ["operator", "poster"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function dashboardPathForRole(role: UserRole) {
  return role === "operator" ? "/operator/dashboard" : "/dashboard";
}
