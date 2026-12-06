import { TIME_ZONE, ownerEmails, readEnvStatus, readPublicEnv } from "@/lib/env";
import { Card, CardBody, CardHeader } from "@/components/ui/surface";
import { Badge } from "@/components/ui/status";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-border py-2 last:border-b-0">
      <dt className="text-xs tracking-wide text-foreground-muted uppercase">{label}</dt>
      <dd className="font-mono text-sm break-all text-foreground">{value}</dd>
    </div>
  );
}

/**
 * Public Firebase identifiers only, plus the *names* of any environment variables
 * that are absent. No value of a server-side variable is ever read into this
 * render: `readEnvStatus` returns a missing list precisely so a page can be
 * honest about configuration without exposing it.
 */
export function BackendStatus() {
  const status = readEnvStatus();
  const publicEnv = status.missing.some((key) => key.startsWith("NEXT_PUBLIC_"))
    ? null
    : readPublicEnv();
  // `ownerEmails()` validates the server environment and throws when it is
  // incomplete, so it is only reachable once `readEnvStatus` reports ready.
  const owners = status.ready ? ownerEmails() : [];

  return (
    <Card>
      <CardHeader
        title="Backend wiring"
        description="Which Firebase project this deployment talks to."
        actions={
          <Badge tone={status.ready ? "success" : "warning"}>
            {status.ready ? "Configured" : `${status.missing.length} unset`}
          </Badge>
        }
      />
      <CardBody className="space-y-4">
        {publicEnv ? (
          <dl className="space-y-0">
            <Row label="Project ID" value={publicEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID} />
            <Row label="Auth domain" value={publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN} />
            <Row label="Storage bucket" value={publicEnv.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET} />
          </dl>
        ) : (
          <p className="text-sm text-foreground-muted">
            The public Firebase configuration is incomplete, so the project identifiers cannot be
            shown yet.
          </p>
        )}

        <dl className="space-y-0">
          <Row label="Workspace timezone" value={TIME_ZONE} />
          {owners.length > 0 ? (
            <Row
              label="Allowed sign-ins"
              value={owners.length === 1 ? (owners[0] ?? "—") : `${owners.length} addresses`}
            />
          ) : (
            <Row label="Allowed sign-ins" value="Not readable until OWNER_EMAILS is set" />
          )}
        </dl>

        {!status.ready ? (
          <div role="status" className="rounded-sm border border-warning/35 bg-warning/8 px-4 py-3">
            <p className="text-sm text-foreground">Missing environment variables</p>
            <ul className="mt-2 space-y-1">
              {status.missing.map((name) => (
                <li key={name} className="font-mono text-xs text-foreground-muted">
                  {name}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-foreground-subtle">
              Names only — set the values in the deployment environment or in the gitignored
              .env.local file.
            </p>
          </div>
        ) : (
          <p className="text-xs text-foreground-subtle">
            Every required environment variable is present. Values are never printed here, including
            the session secret and the service account.
          </p>
        )}

        <p className="text-xs leading-relaxed text-foreground-subtle">
          Firestore access rules and composite indexes live in the repository as
          <span className="font-mono"> firestore.rules</span> and
          <span className="font-mono"> firestore.indexes.json</span>. This page cannot tell you
          whether either has been deployed to the project above — that is only visible in the
          Firebase console.
        </p>
      </CardBody>
    </Card>
  );
}
