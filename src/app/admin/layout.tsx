import { localMode } from "@/lib/local-admin";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell local={localMode()}>{children}</AdminShell>;
}
