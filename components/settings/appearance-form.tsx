"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Monitor, Moon, PanelLeftClose, PanelLeftOpen, Save, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { Card, CardBody, CardFooter, CardHeader, Divider } from "@/components/ui/surface";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { applyFieldErrors } from "@/components/settings/form-utils";
import { appearanceInputSchema } from "@/components/settings/schemas";
import {
  applySidebarPreference,
  applyThemePreference,
  readStoredSidebar,
  readStoredTheme,
} from "@/components/settings/preferences";
import { saveSidebarPreference, saveTheme } from "@/lib/actions/settings";
import { THEME_PREFERENCES, type ThemePreference } from "@/lib/theme";

const THEME_META: Record<ThemePreference, { label: string; hint: string; icon: typeof Sun }> = {
  dark: { label: "Dark", hint: "Midnight & Platinum, the house default", icon: Moon },
  light: { label: "Light", hint: "Ink on paper, for bright rooms", icon: Sun },
  system: { label: "System", hint: "Follows your OS appearance", icon: Monitor },
};

const THEME_LABEL: Record<ThemePreference, string> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

export function AppearanceForm({
  theme,
  sidebarCollapsed,
}: {
  theme: ThemePreference;
  sidebarCollapsed: boolean;
}) {
  const { notify } = useToast();
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(appearanceInputSchema),
    defaultValues: { theme, sidebarCollapsed },
  });

  // Read after mount: the values live in `localStorage`, so touching them during
  // the first render would put the server and browser out of agreement on paper.
  const [device, setDevice] = useState<{ theme: ThemePreference | null; sidebar: boolean | null }>(
    { theme: null, sidebar: null },
  );

  useEffect(() => {
    setDevice({ theme: readStoredTheme(), sidebar: readStoredSidebar() });
  }, []);

  const selectedTheme = watch("theme") as ThemePreference | undefined;
  const selectedSidebar = Boolean(watch("sidebarCollapsed"));
  const themeDrift = device.theme !== null && device.theme !== (selectedTheme ?? theme);
  const sidebarDrift = device.sidebar !== null && device.sidebar !== selectedSidebar;

  async function onSubmit(values: { theme: ThemePreference; sidebarCollapsed: boolean }) {
    const themeResult = await saveTheme(values.theme);
    if (!themeResult.ok) {
      applyFieldErrors(themeResult.fieldErrors, setError);
      notify("error", "Appearance not saved", themeResult.error);
      return;
    }

    const sidebarResult = await saveSidebarPreference(Boolean(values.sidebarCollapsed));
    if (!sidebarResult.ok) {
      notify("error", "Sidebar default not saved", sidebarResult.error);
      return;
    }

    // Keeps the stored record and the pre-paint script (`public/theme.js`) in step.
    applyThemePreference(values.theme);
    applySidebarPreference(Boolean(values.sidebarCollapsed));
    setDevice({ theme: values.theme, sidebar: Boolean(values.sidebarCollapsed) });
    notify("success", "Appearance saved", "The workspace record and this browser now match.");
  }

  return (
    <Card>
      <CardHeader
        title="Appearance"
        description="Saved with the workspace, then written to this browser so the next load matches."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardBody className="space-y-6">
          <fieldset className="space-y-3">
            <legend className="text-xs font-medium tracking-wide text-foreground-muted">
              Colour theme
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {THEME_PREFERENCES.map((value) => {
                const meta = THEME_META[value];
                const Icon = meta.icon;
                return (
                  <label
                    key={value}
                    className="flex cursor-pointer items-start gap-3 rounded-sm border border-border bg-surface-elevated px-3 py-2.5 text-sm transition-colors duration-150 hover:bg-surface-hover"
                  >
                    <input
                      type="radio"
                      value={value}
                      className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
                      {...register("theme")}
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-foreground">
                        <Icon className="size-3.5 text-foreground-subtle" />
                        {meta.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-foreground-muted">{meta.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.theme ? (
              <p role="alert" className="text-xs text-danger">
                {String(errors.theme.message ?? "Choose a theme.")}
              </p>
            ) : null}
            <p className="text-xs text-foreground-subtle">
              The switch in the sidebar affects this browser only. Saving here records the choice for
              the workspace and writes the same value this browser reads before paint.
            </p>
            {themeDrift && device.theme ? (
              <Badge tone="warning">
                This browser is on {THEME_LABEL[device.theme]} — saving will switch it
              </Badge>
            ) : null}
          </fieldset>

          <Divider />

          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-foreground-muted">Sidebar</p>
            <Checkbox
              label="Start with the sidebar collapsed"
              hint="The shell reads this browser's copy on load; saving also writes it."
              {...register("sidebarCollapsed")}
            />
            <p className="flex items-center gap-1.5 text-xs text-foreground-subtle">
              {selectedSidebar ? (
                <PanelLeftOpen className="size-3.5" />
              ) : (
                <PanelLeftClose className="size-3.5" />
              )}
              {selectedSidebar
                ? "Collapsed: labels hide until the sidebar is expanded."
                : "Expanded: labels stay visible."}
            </p>
            {sidebarDrift ? (
              <Badge tone="warning">This browser currently differs</Badge>
            ) : null}
          </div>
        </CardBody>
        <CardFooter>
          <Button type="submit" isPending={isSubmitting}>
            <Save className="size-4" />
            Save appearance
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
