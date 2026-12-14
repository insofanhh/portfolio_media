import { z } from "zod";

export const dateOfBirthSchema = z.union([z.iso.date(), z.literal("")]);

export function formatDateOfBirth(value: unknown): string {
  const parsed = dateOfBirthSchema.safeParse(value);
  if (!parsed.success || !parsed.data) return "";
  const [year, month, day] = parsed.data.split("-");
  return `${day}/${month}/${year}`;
}
