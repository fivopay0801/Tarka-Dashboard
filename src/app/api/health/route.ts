import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "tarka-urban-coop-society-fe",
    timestamp: new Date().toISOString(),
  });
}
