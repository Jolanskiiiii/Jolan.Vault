"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { applyFieldErrors, valuesToFormData } from "@/components/settings/form-utils";
import { profileInputSchema } from "@/components/settings/schemas";
import { saveProfile } from "@/lib/actions/settings";

export function ProfileForm({
  displayName,
  photoURL,
  email,
}: {
  displayName: string;
  photoURL: string | null;
  email: string;
}) {
  const { notify } = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileInputSchema),
    defaultValues: { displayName, photoURL: photoURL ?? "" },
    mode: "onBlur",
  });

  async function onSubmit(values: { displayName: string; photoURL?: string }) {
    const result = await saveProfile(valuesToFormData({ ...values }));
    if (!result.ok) {
      applyFieldErrors(result.fieldErrors, setError);
      notify("error", "Profile not saved", result.error);
      return;
    }
    notify("success", "Profile updated");
  }

  return (
    <Card>
      <CardHeader
        title="Profile"
        description="The name used by the workspace shell and the public site's byline."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardBody className="space-y-5">
          <div aria-describedby="profile-email-hint" className="flex flex-col gap-1.5">
            <span className="text-xs font-medium tracking-wide text-foreground-muted">
              Sign-in email
            </span>
            <p id="profile-email-hint" className="font-mono text-sm text-foreground">
              {email}
            </p>
            <p className="text-xs text-foreground-subtle">
              Managed in Firebase Authentication. Changing it here is not possible from the
              dashboard.
            </p>
          </div>

          <Input
            label="Display name"
            required
            maxLength={60}
            autoComplete="name"
            error={errors.displayName?.message}
            {...register("displayName")}
          />

          <Input
            label="Avatar URL"
            type="url"
            inputMode="url"
            placeholder="https://…"
            hint="An externally hosted image. Uploads to Storage are not wired to this field."
            error={errors.photoURL?.message}
            {...register("photoURL")}
          />
        </CardBody>
        <CardFooter>
          <Button type="submit" isPending={isSubmitting} disabled={!isDirty && !isSubmitting}>
            <Save className="size-4" />
            Save profile
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
