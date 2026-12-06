import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import { getSiteContent, isSitePublished } from "@/lib/data/site";
import { listPublishedProjects, publicProjectFields } from "@/lib/data/public";
import { buttonClasses } from "@/components/ui/button";
import { ErrorState, EmptyState } from "@/components/ui/status";
import { SectionHeading } from "@/components/ui/surface";
import { ProjectCard, toProjectCardData } from "@/components/site/project-card";
import { TextSkeleton, ProjectCardSkeleton } from "@/components/site/skeletons";
import { SiteNavLinkRow } from "@/components/site/site-empty";

export const metadata = {
  description:
    "Selected work and writing from Jolan — projects, skills and the story behind them, with a private workspace on the same roof.",
};

/**
 * Everything below reads only the sanctioned public helpers. Each read is
 * `use cache`, so the whole page lands in the static shell; the Suspense
 * boundaries exist for the request-time failure path, and each pocket turns a
 * rejected read into an honest error panel rather than invented copy.
 */
export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
      <section className="grid gap-12 py-20 md:grid-cols-12 md:py-28">
        <div className="md:col-span-7">
          <Suspense fallback={<TextSkeleton lines={4} />}>
            <Hero />
          </Suspense>
        </div>
        <div className="md:col-span-5 md:pt-2">
          <Suspense fallback={<div className="h-24 rounded-md bg-surface-elevated/60" />}>
            <IntroAside />
          </Suspense>
        </div>
      </section>

      <Divider />

      <section aria-labelledby="selected-work-heading" className="py-16 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="Selected work"
            title="Published projects"
            id="selected-work-heading"
          />
          <Link
            href="/projects"
            className="group inline-flex items-center gap-1.5 text-sm text-foreground-muted underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
          >
            All projects
            <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div className="mt-10">
          <Suspense fallback={<ProjectCardSkeleton />}>
            <SelectedWork />
          </Suspense>
        </div>
      </section>

      <Divider />

      <section aria-labelledby="elsewhere-heading" className="py-16 md:py-20">
        <SectionHeading
          eyebrow="Under one roof"
          title="More rooms in the house"
          id="elsewhere-heading"
          description="The public side of the vault, one floor at a time."
        />
        <ul className="mt-10 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {ROOMS.map((room) => (
            <li key={room.href} className="bg-surface">
              <Link
                href={room.href}
                className="flex h-full flex-col gap-2 px-5 py-6 transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span className="text-base text-foreground">{room.label}</span>
                <span className="text-sm leading-relaxed text-foreground-muted">
                  {room.description}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Divider() {
  return <hr className="border-border" />;
}

const ROOMS: Array<{ href: Route; label: string; description: string }> = [
  { href: "/projects", label: "Projects", description: "Everything released to the portfolio." },
  { href: "/skills", label: "Skills", description: "Tooling and craft, grouped and rated." },
  { href: "/about", label: "About", description: "The biography behind the work." },
  { href: "/contact", label: "Contact", description: "One form, straight to the inbox." },
];

async function Hero() {
  const content = await getSiteContent().catch(() => null);

  if (!content) {
    return (
      <ErrorState
        title="Content unavailable"
        message="The site content could not be loaded right now. Please refresh."
      />
    );
  }

  if (!isSitePublished(content)) {
    return (
      <>
        <p className="eyebrow">JOLAN.VAULT</p>
        <h1 className="mt-6 max-w-2xl text-4xl leading-[1.08] text-foreground md:text-5xl">
          Your world. Under one roof.
        </h1>
        <div className="mt-10 max-w-xl">
          <EmptyState
            title="This portfolio is not published yet"
            description="The owner has not written the headline and introduction yet. What will appear here is their own words and their released work — nothing is filled in automatically."
            action={
              <SiteNavLinkRow exclude="/" />
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      <p className="eyebrow">JOLAN.VAULT — Portfolio</p>
      <h1 className="mt-6 max-w-2xl text-4xl leading-[1.08] text-foreground md:text-5xl lg:text-[3.4rem]">
        {content.headline}
      </h1>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link href="/projects" className={buttonClasses("primary", "lg")}>
          See the work
        </Link>
        <Link href="/about" className={buttonClasses("secondary", "lg")}>
          About Jolan
        </Link>
      </div>
    </>
  );
}

async function IntroAside() {
  const content = await getSiteContent().catch(() => null);
  if (!content || !content.introduction.trim()) return null;

  return (
    <div className="border-l border-border pl-6">
      <p className="text-lg leading-relaxed text-foreground-muted">{content.introduction}</p>
      {content.interests.length > 0 ? (
        <p className="mt-6 flex flex-wrap gap-1.5">
          {content.interests.slice(0, 6).map((interest) => (
            <span
              key={interest}
              className="rounded-sm border border-border px-2 py-0.5 text-xs text-foreground-subtle"
            >
              {interest}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

async function SelectedWork() {
  const projects = await listPublishedProjects().catch(() => null);

  if (!projects) {
    return (
      <ErrorState
        title="Projects unavailable"
        message="The published project list could not be loaded right now. Please refresh."
      />
    );
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        title="Nothing published yet"
        description="Projects appear here the moment they are marked public in the vault. Until then this list is honestly empty."
      />
    );
  }

  const curated = [...projects].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 3);

  return (
    <ul className="grid list-none gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {curated.map((project, index) => (
        <li key={project.id}>
          <ProjectCard project={toProjectCardData(publicProjectFields(project))} priority={index === 0} />
        </li>
      ))}
    </ul>
  );
}
