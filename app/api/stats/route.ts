import { noStoreJson, errorResponse } from "../attempts/_shared";
import { getStudyStats } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    return noStoreJson({ stats: getStudyStats() });
  } catch (error) {
    return errorResponse(error);
  }
}
