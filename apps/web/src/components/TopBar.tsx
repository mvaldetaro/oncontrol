import type { User } from "../services/api";

import { Button, Logo } from "./ui";

export function TopBar({
  user,
  loggingOut,
  onLogout,
}: {
  user: User;
  loggingOut: boolean;
  onLogout: () => void;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="font-display text-lg font-semibold text-ink">OnControl</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-tight text-ink">{user.name}</p>
            <p className="text-xs leading-tight text-muted">{user.email}</p>
          </div>
          <Button variant="secondary" onClick={onLogout} loading={loggingOut} disabled={loggingOut}>
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}
