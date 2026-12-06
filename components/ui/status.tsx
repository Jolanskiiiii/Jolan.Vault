import type { ComponentType, ReactNode } from "react";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-elevated text-foreground-muted",
  success: "border-success/35 bg-success/12 text-success",
  warning: "border-warning/35 bg-warning/12 text-warning",
  danger: "border-danger/35 bg-danger/12 text-danger",
  info: "border-info/35 bg-info/12 text-info",
  accent: "border-accent/40 bg-accent/12 text-accent",
};

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={["animate-pulse rounded-sm bg-surface-elevated", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={["flex flex-col gap-3", className].filter(Boolean).join(" ")} role="status">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border px-6 py-14 text-center",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {Icon ? <Icon className="size-6 text-foreground-subtle" /> : null}
      <h3 className="text-lg text-foreground">{title}</h3>
      {description ? (
        <p className="max-w-md text-sm leading-relaxed text-foreground-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  action,
  className,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={[
        "flex flex-col items-start gap-3 rounded-md border border-danger/35 bg-danger/8 px-5 py-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div>
        <h3 className="text-sm font-medium text-danger">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-foreground-muted">{message}</p>
      </div>
      {action}
    </div>
  );
}

const FILL: Record<BadgeTone, string> = {
  neutral: "bg-foreground-muted",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  accent: "bg-accent",
};

export function ProgressBar({
  value,
  label,
  tone = "accent",
  className,
}: {
  value: number;
  label?: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className={["flex flex-col gap-1.5", className].filter(Boolean).join(" ")}>
      {label ? (
        <div className="flex items-baseline justify-between text-xs text-foreground-muted">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{clamped}%</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Progress"}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated"
      >
        <div className={`h-full ${FILL[tone]}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
