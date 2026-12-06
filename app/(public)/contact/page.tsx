import { Suspense } from "react";
import { ExternalLink, Mail } from "lucide-react";
import { getSiteContent } from "@/lib/data/site";
import { isExternalUrl } from "@/lib/utils";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Skeleton } from "@/components/ui/status";
import { ContactForm } from "@/components/site/contact-form";

export const metadata = {
  title: "Contact",
  description: "Send a message straight to the private inbox.",
};

export default function ContactPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <PageHeader
        title="Contact"
        description="One form, one inbox. Messages land in the private vault — they are never published."
      />

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card>
            <CardHeader
              title="Write a message"
              description="Name, a reply-to address and at least a couple of sentences. Replies go back to the address you provide."
            />
            <CardBody>
              <ContactForm />
            </CardBody>
          </Card>
        </div>

        <aside className="lg:col-span-5">
          <h2 className="eyebrow">Elsewhere</h2>
          <div className="mt-4">
            <Suspense fallback={<Skeleton className="h-32 w-full" />}>
              <Channels />
            </Suspense>
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * Published channels only: no address is invented or leaked from configuration,
 * so with no social links the honest answer is "this form is the door".
 */
async function Channels() {
  const content = await getSiteContent().catch(() => null);
  const links = (content?.socialLinks ?? []).filter((link) => isExternalUrl(link.url));

  if (links.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-border bg-surface px-5 py-4">
        <Mail className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden />
        <p className="text-sm leading-relaxed text-foreground-muted">
          This form is the only published channel right now. If you would rather reach out
          somewhere else, the links may appear on the about page later.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border border-y border-border">
      {links.map((link) => (
        <li key={`${link.label}-${link.url}`}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 py-3 text-sm text-foreground-muted transition-colors duration-150 hover:text-foreground"
          >
            <span>{link.label}</span>
            <ExternalLink
              className="size-3.5 text-foreground-subtle transition-colors duration-150 group-hover:text-foreground"
              aria-hidden
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
