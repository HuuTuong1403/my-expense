import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { getRegistrationOptions, verifyRegistration } from "@/lib/webauthn";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  try {
    const options = await getRegistrationOptions(session.user.id);
    return NextResponse.json(options);
  } catch {
    return NextResponse.json({ error: "Không tạo được yêu cầu đăng ký vân tay" }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  const body = await request.json();
  try {
    await verifyRegistration(session.user.id, body);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Xác thực đăng ký thất bại" }, { status: 400 });
  }
}
