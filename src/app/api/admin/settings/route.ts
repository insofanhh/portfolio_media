import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { adminMutation, HttpError, routeError } from "@/lib/http";
import { settingsSchema } from "@/lib/validation";
import { publicCopy } from "@/lib/storage";
import { concurrentMap } from "@/lib/concurrent-map";
import type { PublicMedia } from "@/lib/types";
import { isR2 } from "@/lib/env";
import type { Prisma } from "@prisma/client";
import { currentProfileMediaId } from "@/lib/profile-media";
import { normalizeSkills } from "@/lib/skills";
import { normalizeCv } from "@/lib/cv";
export async function PUT(request: Request) {
  try {
    const user = await adminMutation(request);
    const data = settingsSchema.parse(await request.json());
    if (data.heroProjectId && !await db.project.count({ where: { id: data.heroProjectId, status: "PUBLISHED" } })) throw new HttpError(400, "Chọn dự án đã xuất bản cho banner.");
    const saved = await db.$transaction(async tx => {
      await currentProfileMediaId(tx);
      let profileImage: PublicMedia | null = null;
      if (data.profileMediaId) {
        const locked = await tx.media.updateMany({ where: { id: data.profileMediaId, status: "READY", mime: { startsWith: "image/" } }, data: { status: "READY" } });
        if (!locked.count) throw new HttpError(400, "Chọn ảnh profile đã xử lý xong trước khi lưu.");
        const media = await tx.media.findUniqueOrThrow({ where: { id: data.profileMediaId }, include: { variants: true } });
        const images = media.variants.filter(variant => ["IMAGE", "THUMBNAIL"].includes(variant.kind) && variant.width);
        if (!images.length) throw new HttpError(400, "Ảnh profile chưa có phiên bản tối ưu. Hãy chọn ảnh khác hoặc thử xử lý lại.");
        const variants = await concurrentMap(images, 3, async variant => {
          const url = isR2() ? variant.publicKey || await publicCopy(variant.storageKey, `published/${media.id}/v${media.version}/${variant.name}`, variant.mime) : `/api/media/${media.id}/${variant.name}?v=${media.version}`;
          if (isR2() && !variant.publicKey) await tx.mediaVariant.update({ where: { id: variant.id }, data: { publicKey: url } });
          return { id: variant.id, name: variant.name, kind: variant.kind, mime: variant.mime, width: variant.width, height: variant.height, bytes: Number(variant.bytes), url };
        });
        profileImage = { id: media.id, kind: "image", name: media.originalName, alt: data.profileImageAlt || `Chân dung ${data.name}`, caption: "", width: media.width || 1080, height: media.height || 1350, duration: null, focalX: .5, focalY: .5, variants };
      }
      // Older admin tabs may omit newer fields. Preserve them instead of clearing them.
      const current = [data.skills, data.equipment, data.applications, data.dateOfBirth, data.cv].some(value => value === undefined)
        ? await tx.siteSettings.findUnique({ where: { id: "site" }, select: { data: true } }) : null;
      const stored = current?.data as { skills?: unknown; equipment?: unknown; applications?: unknown; dateOfBirth?: string; cv?: unknown } | undefined;
      const skills = data.skills ?? normalizeSkills(stored?.skills);
      const equipment = data.equipment ?? normalizeSkills(stored?.equipment, []);
      const applications = data.applications ?? normalizeSkills(stored?.applications, []);
      const dateOfBirth = data.dateOfBirth ?? stored?.dateOfBirth ?? "";
      const cv = data.cv ?? normalizeCv(stored?.cv);
      const snapshot = { ...data, skills, equipment, applications, dateOfBirth, cv, profileImage } as unknown as Prisma.InputJsonObject;
      await tx.siteSettings.upsert({ where: { id: "site" }, create: { id: "site", data: snapshot }, update: { data: snapshot } });
      await tx.auditLog.create({ data: { userId: user.id, action: "SETTINGS_UPDATE", targetId: "site" } });
      return profileImage;
    }, { timeout: 20_000 });
    revalidateTag("site-settings", { expire: 0 });
    return NextResponse.json({ ok: true, profileImage: saved });
  } catch (error) { return routeError(error); }
}
