import test from "node:test";
import assert from "node:assert/strict";
import { completedParts, expectedPartBytes, uploadPartSize } from "../src/lib/r2-upload";

test("multipart completion rejects truncated, reordered and oversized R2 objects", () => {
  const size = uploadPartSize + 123;
  const valid = [{ ETag: "first", PartNumber: 1, Size: uploadPartSize }, { ETag: "last", PartNumber: 2, Size: 123 }];
  assert.equal(expectedPartBytes(size, 2), 123);
  assert.throws(() => expectedPartBytes(size, 3));
  assert.throws(() => expectedPartBytes(size, 0));
  assert.throws(() => completedParts(valid.slice(0, 1), size));
  assert.throws(() => completedParts([...valid].reverse(), size));
  assert.throws(() => completedParts([valid[0], { ...valid[1], Size: 124 }], size));
  assert.throws(() => completedParts([valid[0], { ...valid[1], ETag: undefined }], size));
  assert.deepEqual(completedParts(valid, size), [{ ETag: "first", PartNumber: 1 }, { ETag: "last", PartNumber: 2 }]);
});
