import { requireOwner } from "@/lib/auth/dal";
import { DashboardShell } from "@/components/dashboard/shell";

/**
 * The whole workspace reads a request-bound session cookie, so nothing here can
 * be prerendered into an instant-navigation shell. Blocking on the server is the
 * honest trade: `loading.tsx` covers the wait.
 */
export const instant = false;

export const metadata = {
  title: { template: "%s · JOLAN.VAULT", default: "Workspace · JOLAN.VAULT" },
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();

  return <DashboardShell>{children}</DashboardShell>;
}
