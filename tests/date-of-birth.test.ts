import test from "node:test";
import assert from "node:assert/strict";
import { dateOfBirthSchema, formatDateOfBirth } from "../src/lib/date-of-birth";
import { settingsSchema } from "../src/lib/validation";
import { defaultSettings } from "../src/lib/types";

test("birth dates require real calendar dates and display as day/month/year", () => {
  assert.equal(formatDateOfBirth("2000-02-29"), "29/02/2000");
  assert.equal(formatDateOfBirth("2002-01-09"), "09/01/2002");
  for (const date of ["2001-02-29", "2002-04-31", "2002-13-01", "09/01/2002", "2002-1-9"]) {
    assert.equal(dateOfBirthSchema.safeParse(date).success, false);
    assert.equal(formatDateOfBirth(date), "");
  }
});

test("legacy settings can omit birth date and an empty value explicitly clears it", () => {
  const { dateOfBirth, ...legacy } = defaultSettings;
  assert.equal(dateOfBirth, "");
  assert.equal(settingsSchema.parse(legacy).dateOfBirth, undefined);
  assert.equal(settingsSchema.parse({ ...legacy, dateOfBirth: "" }).dateOfBirth, "");
  assert.equal(settingsSchema.parse({ ...legacy, dateOfBirth: "2002-01-09" }).dateOfBirth, "2002-01-09");
  for (const value of ["", undefined, null]) assert.equal(formatDateOfBirth(value), "");
});
