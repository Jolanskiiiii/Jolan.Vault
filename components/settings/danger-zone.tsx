"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Eraser, Inbox, TriangleAlert } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Card, CardBody, CardHeader, Divider } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { clearSiteContentAction } from "@/lib/actions/site-content";
import { deleteArchivedMessages } from "@/components/inbox/actions";
import { inboxHref } from "@/components/settings/tabs";

type Target = "portfolio" | "archived" | null;

export function DangerZone({
  archivedCount,
  published,
}: {
  archivedCount: number;
  published: boolean;
}) {
  const { notify } = useToast();
  const [target, setTarget] = useState<Target>(null);
  const [pending, setPending] = useState(false);

  async function run() {
    if (!target) return;
    setPending(true);
    const result =
      target === "portfolio" ? await clearSiteContentAction() : await deleteArchivedMessages();
    setPending(false);
    const label = target;
    setTarget(null);

    if (!result.ok) {
      notify("error", label === "portfolio" ? "Nothing was reset" : "Nothing was deleted", result.error);
      return;
    }
    if (label === "portfolio") {
      notify("success", "Portfolio content reset", "Reload the settings page to see the blank draft.");
    } else {
      notify(
        "success",
        result.data ? `${result.data} ${result.data === 1 ? "message" : "messages"} deleted` : "Nothing to delete",
      );
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Danger zone"
          description="Two irreversible writes, each behind a confirmation that says exactly what it touches."
        />
        <CardBody className="space-y-6">
          <section className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <TriangleAlert className="size-4 text-danger" />
                Reset portfolio content
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-foreground-muted">
                Overwrites the single <code className="font-mono text-xs">siteContent/main</code>{" "}
                document with blank defaults: headline, introduction, biography, interests, goals,
                achievements, education, skills and social links all go back to empty.
                {published
                  ? " The public site stops publishing as soon as it is saved."
                  : " The site is not published right now, so nothing visible changes."}{" "}
                Projects, notes and files are untouched. There is no history, so this cannot be undone.
              </p>
            </div>
            <Button variant="danger" onClick={() => setTarget("portfolio")}>
              <Eraser className="size-4" />
              Reset content
            </Button>
          </section>

          <Divider />

          <section className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Inbox className="size-4 text-warning" />
                Purge archived messages
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-foreground-muted">
                {archivedCount === 0
                  ? "Nothing is archived right now, so this would delete zero documents."
                  : `Deletes every contact message with status Archived — ${archivedCount} ${
                      archivedCount === 1 ? "document" : "documents"
                    }. The sender's email address is not stored anywhere else, so their message is gone.`}{" "}
                New and Read messages are never touched by this.
              </p>
              <Link
                href={inboxHref("Archived")}
                className={[buttonClasses("ghost", "sm"), "mt-3"].join(" ")}
              >
                Review the archive first
              </Link>
            </div>
            <Button variant="danger" onClick={() => setTarget("archived")} disabled={archivedCount === 0}>
              Delete {archivedCount}
            </Button>
          </section>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="What this page will not do" description="Deliberately out of reach." />
        <CardBody className="space-y-3 text-sm leading-relaxed text-foreground-muted">
          <p>
            There is no workspace delete here. Notes, journal entries, files, projects and the
            Firebase user account are not removed by anything on this page, and no action in this
            module can wipe them.
          </p>
          <p>
            Storage files are only listed and measured by this module — deleting an object from the
            bucket happens in the files module, not here.
          </p>
          <p>
            Firestore rules and indexes are read from the repository, not the deployment. Nothing on
            this page can publish <span className="font-mono text-xs">firestore.rules</span> or{" "}
            <span className="font-mono text-xs">firestore.indexes.json</span>, and it cannot tell you
            whether they have been deployed.
          </p>
          <p>
            <Link href={"/dashboard/settings/messages" as Route} className="text-accent underline">
              Contact inbox
            </Link>{" "}
            holds the messages behind the counts above.
          </p>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={target !== null}
        isPending={pending}
        title={target === "portfolio" ? "Reset portfolio content" : "Purge archived messages"}
        confirmLabel={target === "portfolio" ? "Reset content" : `Delete ${archivedCount}`}
        onCancel={() => setTarget(null)}
        onConfirm={() => void run()}
        body={
          target === "portfolio" ? (
            <>
              <p>
                Every field in the shared <span className="font-mono text-xs">siteContent</span>{" "}
                document is replaced with blanks, including the headline and introduction that keep
                the site published.
              </p>
              <p className="mt-3">
                Nothing else is changed, and there is no undo — retype the copy from scratch.
              </p>
            </>
          ) : (
            <>
              <p>
                {archivedCount} archived {archivedCount === 1 ? "message" : "messages"} will be
                permanently deleted, along with the sender name, email address and text stored with
                each one.
              </p>
              <p className="mt-3">New and Read messages stay. There is no trash folder to recover from.</p>
            </>
          )
        }
      />
    </div>
  );
}
