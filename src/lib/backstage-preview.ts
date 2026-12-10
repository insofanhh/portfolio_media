import type { PublicMedia } from "./types";

type PreviewEntry = { media: Pick<PublicMedia, "id" | "kind"> };

/** Return source indexes so every preview opens the same item in the full gallery. */
export function selectBackstagePreview(items: readonly PreviewEntry[]) {
  if (!items.length) return { mainIndex: -1, secondaryIndexes: [] as number[] };
  const firstVideo = items.findIndex(entry => entry.media.kind === "video");
  const mainIndex = firstVideo >= 0 ? firstVideo : 0;
  const seen = new Set([items[mainIndex].media.id]);
  const remaining = items.map((entry, index) => ({ ...entry, index })).filter(entry => {
    if (seen.has(entry.media.id)) return false;
    seen.add(entry.media.id);
    return true;
  });
  const photos = remaining.filter(entry => entry.media.kind === "image");
  const videos = remaining.filter(entry => entry.media.kind === "video");
  return { mainIndex, secondaryIndexes: [...photos, ...videos].slice(0, 2).map(entry => entry.index) };
}
