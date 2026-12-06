import Image from "next/image";

/**
 * Stored image values are either bare storage paths or full https URLs. Only
 * the two hosts next.config.ts allowlists (the Firebase bucket, directly or
 * via storage.googleapis.com) are rendered through next/image; anything else
 * is skipped rather than crashing the optimizer or tripping the CSP.
 */
function bucketName(): string | null {
  const raw = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!raw) return null;
  const name = raw.replace(/^gs:\/\//, "").replace(/\/.*$/, "");
  return name || null;
}

export function storageImageSrc(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (/^https:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const bucket = bucketName();
      if (!bucket) return null;
      if (url.hostname === bucket) return trimmed;
      if (
        url.hostname === "storage.googleapis.com" &&
        url.pathname.startsWith(`/${bucket}/`)
      ) {
        return trimmed;
      }
      return null;
    } catch {
      return null;
    }
  }

  const bucket = bucketName();
  if (!bucket) return null;
  const path = trimmed.replace(/^\/+/, "");
  return `https://storage.googleapis.com/${bucket}/${path}`;
}

/** Editorial cover frame: a hairline border and a fixed ratio, no shadows. */
export function SiteImage({
  storagePath,
  alt,
  className,
  sizes,
  priority = false,
}: {
  storagePath: string | null | undefined;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const src = storageImageSrc(storagePath);
  if (!src) return null;

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes ?? "(max-width: 768px) 100vw, 50vw"}
      priority={priority}
      className={`object-cover ${className ?? ""}`.trim()}
    />
  );
}
