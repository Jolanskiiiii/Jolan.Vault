"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie } from "@/lib/auth/session";

export async function signOutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/");
}
