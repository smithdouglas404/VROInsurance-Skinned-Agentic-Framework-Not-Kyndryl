import type { ReactNode } from "react";

// Demo access is intentionally public; keep legacy callers transparent.
export function AuthAccessNotice() {
  return null;
}

export function EditAccessGate({
  children,
}: {
  children: ReactNode;
  admin?: boolean;
  platform?: boolean;
  title?: string;
}) {
  return <>{children}</>;
}