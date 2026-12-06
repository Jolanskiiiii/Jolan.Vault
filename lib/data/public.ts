import "server-only";

import { cacheTag } from "next/cache";
import { db } from "@/lib/firebase/admin";
import { CACHE_TAGS } from "@/lib/data/tags";
import { COLLECTIONS, type Project } from "@/types/models";

/**
 * Everything a visitor can see, read without a session. These queries are the
 * only place that reads a collection unscoped by ownerId, and each one pins the
 * `publishedToPortfolio` flag in the query itself so an unpublished record
 * cannot reach a public page through this module.
 */
export async function listPublishedProjects(): Promise<Project[]> {
  "use cache";
  cacheTag(CACHE_TAGS.portfolio);

  const snapshot = await db()
    .collection(COLLECTIONS.projects)
    .where("publishedToPortfolio", "==", true)
    .orderBy("sortOrder", "asc")
    .orderBy("updatedAt", "desc")
    .limit(120)
    .get();

  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Project);
}

export async function getPublishedProject(slug: string): Promise<Project | null> {
  "use cache";
  cacheTag(CACHE_TAGS.portfolio);

  const snapshot = await db()
    .collection(COLLECTIONS.projects)
    .where("publishedToPortfolio", "==", true)
    .where("slug", "==", slug)
    .limit(1)
    .get();

  const doc = snapshot.docs[0];
  return doc ? ({ id: doc.id, ...doc.data() } as Project) : null;
}

/**
 * Project-linked notes, tasks and journal entries are private by construction:
 * no public read path exists for those collections, only for projects marked
 * published and the single siteContent document.
 */
export function publicProjectFields(project: Project) {
  return {
    id: project.id,
    title: project.title,
    slug: project.slug,
    summary: project.summary,
    body: project.body,
    status: project.status,
    category: project.category,
    technologies: project.technologies,
    coverImagePath: project.coverImagePath,
    repositoryUrl: project.repositoryUrl,
    demoUrl: project.demoUrl,
    featured: project.featured,
    updatedAt: project.updatedAt,
  };
}

export type PublicProject = ReturnType<typeof publicProjectFields>;
