import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildTemplateBuffer } from "@/lib/excel";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const buffer = await buildTemplateBuffer();
  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=mau-nhap-giao-dich.xlsx",
    },
  });
}
