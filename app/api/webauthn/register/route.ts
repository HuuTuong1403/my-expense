import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { getRegistrationOptions, verifyRegistration } from "@/lib/webauthn";
import { relyingPartyFrom } from "@/lib/webauthn-rp";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await connectDB();
  try {
    const options = await getRegistrationOptions(session.user.id, relyingPartyFrom(request.headers));
    return NextResponse.json(options);
  } catch (error) {
    console.error("[webauthn] registration options", error);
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
    await verifyRegistration(session.user.id, body, relyingPartyFrom(request.headers));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[webauthn] verify registration", error);
    return NextResponse.json({ error: "Xác thực đăng ký thất bại" }, { status: 400 });
  }
}
