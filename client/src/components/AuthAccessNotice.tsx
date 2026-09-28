import { useRef, type ReactNode } from "react";
import { LockKeyhole, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCapabilities } from "@/hooks/use-capabilities";
import { useLocation } from "wouter";

export function AuthAccessNotice() {
  const capabilities = useCapabilities();
  const [location] = useLocation();
  // These routes have their own platform-access gate. Tenant-edit status is
  // unrelated and must not contradict an authorized administrator's access.
  const platformPage = ["/white-label", "/white-label/new", "/select", "/mcp-config", "/admin/ai-cost-settings"]
    .includes(location.split("?")[0].replace(/\/+$/, ""));
  if (platformPage) return null;
  if (!capabilities.isLoading && capabilities.canEdit) return null;

  const message = capabilities.isLoading
    ? "Checking edit access… Persistent changes are unavailable until access is confirmed."
    : capabilities.isAuthenticated
      ? "You have view-only access to this tenant. Ask a tenant administrator for editor access."
      : "You are browsing in read-only mode. Sign in with tenant access to make persistent changes.";

  return (
    <div
      className="flex min-h-10 items-center justify-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950"
      data-testid="auth-access-notice"
      role="status"
    >
      <LockKeyhole className="h-4 w-4 shrink-0" />
      <span>{message}</span>
      {!capabilities.isLoading && !capabilities.isAuthenticated && (
        <Button asChild size="sm" variant="outline" className="h-7 border-amber-300 bg-white">
          <a href="/api/login" data-testid="link-sign-in"><LogIn className="mr-1.5 h-3.5 w-3.5" />Sign in</a>
        </Button>
      )}
    </div>
  );
}

export function EditAccessGate({
  children,
  admin = false,
  platform = false,
  title = "Read-only access",
}: {
  children: ReactNode;
  admin?: boolean;
  platform?: boolean;
  title?: string;
}) {
  const capabilities = useCapabilities();
  const allowed = platform ? capabilities.canManagePlatform : admin ? capabilities.canAdmin : capabilities.canEdit;
  const [location] = useLocation();
  const preserveWizard = platform && ["/white-label", "/white-label/new", "/select"].includes(location.split("?")[0].replace(/\/+$/, ""));
  const admitted = useRef(false);
  if (allowed) admitted.current = true;
  if (allowed && !preserveWizard) return <>{children}</>;

  return (
    <>
    {preserveWizard && admitted.current && <div hidden={!allowed}>{children}</div>}
    {!allowed && (
    <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-6 py-16" data-testid="edit-access-gate">
      <div className="w-full rounded-xl border bg-white p-8 text-center shadow-sm">
        <LockKeyhole className="mx-auto mb-4 h-10 w-10 text-amber-600" />
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {capabilities.isLoading
            ? "Checking your tenant permissions. Editing remains unavailable until access is confirmed."
            : capabilities.isAuthenticated
              ? platform
                ? "This area requires separate platform administrator access. Tenant roles do not grant platform management."
                : `Your ${capabilities.role ?? "current"} role cannot manage this tenant. You can continue browsing dashboards and reports.`
              : "This management area requires a signed-in tenant editor or administrator. Public dashboards remain available in read-only mode."}
        </p>
        {!capabilities.isLoading && !capabilities.isAuthenticated && (
          <Button asChild className="mt-5"><a href="/api/login" target={preserveWizard ? "_blank" : undefined} rel="noopener noreferrer">Sign in{preserveWizard ? " in another tab" : ""}</a></Button>
        )}
        {preserveWizard && (
          <div className="mt-4 text-sm">
            <p>Your open wizard is preserved, including selected files and pending work. Reconnect only checks access; it does not create a draft, upload, or restart analysis.</p>
            <Button className="mt-3" variant="outline" onClick={() => { void capabilities.refetch(); }}>Reconnect access</Button>
          </div>
        )}
      </div>
    </main>
    )}
    </>
  );
}
