import test from "node:test";
import assert from "node:assert/strict";
import { selectBackstagePreview } from "../src/lib/backstage-preview";

function entry(id: string, kind: "image" | "video") { return { media: { id, kind } }; }

test("fills both supporting slots when the gallery has one photo and multiple videos", () => {
  const items = [entry("v0", "video"), entry("v1", "video"), entry("photo", "image"), ...Array.from({ length: 6 }, (_, i) => entry(`v${i + 2}`, "video"))];
  const result = selectBackstagePreview(items);
  assert.equal(result.mainIndex, 0);
  assert.deepEqual(result.secondaryIndexes, [2, 1]);
  assert.equal(items[result.secondaryIndexes[0]].media.id, "photo");
  assert.equal(items[result.secondaryIndexes[1]].media.id, "v1");
});

test("keeps the photo-first composition and source indexes even if the main video is later", () => {
  const items = [entry("photo0", "image"), entry("video0", "video"), entry("video1", "video"), entry("photo1", "image"), entry("photo2", "image")];
  assert.deepEqual(selectBackstagePreview(items), { mainIndex: 1, secondaryIndexes: [0, 3] });
});

test("supports photo-only and video-only galleries without repeating the featured item", () => {
  for (const kind of ["image", "video"] as const) {
    assert.deepEqual(selectBackstagePreview([entry("a", kind), entry("b", kind), entry("c", kind)]), { mainIndex: 0, secondaryIndexes: [1, 2] });
  }
});

test("does not invent media when fewer than three distinct items exist", () => {
  assert.deepEqual(selectBackstagePreview([]), { mainIndex: -1, secondaryIndexes: [] });
  assert.deepEqual(selectBackstagePreview([entry("one", "image")]), { mainIndex: 0, secondaryIndexes: [] });
  assert.deepEqual(selectBackstagePreview([entry("photo", "image"), entry("video", "video")]), { mainIndex: 1, secondaryIndexes: [0] });
});

test("ignores reused media ids and preserves the correct modal index for each unique item", () => {
  const items = [entry("main", "video"), entry("main", "video"), entry("photo", "image"), entry("photo", "image"), entry("other", "video")];
  assert.deepEqual(selectBackstagePreview(items), { mainIndex: 0, secondaryIndexes: [2, 4] });
});
