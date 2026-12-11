import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { HttpError, routeError } from "@/lib/http";
import { backstageInclude } from "@/lib/backstage";
import { jsonSafe } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    if (!await currentUser()) throw new HttpError(401, "Vui lòng đăng nhập.");
    const query = new URL(request.url).searchParams;
    const cursor = query.get("cursor");
    const q = (query.get("q") || "").trim().slice(0, 150);
    const items = await db.backstageMedia.findMany({
      where: q ? { OR: [{ title: { contains: q } }, { media: { originalName: { contains: q } } }] } : {},
      include: backstageInclude, take: 40, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return NextResponse.json({ items: jsonSafe(items), nextCursor: items.length === 40 ? items.at(-1)!.id : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return routeError(error); }
}
