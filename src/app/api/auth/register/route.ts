import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { registerSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid registration details" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const [created] = await db
      .insert(users)
      .values({
        name: parsed.data.name.trim(),
        email,
        passwordHash,
      })
      .returning({ id: users.id, name: users.name, email: users.email });

    return NextResponse.json(
      { user: created, message: "Account created successfully." },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error &&
      (error.message.includes("ECONNREFUSED") || error.message.includes("connect"))
        ? "PostgreSQL database is unreachable. Start it with `docker compose up -d` and push schema with `npm run db:push`."
        : "Failed to create account.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
