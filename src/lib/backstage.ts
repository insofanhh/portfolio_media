import { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { publishedProjects } from "./projects";
import { mergeBackstageItems } from "./backstage-items";
import type { BackstageItem, PublicMedia } from "./types";

export const backstageInclude = { media: { include: { variants: true } } } satisfies Prisma.BackstageMediaInclude;
export const publishedBackstage = unstable_cache(async (): Promise<BackstageItem[]> => {
  const rows = await db.backstageMedia.findMany({
    where: { visible: true, publicSnapshot: { not: Prisma.DbNull }, media: { status: "READY" } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: { title: true, publicSnapshot: true },
  });
  return rows.map(row => ({ title: row.title, media: row.publicSnapshot as unknown as PublicMedia, projects: [], source: "standalone" }));
}, ["published-backstage"], { tags: ["published-backstage"], revalidate: 60 });

export async function backstageItems() {
  const [projects, standalone] = await Promise.all([publishedProjects(), publishedBackstage()]);
  return mergeBackstageItems(projects, standalone);
}
