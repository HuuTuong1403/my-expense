import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getAuthenticationOptions, verifyAuthentication } from "@/lib/webauthn";

export async function POST(request: NextRequest) {
  await connectDB();
  const body = await request.json();
  const email = String(body.email ?? "").toLowerCase().trim();
  if (!email) {
    return NextResponse.json({ error: "Email bắt buộc" }, { status: 400 });
  }

  if (body.response) {
    try {
      const result = await verifyAuthentication(email, body.response);
      return NextResponse.json(result);
    } catch {
      return NextResponse.json({ error: "Xác thực vân tay thất bại" }, { status: 400 });
    }
  }

  try {
    const options = await getAuthenticationOptions(email);
    return NextResponse.json(options);
  } catch {
    return NextResponse.json(
      { error: "Tài khoản chưa bật đăng nhập vân tay" },
      { status: 400 }
    );
  }
}
