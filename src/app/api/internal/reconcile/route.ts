import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { internalRequest, routeError } from "@/lib/http";
import { dispatchWorker } from "@/lib/worker-dispatch";
import { reconcileJobs } from "@/lib/reconcile";
export async function POST(request: Request) {
  try {
    internalRequest(request);
    const now = new Date();
    await reconcileJobs();
    if (await db.processingJob.count({ where: { status: "PENDING", runAt: { lte: now } } })) await dispatchWorker();
    return NextResponse.json({ ok: true });
  } catch (error) { return routeError(error); }
}
