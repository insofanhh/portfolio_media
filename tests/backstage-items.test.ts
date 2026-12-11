import test from "node:test";
import assert from "node:assert/strict";
import type { BackstageItem, PublicMedia, PublicProject } from "../src/lib/types";
import { mergeBackstageItems } from "../src/lib/backstage-items";
import { backstageSchema } from "../src/lib/validation";

const media = (id: string) => ({ id, caption: "" } as PublicMedia);
const project = (slug: string, ids: string[]) => ({ slug, title: slug, backstage: ids.map(media) } as PublicProject);

test("backstage merges independent and project media once and preserves every project link", () => {
  const independent: BackstageItem[] = [{ media: media("shared"), title: "A day on set", projects: [], source: "standalone" }];
  const items = mergeBackstageItems([project("one", ["shared", "photo"]), project("two", ["shared"])], independent);
  assert.deepEqual(items.map(item => item.media.id), ["shared", "photo"]);
  assert.deepEqual(items[0].projects.map(item => item.slug), ["one", "two"]);
  assert.equal(items[0].title, "A day on set");
  assert.deepEqual(independent[0].projects, []);
});

test("backstage entries validate revisions, ordering and bounded metadata", () => {
  const input = { title: "  Studio  ", alt: "", caption: "", sortOrder: 0, visible: true, revision: 0 };
  assert.equal(backstageSchema.parse(input).title, "Studio");
  for (const patch of [{ title: " " }, { title: "x".repeat(151) }, { alt: "x".repeat(181) }, { sortOrder: -1 }, { sortOrder: 1.2 }, { revision: -1 }, { visible: "true" }]) assert.equal(backstageSchema.safeParse({ ...input, ...patch }).success, false);
});
