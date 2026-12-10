import type { Prisma } from "@prisma/client";
import { db } from "./db";

export async function currentProfileMediaId(client?: Prisma.TransactionClient) {
  // Lock settings before media rows in mutations, so saving a portrait and deleting its project serialize.
  const settings = client
    ? (await client.$queryRaw<{ data: Prisma.JsonValue }[]>`SELECT data FROM SiteSettings WHERE id = 'site' FOR UPDATE`)[0]
    : await db.siteSettings.findUnique({ where: { id: "site" }, select: { data: true } });
  const value = typeof settings?.data === "string" ? JSON.parse(settings.data) : settings?.data;
  const data = value as { profileMediaId?: unknown } | undefined;
  return typeof data?.profileMediaId === "string" ? data.profileMediaId : "";
}
