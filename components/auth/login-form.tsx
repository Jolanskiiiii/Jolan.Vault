"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LockKeyhole, LogIn } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { signInWithPassword } from "@/lib/firebase/client";
import { loginFormSchema, type LoginFormValues } from "@/lib/validation/auth";

/**
 * Only a same-origin dashboard path may be honoured from ?next=. A protocol or
 * a protocol-relative "//" would leave the site, and a backslash is treated as a
 * slash by some browsers, so both are rejected rather than normalised.
 */
function safeTarget(value: string | null): Route {
  const candidate = value?.replace(/\\/g, "/") ?? "";
  if (
    candidate.startsWith("/dashboard/") &&
    !candidate.startsWith("//") &&
    !candidate.includes("://")
  ) {
    return candidate as Route;
  }
  return "/dashboard" as Route;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
    mode: "onBlur",
  });

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);
    try {
      const idToken = await signInWithPassword(values.email, values.password);
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; redirectTo?: string }
        | null;

      if (!response.ok || result?.ok !== true) {
        setFormError(
          result?.reason ??
            (response.status === 429
              ? "Too many attempts. Wait a minute and try again."
              : "Sign-in could not be completed."),
        );
        return;
      }

      router.replace(safeTarget(result.redirectTo ?? searchParams.get("next")));
      router.refresh();
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code: unknown }).code)
          : "";
      if (code.includes("invalid-credential") || code.includes("user-not-found")) {
        setFormError("Email or password is incorrect.");
      } else if (code.includes("too-many-requests")) {
        setFormError("Too many attempts on this device. Try again later.");
      } else {
        setFormError("Sign-in could not be completed. Check your connection and try again.");
      }
    }
  }

  return (
    <Card>
      <CardHeader
        title="Owner sign-in"
        description="The workspace is single-owner. An address that is not on the allowlist is rejected without revealing whether it exists."
      />
      <CardBody>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          {formError ? <ErrorState message={formError} /> : null}

          <Input
            label="Email"
            type="email"
            autoComplete="email"
            required
            error={errors.email?.message}
            hint="The address you created in Firebase Authentication."
            {...register("email")}
          />

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            error={errors.password?.message}
            {...register("password")}
          />

          <Button type="submit" size="lg" isPending={isSubmitting} className="w-full">
            {isSubmitting ? (
              <LockKeyhole className="size-4 animate-pulse" />
            ) : (
              <LogIn className="size-4" />
            )}
            {isSubmitting ? "Verifying" : "Enter the vault"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
