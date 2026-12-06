import type { HTMLAttributes, ReactNode } from "react";

type DivProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className, children, ...rest }: DivProps) {
  return (
    <div
      className={["rounded-md border border-border bg-surface shadow-elevated", className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={[
        "flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-4 md:px-6",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="min-w-0">
        <h2 className="truncate text-lg text-foreground">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm text-foreground-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: DivProps) {
  return (
    <div className={["px-5 py-5 md:px-6", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: DivProps) {
  return (
    <div
      className={[
        "flex flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-4 md:px-6",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={["border-border", className].filter(Boolean).join(" ")} />;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  id,
  compact = false,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  id?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <header className={["max-w-2xl", className].filter(Boolean).join(" ")}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2
        id={id}
        className={
          compact
            ? "mt-1 text-lg leading-tight text-foreground"
            : "mt-3 text-3xl leading-tight text-foreground md:text-4xl"
        }
      >
        {title}
      </h2>
      {description ? (
        <p
          className={[
            compact ? "mt-1 text-sm text-foreground-muted" : "mt-4 text-base leading-relaxed text-foreground-muted",
          ].join(" ")}
        >
          {description}
        </p>
      ) : null}
    </header>
  );
}

/** The h1 every module page opens with, so the heading order stays linear. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={[
        "flex flex-wrap items-start justify-between gap-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="min-w-0 max-w-2xl">
        <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">{title}</h1>
        {description ? (
          <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
