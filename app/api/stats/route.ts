import { noStoreJson, errorResponse } from "../attempts/_shared";
import { getStudyStats } from "@/lib/db";
import { requireApiUser } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireApiUser();
    return noStoreJson({ stats: getStudyStats(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
