import test from "node:test";
import assert from "node:assert/strict";
import { defaultSkills, maxSkills, normalizeSkills } from "../src/lib/skills";
import { settingsSchema, skillsSchema } from "../src/lib/validation";
import { defaultSettings } from "../src/lib/types";

test("legacy settings receive independent defaults; explicitly empty skills remain hidden", () => {
  const skills = normalizeSkills(undefined);
  assert.deepEqual(skills, defaultSkills);
  skills[0].title = "Changed locally";
  assert.notEqual(skills[0].title, defaultSkills[0].title);
  assert.deepEqual(normalizeSkills([]), []);
  const { skills: omitted, ...legacy } = defaultSettings;
  assert.ok(omitted.length);
  assert.equal(settingsSchema.parse(legacy).skills, undefined);
  assert.deepEqual(settingsSchema.parse({ ...legacy, skills: [] }).skills, []);
});

test("skills reject unsafe icons, duplicate IDs, blank titles and oversized lists", () => {
  const skill = defaultSkills[0];
  for (const invalid of [
    [{ ...skill, icon: "<script>" }], [{ ...skill, id: "bad id" }],
    [skill, skill], [{ ...skill, title: "  " }], [{ ...skill, description: "a".repeat(241) }],
    Array.from({ length: maxSkills + 1 }, (_, i) => ({ ...skill, id: `skill-${i}` })),
  ]) assert.equal(skillsSchema.safeParse(invalid).success, false);
  assert.deepEqual(skillsSchema.parse([{ ...skill, title: "  Nhiếp ảnh  ", description: " Bố cục " }]), [{ ...skill, title: "Nhiếp ảnh", description: "Bố cục" }]);
});

test("reading old JSON skips malformed skills while keeping valid order", () => {
  const input = [null, {}, { ...defaultSkills[0], icon: "unknown" }, defaultSkills[2], defaultSkills[0], defaultSkills[2]];
  assert.deepEqual(normalizeSkills(input), [defaultSkills[2], defaultSkills[0]]);
  assert.deepEqual(normalizeSkills(null), []);
});

test("equipment and applications start empty and support tool icons without inventing tools", () => {
  assert.deepEqual(defaultSettings.equipment, []);
  assert.deepEqual(defaultSettings.applications, []);
  assert.deepEqual(normalizeSkills(undefined, []), []);
  const { equipment, applications, ...legacy } = defaultSettings;
  assert.deepEqual([equipment, applications], [[], []]);
  assert.equal(settingsSchema.parse(legacy).equipment, undefined);
  assert.equal(settingsSchema.parse(legacy).applications, undefined);
  const tool = { id: "tool-1", icon: "mic", title: "Micro QA", description: "" };
  assert.deepEqual(settingsSchema.parse({ ...legacy, equipment: [tool], applications: [] }).equipment, [tool]);
  assert.equal(settingsSchema.safeParse({ ...legacy, applications: [{ ...tool, icon: "invalid" }] }).success, false);
});
