import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth/dal";
import { getFolderOrNull, getVaultSnapshot, parseVaultSort, parseVaultView } from "@/lib/data/vault";
import { VaultBrowser } from "@/components/vault/browser";
import { ErrorState } from "@/components/ui/status";

function readQuery(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim().slice(0, 120) : "";
}

/** `notFound()` inside metadata would throw away the page render, so this one is tolerant. */
async function folderName(folderId: string): Promise<string | null> {
  try {
    const { uid } = await requireOwner();
    const folder = await getFolderOrNull(uid, folderId);
    return folder?.name ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ folderId: string }>;
}): Promise<Metadata> {
  const { folderId } = await params;
  const name = await folderName(folderId);
  return {
    title: name ? `Vault · ${name}` : "My Vault",
    other: { robots: "noindex" },
  };
}

export default async function VaultFolderPage({
  params,
  searchParams,
}: {
  params: Promise<{ folderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { uid } = await requireOwner();
  const { folderId } = await params;
  const search = await searchParams;
  const read = {
    folderId,
    view: parseVaultView(search.view),
    query: readQuery(search.q),
    sort: parseVaultSort(search.sort),
  };
  const folder = await getFolderOrNull(uid, folderId);

  // Unknown id or a foreign one: both answer 404, never "empty folder".
  if (!folder) notFound();

  const snapshot = await getVaultSnapshot(uid, read).catch((error: unknown) => {
    console.error("[vault] folder read failed", error);
    return null;
  });

  if (!snapshot) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <ErrorState
          title="This folder could not be read"
          message={`Firestore is unreachable for “${folder.name}”. Nothing was changed — reload once the workspace is back.`}
        />
      </div>
    );
  }

  return <VaultBrowser snapshot={snapshot} folderId={folder.id} rootHref={`/dashboard/vault/${folder.id}`} />;
}
