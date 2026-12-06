import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  Code2,
  FolderOpen,
  LayoutDashboard,
  NotebookText,
  Settings,
  Sparkles,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";

import type { Route } from "next";

export type DashboardNavItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
  description: string;
};

export const DASHBOARD_NAV: DashboardNavItem[] = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    description: "Today at a glance",
  },
  {
    href: "/dashboard/vault",
    label: "My Vault",
    icon: FolderOpen,
    description: "Files and folders",
  },
  {
    href: "/dashboard/projects",
    label: "Projects",
    icon: SquareKanban,
    description: "Initiatives and progress",
  },
  {
    href: "/dashboard/tasks",
    label: "Tasks",
    icon: CheckSquare,
    description: "Everything to do",
  },
  {
    href: "/dashboard/notes",
    label: "Notes",
    icon: NotebookText,
    description: "Working knowledge",
  },
  {
    href: "/dashboard/journal",
    label: "Journal",
    icon: BookOpen,
    description: "Daily entries",
  },
  {
    href: "/dashboard/learning",
    label: "Learning Hub",
    icon: Sparkles,
    description: "Resources in progress",
  },
  {
    href: "/dashboard/snippets",
    label: "Code Library",
    icon: Code2,
    description: "Reusable snippets",
  },
  {
    href: "/dashboard/calendar",
    label: "Calendar",
    icon: CalendarDays,
    description: "Events and deadlines",
  },
  {
    href: "/dashboard/settings",
    label: "Settings",
    icon: Settings,
    description: "Workspace preferences",
  },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}
