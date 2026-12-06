"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { sendContactMessage } from "@/lib/actions/contact";
import { contactInputSchema, type ContactInput } from "@/lib/validation/entities";

/**
 * The form validates with the same contactInputSchema the action re-checks on
 * the server; the hidden "company" field is the honeypot. Success and failure
 * both render exactly what the action reported — the success panel only appears
 * when the Firestore write resolved.
 */
export function ContactForm() {
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({
    resolver: zodResolver(contactInputSchema),
    defaultValues: { name: "", email: "", subject: "", message: "" },
    mode: "onBlur",
  });

  async function onSubmit(values: ContactInput) {
    const formData = new FormData();
    formData.set("name", values.name);
    formData.set("email", values.email);
    formData.set("subject", values.subject ?? "");
    formData.set("message", values.message);
    formData.set("company", "");

    const result = await sendContactMessage(formData).catch(() => null);

    if (result && result.ok) {
      setSent(true);
      reset();
      return;
    }

    setError("root", {
      message:
        result?.error ??
        "The message could not be delivered. Please try again or use one of the links below.",
    });
    if (result?.fieldErrors) {
      for (const [field, messages] of Object.entries(result.fieldErrors)) {
        if (field === "name" || field === "email" || field === "subject" || field === "message") {
          setError(field, { message: messages[0] ?? "Please check this field." });
        }
      }
    }
  }

  if (sent) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-md border border-success/35 bg-success/8 px-5 py-6"
      >
        <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <div>
          <p className="text-sm font-medium text-foreground">Message delivered to the inbox.</p>
          <p className="mt-1 text-sm leading-relaxed text-foreground-muted">
            It is stored and waiting to be read — nothing here is auto-acknowledged on a schedule.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-3"
            onClick={() => setSent(false)}
          >
            Write another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
      {errors.root?.message ? <ErrorState message={errors.root.message} /> : null}

      {/* Bot trap — invisible to readers and to keyboard and screen-reader users. */}
      <div aria-hidden className="absolute left-[-9999px] h-px w-px overflow-hidden">
        <label htmlFor="contact-company">Company (leave empty)</label>
        <input id="contact-company" name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Your name"
          required
          autoComplete="name"
          maxLength={80}
          error={errors.name?.message}
          {...register("name")}
        />
        <Input
          label="Email"
          type="email"
          required
          autoComplete="email"
          error={errors.email?.message}
          hint="A real address — replies go where you wrote from."
          {...register("email")}
        />
      </div>

      <Input
        label="Subject"
        placeholder="Optional"
        maxLength={120}
        error={errors.subject?.message}
        {...register("subject")}
      />

      <Textarea
        label="Message"
        required
        rows={6}
        minLength={20}
        maxLength={4000}
        error={errors.message?.message}
        hint="Between 20 and 4000 characters."
        {...register("message")}
      />

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-foreground-subtle">
          Stored in the private inbox; it is never published or shared.
        </p>
        <Button type="submit" size="lg" isPending={isSubmitting}>
          <Send className="size-4" aria-hidden />
          {isSubmitting ? "Sending" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
