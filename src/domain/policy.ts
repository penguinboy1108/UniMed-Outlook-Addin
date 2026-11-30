import { TeamRole, UserContext } from "./models";

export function roleFor(context: UserContext, teamId: string): TeamRole | undefined {
  return context.teams.find((access) => access.teamId === teamId)?.role;
}

export function canEdit(context: UserContext, teamId: string): boolean {
  const role = roleFor(context, teamId);
  return context.isGlobalAdmin || role === "Leader" || role === "Editor";
}

export function effectiveRole(roles: TeamRole[]): TeamRole | undefined {
  return (["Leader", "Editor", "Member"] as TeamRole[]).find((role) => roles.includes(role));
}
