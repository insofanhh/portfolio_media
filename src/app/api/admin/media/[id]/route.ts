import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { HttpError, routeError } from "@/lib/http";
import { jsonSafe } from "@/lib/utils";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!await currentUser()) throw new HttpError(401, "Vui lòng đăng nhập.");
    const media = await db.media.findUnique({ where: { id: (await params).id }, include: { variants: true, projects: { include: { project: { select: { id: true, title: true } } } }, _count: { select: { publicReferences: true } } } });
    if (!media) throw new HttpError(404, "Không tìm thấy media.");
    return NextResponse.json(jsonSafe(media), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return routeError(error); }
}
