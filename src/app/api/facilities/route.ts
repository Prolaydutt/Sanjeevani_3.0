import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { nearbyFacilitiesSchema } from "@/lib/validation/schemas";
import { findNearbyMedicalFacilities } from "@/lib/services/location-services";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = nearbyFacilitiesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid coordinates or filter" },
        { status: 400 }
      );
    }

    const result = await findNearbyMedicalFacilities(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to query nearby facilities.",
      },
      { status: 500 }
    );
  }
}
