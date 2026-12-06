import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getSessionOwner } from "@/lib/auth/dal";
import { readEnvStatus } from "@/lib/env";
import { LoginForm } from "@/components/auth/login-form";
import { Card, CardBody } from "@/components/ui/surface";
import { Skeleton } from "@/components/ui/status";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Owner sign-in for the private JOLAN.VAULT workspace.",
  robots: { index: false, follow: false },
};

/**
 * The session read is request-time work, so under Cache Components it has to
 * live inside a Suspense boundary rather than at the top of the page.
 */
async function LoginGate() {
  const owner = await getSessionOwner();
  if (owner) redirect("/dashboard");
  return <LoginForm />;
}

export default function LoginPage() {
  const status = readEnvStatus();

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-8 px-5 py-16">
      <header className="text-center">
        <Link href="/" className="inline-flex flex-col items-center gap-2">
          <span className="font-display text-4xl tracking-tight text-foreground">JOLAN.VAULT</span>
          <span className="eyebrow">Your world. Under one roof.</span>
        </Link>
      </header>

      {status.ready ? (
        <Suspense fallback={<Skeleton className="h-80 w-full" />}>
          <LoginGate />
        </Suspense>
      ) : (
        <Card>
          <CardBody>
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <h2 className="text-base text-foreground">Backend not configured</h2>
                <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
                  Sign-in stays disabled until these environment variables are present. The
                  public portfolio works without them.
                </p>
                <ul className="mt-3 flex flex-col gap-1 font-mono text-xs text-foreground-subtle">
                  {status.missing.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      <p className="text-center text-xs text-foreground-subtle">
        <Link href="/" className="text-foreground-muted underline-offset-4 hover:underline">
          Return to the public portfolio
        </Link>
      </p>
    </main>
  );
}
