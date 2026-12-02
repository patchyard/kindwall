import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { Button, Notice } from "../../design";
import { errorMessage } from "../../lib/api";
import { useAccount } from "../../lib/queries";
import { BrandGlyph } from "./Brand";

/** Renders its children only for a signed-in person; everyone else goes to sign in. */
export function RequireAccount({ children }: { children: ReactNode }) {
  const account = useAccount();
  const location = useLocation();

  if (account.isPending) {
    return (
      <div className="splash" aria-busy="true">
        <BrandGlyph size={40} />
        <span className="k-sr">Loading</span>
      </div>
    );
  }
  if (account.isError) {
    return (
      <div className="splash">
        <div className="splash__error">
          <Notice tone="error">{errorMessage(account.error)}</Notice>
          <Button onClick={() => void account.refetch()}>Try again</Button>
        </div>
      </div>
    );
  }
  if (!account.data) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}
