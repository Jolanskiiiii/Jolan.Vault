import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth/dal";
import { getVaultSnapshot, parseVaultSort, parseVaultView } from "@/lib/data/vault";
import { VaultBrowser } from "@/components/vault/browser";
import { ErrorState } from "@/components/ui/status";

export const metadata: Metadata = { title: "My Vault" };

function readQuery(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim().slice(0, 120) : "";
}

export default async function VaultRootPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { uid } = await requireOwner();
  const params = await searchParams;
  const read = {
    folderId: null,
    view: parseVaultView(params.view),
    query: readQuery(params.q),
    sort: parseVaultSort(params.sort),
  };

  const snapshot = await getVaultSnapshot(uid, read).catch((error: unknown) => {
    console.error("[vault] root read failed", error);
    return null;
  });

  if (!snapshot) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <ErrorState
          title="The vault could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing was changed — reload once the workspace is back."
        />
      </div>
    );
  }

  return <VaultBrowser snapshot={snapshot} folderId={null} rootHref="/dashboard/vault" />;
}
