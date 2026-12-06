import Link from "next/link";
import type { ReactNode } from "react";
import { Inbox, Settings2 } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { getProfile } from "@/lib/data/profile";
import { getWorkspaceSettings } from "@/lib/data/settings";
import { getSiteContent, isSitePublished } from "@/lib/data/site";
import { listCategories } from "@/lib/data/categories";
import { countOwned, sumOwned } from "@/lib/data/firestore";
import { COLLECTIONS } from "@/types/models";
import { Badge, ErrorState } from "@/components/ui/status";
import { PageHeader } from "@/components/ui/surface";
import { buttonClasses } from "@/components/ui/button";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { ProfileForm } from "@/components/settings/profile-form";
import { AppearanceForm } from "@/components/settings/appearance-form";
import { StoragePanel } from "@/components/settings/storage-panel";
import { BackendStatus } from "@/components/settings/backend-status";
import { PortfolioEditor } from "@/components/settings/portfolio-editor";
import { CategoryManager } from "@/components/settings/category-manager";
import { DangerZone } from "@/components/settings/danger-zone";
import { inboxHref, readSettingsTab, type SettingsTab } from "@/components/settings/tabs";
import { countMessagesByStatus } from "@/components/inbox/queries";

export const metadata = { title: "Settings" };

/**
 * One route, six sections, selected by `?tab=`. Every read is scoped to the
 * signed-in owner and happens inside the branch that needs it, so opening the
 * appearance panel does not pay for a category scan.
 */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;
  const tab = readSettingsTab(Array.isArray(params.tab) ? params.tab[0] : params.tab);

  const unread = await countMessagesByStatus(owner.uid, "New").catch((error: unknown) => {
    console.error("[settings] unread count failed", error);
    return null;
  });

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Settings"
        description="Workspace profile, appearance, storage budget, public portfolio content, shared categories and the destructive ends of this app."
        actions={
          <Link href={inboxHref()} className={buttonClasses("secondary", "md")}>
            <Inbox className="size-4" />
            Messages
            {unread && unread > 0 ? <Badge tone="accent">{unread}</Badge> : null}
          </Link>
        }
      />

      <div className="mt-6">
        <SettingsTabs active={tab} />
      </div>

      <section
        role="tabpanel"
        id={`settings-panel-${tab}`}
        aria-labelledby={`settings-tab-${tab}`}
        tabIndex={-1}
        className="mt-6 focus-visible:outline-none"
      >
        {await renderPanel(tab, owner.uid, owner.email)}
      </section>

      <p className="mt-8 flex items-center gap-2 text-xs text-foreground-subtle">
        <Settings2 className="size-3.5" aria-hidden />
        Changes here write to the owner&apos;s workspace records only. Nothing on this page reaches
        another account.
      </p>
    </div>
  );
}

function Failed({ what }: { what: string }) {
  return (
    <ErrorState
      title={`${what} could not be read`}
      message="Firestore is unreachable, or the backend credentials for this deployment are missing. Fix the environment, then reload — no change was written."
    />
  );
}

async function renderPanel(tab: SettingsTab, uid: string, email: string): Promise<ReactNode> {
  try {
    switch (tab) {
      case "profile": {
        const profile = await getProfile(uid);
        return (
          <ProfileForm
            displayName={profile?.displayName ?? email.split("@")[0] ?? "Owner"}
            photoURL={profile?.photoURL ?? null}
            email={profile?.email ?? email}
          />
        );
      }

      case "appearance": {
        const settings = await getWorkspaceSettings(uid);
        return (
          <AppearanceForm
            theme={settings.theme}
            sidebarCollapsed={settings.sidebarCollapsed}
          />
        );
      }

      case "storage": {
        const [settings, usedBytes, fileCount] = await Promise.all([
          getWorkspaceSettings(uid),
          sumOwned(COLLECTIONS.files, uid, "sizeBytes"),
          countOwned(COLLECTIONS.files, uid),
        ]);
        return (
          <div className="space-y-6">
            <StoragePanel
              quotaBytes={settings.storageQuotaBytes}
              usedBytes={usedBytes}
              fileCount={fileCount}
            />
            <BackendStatus />
          </div>
        );
      }

      case "portfolio": {
        const content = await getSiteContent(uid);
        return <PortfolioEditor content={content} published={isSitePublished(content)} />;
      }

      case "categories": {
        const categories = await listCategories(uid);
        return <CategoryManager categories={categories} />;
      }

      case "danger": {
        const [archivedCount, content] = await Promise.all([
          countMessagesByStatus(uid, "Archived"),
          getSiteContent(uid),
        ]);
        return (
          <DangerZone
            archivedCount={Number(archivedCount)}
            published={isSitePublished(content)}
          />
        );
      }
    }
  } catch (error) {
    console.error(`[settings] ${tab} panel failed`, error);
    return <Failed what={tab} />;
  }
}
