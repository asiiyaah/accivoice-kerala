"use client";

import { type Role } from "@/lib/auth";
import { setActiveRole } from "@/lib/session";

/** Marks which role's session API calls in this part of the app should use. */
export default function ActiveRole({ role }: { role: Role }) {
  setActiveRole(role);
  return null;
}
