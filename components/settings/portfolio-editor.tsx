"use client";

import { useId, type ReactNode } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import type { Route } from "next";
import { ArrowDown, ArrowUp, ExternalLink, Plus, RotateCcw, Save, X } from "lucide-react";
import { Button, IconButton, buttonClasses } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardFooter, CardHeader, Divider } from "@/components/ui/surface";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { applyFieldErrors, valuesToFormData } from "@/components/settings/form-utils";
import { StringListEditor } from "@/components/settings/list-editor";
import { saveSiteContentAction } from "@/lib/actions/site-content";
import { siteContentInputSchema, type SiteContentInput } from "@/lib/validation/entities";
import type { SiteContent } from "@/types/models";
import { cn } from "@/lib/utils";

const LIMITS = {
  biography: 12,
  interests: 24,
  careerGoals: 12,
  achievements: 40,
  education: 20,
  skills: 60,
  socialLinks: 12,
};

function rootMessage(entry: unknown): string | undefined {
  if (!entry || typeof entry !== "object") return undefined;
  const message = (entry as { message?: unknown }).message;
  return typeof message === "string" ? message : undefined;
}

function RowShell({
  heading,
  index,
  total,
  onMove,
  onRemove,
  children,
}: {
  heading: string;
  index: number;
  total: number;
  onMove: (delta: number) => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <li className="rounded-md border border-border bg-surface-elevated p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs tracking-wide text-foreground-muted uppercase">
          {heading} {index + 1} of {total}
        </p>
        <div className="flex items-center gap-1">
          <IconButton label={`Move ${heading} ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)} className="size-8 disabled:opacity-35">
            <ArrowUp className="size-3.5" />
          </IconButton>
          <IconButton
            label={`Move ${heading} ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="size-8 disabled:opacity-35"
          >
            <ArrowDown className="size-3.5" />
          </IconButton>
          <IconButton label={`Remove ${heading} ${index + 1}`} onClick={onRemove} className="size-8 hover:text-danger">
            <X className="size-3.5" />
          </IconButton>
        </div>
      </div>
      {children}
    </li>
  );
}

function AddRow({
  onClick,
  disabled,
  label,
  count,
  max,
}: {
  onClick: () => void;
  disabled: boolean;
  label: string;
  count: number;
  max: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" size="sm" onClick={onClick} disabled={disabled}>
        <Plus className="size-3.5" />
        {label}
      </Button>
      <p className={cn("text-xs", disabled ? "text-warning" : "text-foreground-subtle")}>
        {count} of {max} allowed
      </p>
    </div>
  );
}

export function PortfolioEditor({ content, published }: { content: SiteContent; published: boolean }) {
  const { notify } = useToast();
  const sectionId = useId();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(siteContentInputSchema),
    defaultValues: {
      headline: content.headline,
      introduction: content.introduction,
      biography: content.biography,
      interests: content.interests,
      careerGoals: content.careerGoals,
      achievements: content.achievements,
      education: content.education,
      skills: content.skills,
      socialLinks: content.socialLinks,
      profileImagePath: content.profileImagePath ?? "",
    },
  });

  const achievements = useFieldArray({ control, name: "achievements" });
  const education = useFieldArray({ control, name: "education" });
  const skills = useFieldArray({ control, name: "skills" });
  const socialLinks = useFieldArray({ control, name: "socialLinks" });

  const biography = (watch("biography") as string[] | undefined) ?? [];
  const interests = (watch("interests") as string[] | undefined) ?? [];
  const careerGoals = (watch("careerGoals") as string[] | undefined) ?? [];

  function bindList(name: "biography" | "interests" | "careerGoals", max: number) {
    return {
      onChange: (next: string[]) =>
        setValue(name, next.slice(0, max) as never, { shouldDirty: true, shouldValidate: true }),
    };
  }

  async function onSubmit(values: SiteContentInput) {
    const result = await saveSiteContentAction(valuesToFormData(values));
    if (!result.ok) {
      const applied = applyFieldErrors(result.fieldErrors, setError);
      notify(
        "error",
        applied > 0 ? "Portfolio not saved — check the marked fields" : "Portfolio not saved",
        result.error,
      );
      return;
    }
    reset(values);
    notify("success", "Portfolio content saved", "The public site reads the new values now.");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <Card>
        <CardHeader
          title="Portfolio content"
          description="The single siteContent document the public pages read."
          actions={
            <Badge tone={published ? "success" : "warning"}>{published ? "Published" : "Not published"}</Badge>
          }
        />
        <CardBody className="space-y-5">
          <Input
            label="Headline"
            required
            maxLength={120}
            hint="Shown as the hero line on the public site."
            error={errors.headline?.message}
            {...register("headline")}
          />
          <Textarea
            label="Introduction"
            required
            rows={4}
            maxLength={400}
            hint="One paragraph, under 400 characters."
            error={errors.introduction?.message}
            {...register("introduction")}
          />
          <Input
            label="Profile image URL"
            type="url"
            inputMode="url"
            placeholder="https://…"
            hint="Optional. Vault file paths are not wired to this field."
            error={errors.profileImagePath?.message}
            {...register("profileImagePath")}
          />
          {!published ? (
            <p className="text-xs text-foreground-subtle">
              A headline and an introduction are both required before the public site counts as
              published.
            </p>
          ) : (
            <Link href={"/" as Route} className={buttonClasses("ghost", "sm")}>
              <ExternalLink className="size-3.5" />
              View public site
            </Link>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Narrative" description="Plain string arrays, ordered as displayed." />
        <CardBody className="space-y-6">
          <StringListEditor
            title="Biography paragraphs"
            hint="Each entry becomes one paragraph, top to bottom."
            values={biography}
            max={LIMITS.biography}
            multiline
            error={rootMessage(errors.biography)}
            addLabel="Add paragraph"
            rowLabel="Paragraph"
            placeholder="Write the paragraph…"
            {...bindList("biography", LIMITS.biography)}
          />

          <Divider />

          <StringListEditor
            title="Interests"
            values={interests}
            max={LIMITS.interests}
            error={rootMessage(errors.interests)}
            addLabel="Add interest"
            rowLabel="Interest"
            placeholder="e.g. Type design"
            {...bindList("interests", LIMITS.interests)}
          />

          <Divider />

          <StringListEditor
            title="Career goals"
            values={careerGoals}
            max={LIMITS.careerGoals}
            error={rootMessage(errors.careerGoals)}
            addLabel="Add goal"
            rowLabel="Goal"
            placeholder="Where this is going"
            {...bindList("careerGoals", LIMITS.careerGoals)}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Structured lists"
          description="Add, reorder and remove rows; blank rows are dropped on save."
        />
        <CardBody className="space-y-8" id={`${sectionId}-lists`}>
          <section className="space-y-3" aria-label="Achievements">
            <h3 className="text-sm font-medium text-foreground">Achievements</h3>
            <ul className="space-y-3">
              {achievements.fields.map((field, index) => (
                <RowShell
                  key={field.id}
                  heading="Achievement"
                  index={index}
                  total={achievements.fields.length}
                  onMove={(delta) => achievements.move(index, index + delta)}
                  onRemove={() => achievements.remove(index)}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Title"
                      required
                      maxLength={120}
                      error={errors.achievements?.[index]?.title?.message}
                      {...register(`achievements.${index}.title`)}
                    />
                    <Input
                      label="Period"
                      maxLength={60}
                      placeholder="2024 – 2025"
                      error={errors.achievements?.[index]?.period?.message}
                      {...register(`achievements.${index}.period`)}
                    />
                  </div>
                  <div className="mt-3 space-y-3">
                    <Textarea
                      label="Detail"
                      rows={2}
                      maxLength={500}
                      error={errors.achievements?.[index]?.detail?.message}
                      {...register(`achievements.${index}.detail`)}
                    />
                    <Input
                      label="Link"
                      type="url"
                      placeholder="https://…"
                      hint="Optional, must be a full URL."
                      error={errors.achievements?.[index]?.link?.message}
                      {...register(`achievements.${index}.link`)}
                    />
                  </div>
                </RowShell>
              ))}
            </ul>
            <AddRow
              onClick={() => achievements.append({ title: "", detail: "", period: "", link: "" })}
              disabled={achievements.fields.length >= LIMITS.achievements}
              label="Add achievement"
              count={achievements.fields.length}
              max={LIMITS.achievements}
            />
            {rootMessage(errors.achievements) ? (
              <p role="alert" className="text-xs text-danger">
                {rootMessage(errors.achievements)}
              </p>
            ) : null}
          </section>

          <Divider />

          <section className="space-y-3" aria-label="Education">
            <h3 className="text-sm font-medium text-foreground">Education</h3>
            <ul className="space-y-3">
              {education.fields.map((field, index) => (
                <RowShell
                  key={field.id}
                  heading="Education"
                  index={index}
                  total={education.fields.length}
                  onMove={(delta) => education.move(index, index + delta)}
                  onRemove={() => education.remove(index)}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Institution"
                      required
                      maxLength={120}
                      error={errors.education?.[index]?.institution?.message}
                      {...register(`education.${index}.institution`)}
                    />
                    <Input
                      label="Credential"
                      maxLength={120}
                      error={errors.education?.[index]?.credential?.message}
                      {...register(`education.${index}.credential`)}
                    />
                    <Input
                      label="Period"
                      maxLength={60}
                      placeholder="2019 – 2023"
                      error={errors.education?.[index]?.period?.message}
                      {...register(`education.${index}.period`)}
                    />
                    <Input
                      label="Detail"
                      maxLength={500}
                      error={errors.education?.[index]?.detail?.message}
                      {...register(`education.${index}.detail`)}
                    />
                  </div>
                </RowShell>
              ))}
            </ul>
            <AddRow
              onClick={() => education.append({ institution: "", credential: "", period: "", detail: "" })}
              disabled={education.fields.length >= LIMITS.education}
              label="Add education entry"
              count={education.fields.length}
              max={LIMITS.education}
            />
            {rootMessage(errors.education) ? (
              <p role="alert" className="text-xs text-danger">
                {rootMessage(errors.education)}
              </p>
            ) : null}
          </section>

          <Divider />

          <section className="space-y-3" aria-label="Skills">
            <h3 className="text-sm font-medium text-foreground">Skills</h3>
            <ul className="space-y-3">
              {skills.fields.map((field, index) => (
                <RowShell
                  key={field.id}
                  heading="Skill"
                  index={index}
                  total={skills.fields.length}
                  onMove={(delta) => skills.move(index, index + delta)}
                  onRemove={() => skills.remove(index)}
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Skill"
                      required
                      maxLength={60}
                      error={errors.skills?.[index]?.name?.message}
                      {...register(`skills.${index}.name`)}
                    />
                    <Input
                      label="Group"
                      maxLength={60}
                      placeholder="Frontend"
                      error={errors.skills?.[index]?.group?.message}
                      {...register(`skills.${index}.group`)}
                    />
                    <Input
                      label="Level"
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      hint="Confidence, 0 to 100."
                      error={errors.skills?.[index]?.level?.message}
                      {...register(`skills.${index}.level`, { valueAsNumber: true })}
                    />
                  </div>
                </RowShell>
              ))}
            </ul>
            <AddRow
              onClick={() => skills.append({ name: "", group: "", level: 60 })}
              disabled={skills.fields.length >= LIMITS.skills}
              label="Add skill"
              count={skills.fields.length}
              max={LIMITS.skills}
            />
            {rootMessage(errors.skills) ? (
              <p role="alert" className="text-xs text-danger">
                {rootMessage(errors.skills)}
              </p>
            ) : null}
          </section>

          <Divider />

          <section className="space-y-3" aria-label="Social links">
            <h3 className="text-sm font-medium text-foreground">Social links</h3>
            <ul className="space-y-3">
              {socialLinks.fields.map((field, index) => (
                <RowShell
                  key={field.id}
                  heading="Link"
                  index={index}
                  total={socialLinks.fields.length}
                  onMove={(delta) => socialLinks.move(index, index + delta)}
                  onRemove={() => socialLinks.remove(index)}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Label"
                      required
                      maxLength={40}
                      placeholder="GitHub"
                      error={errors.socialLinks?.[index]?.label?.message}
                      {...register(`socialLinks.${index}.label`)}
                    />
                    <Input
                      label="URL"
                      required
                      type="url"
                      placeholder="https://github.com/…"
                      error={errors.socialLinks?.[index]?.url?.message}
                      {...register(`socialLinks.${index}.url`)}
                    />
                  </div>
                </RowShell>
              ))}
            </ul>
            <AddRow
              onClick={() => socialLinks.append({ label: "", url: "" })}
              disabled={socialLinks.fields.length >= LIMITS.socialLinks}
              label="Add social link"
              count={socialLinks.fields.length}
              max={LIMITS.socialLinks}
            />
            {rootMessage(errors.socialLinks) ? (
              <p role="alert" className="text-xs text-danger">
                {rootMessage(errors.socialLinks)}
              </p>
            ) : null}
          </section>
        </CardBody>
        <CardFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              reset({
                headline: content.headline,
                introduction: content.introduction,
                biography: content.biography,
                interests: content.interests,
                careerGoals: content.careerGoals,
                achievements: content.achievements,
                education: content.education,
                skills: content.skills,
                socialLinks: content.socialLinks,
                profileImagePath: content.profileImagePath ?? "",
              })
            }
            disabled={!isDirty}
          >
            <RotateCcw className="size-4" />
            Discard changes
          </Button>
          <Button type="submit" isPending={isSubmitting} disabled={!isDirty && !isSubmitting}>
            <Save className="size-4" />
            Save portfolio
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
