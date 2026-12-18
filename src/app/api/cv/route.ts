import { NextResponse } from "next/server";
import { publishedProjects, siteSettings } from "@/lib/projects";
import { buildCvDocument } from "@/lib/cv";
import { appUrl } from "@/lib/env";
import { routeError } from "@/lib/http";

export async function GET() {
  try {
    const [settings, projects] = await Promise.all([siteSettings(), publishedProjects()]);
    return NextResponse.json(buildCvDocument(settings, projects, appUrl()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return routeError(error); }
}
