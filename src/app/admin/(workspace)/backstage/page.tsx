import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { backstageInclude } from "@/lib/backstage";
import { jsonSafe } from "@/lib/utils";
import { BackstageManager } from "@/components/admin/backstage-manager";

export default async function AdminBackstagePage() {
  await requireUser();
  const items = await db.backstageMedia.findMany({ include: backstageInclude, take: 40, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return <><div className="admin-page-heading"><div><p className="eyebrow">BEHIND THE SCENES</p><h1>Hậu trường</h1><p>Ảnh và video hậu trường độc lập, không cần tạo dự án.</p></div><Link href="/backstage" className="button button-light" target="_blank">Xem trang hậu trường <ArrowUpRight size={16} /></Link></div><BackstageManager initial={jsonSafe(items)} initialCursor={items.length === 40 ? items.at(-1)!.id : null} /></>;
}
