import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfigurado } from "@/lib/config";
import { supabaseDaSessao } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (supabaseConfigurado) await (await supabaseDaSessao()).auth.signOut();
  return NextResponse.redirect(new URL("/login", request.nextUrl.origin), { status: 303 });
}
