"use client";

import { useState } from "react";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { markAllNewAsRead } from "@/components/inbox/actions";

/**
 * The one bulk write the inbox offers. It is scoped to status New by the action,
 * so Read and Archived rows are never touched.
 */
export function MarkAllRead({ newCount }: { newCount: number }) {
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    const result = await markAllNewAsRead();
    setPending(false);
    setOpen(false);
    if (!result.ok) {
      notify("error", "Nothing was marked read", result.error);
      return;
    }
    notify(
      "success",
      result.data === 0 ? "No unread messages" : `${result.data} marked read`,
      result.data === 0 ? "Every message was already Read or Archived." : undefined,
    );
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        disabled={newCount === 0}
        title={newCount === 0 ? "Nothing is unread" : undefined}
      >
        <CheckCheck className="size-3.5" />
        Mark {newCount > 0 ? newCount : "all"} as read
      </Button>

      <ConfirmDialog
        open={open}
        isPending={pending}
        title="Mark unread messages as read"
        confirmLabel={`Mark ${newCount} as read`}
        onCancel={() => setOpen(false)}
        onConfirm={() => void run()}
        body={
          <>
            <p>
              Every message with status New becomes Read — {newCount}{" "}
              {newCount === 1 ? "message" : "messages"}. Nothing is deleted and the text stays
              exactly as it arrived.
            </p>
            <p className="mt-3">
              You can still reopen a message row by row afterwards if you marked something too early.
            </p>
          </>
        }
      />
    </>
  );
}
