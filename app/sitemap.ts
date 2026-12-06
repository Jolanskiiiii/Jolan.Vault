import type { MetadataRoute } from "next";
import { listPublishedProjects } from "@/lib/data/public";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * Static public routes plus one entry per published project slug. If the cached
 * read fails, the sitemap still lists the fixed routes. Nothing private —
 * journals, notes, tasks, files, snippets, events, messages or settings — is
 * ever enumerated here; this module can only see the two public helpers.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL.replace(/\/+$/, "");

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/projects`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/skills`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/achievements`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/contact`, changeFrequency: "yearly", priority: 0.5 },
  ];

  try {
    const projects = await listPublishedProjects();
    const projectEntries: MetadataRoute.Sitemap = projects.map((project) => ({
      url: `${base}/projects/${project.slug}`,
      lastModified: project.updatedAt ? new Date(project.updatedAt) : undefined,
      changeFrequency: "monthly",
      priority: project.featured ? 0.8 : 0.7,
    }));
    return [...staticRoutes, ...projectEntries];
  } catch {
    return staticRoutes;
  }
}
