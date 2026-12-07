import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://localhost:4000";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const cookieToken =
      request.cookies.get("collabefy_admin_token")?.value ||
      request.cookies.get("collabefy_access")?.value;
    const token = authHeader || (cookieToken ? `Bearer ${cookieToken}` : undefined);

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Administrator authentication required to upload media." },
        { status: 401 }
      );
    }

    const formData = await request.formData();

    const backendRes = await fetch(`${BACKEND_URL}/api/v1/media/upload`, {
      method: "POST",
      headers: {
        Authorization: token,
      },
      body: formData,
    });

    const json = await backendRes.json().catch(() => ({}));

    if (!backendRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error: json?.error?.message || json?.error || "Image upload failed",
        },
        { status: backendRes.status || 400 }
      );
    }

    return NextResponse.json(json, { status: backendRes.status || 201 });
  } catch (err: any) {
    console.error("[UPLOAD_PROXY_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process image upload" },
      { status: 500 }
    );
  }
}
