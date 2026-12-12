import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "portfolio-v2-frontend",
    },
    { status: 200 }
  );
}

