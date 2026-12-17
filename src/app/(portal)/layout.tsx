import { headers } from "next/headers";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { SetupRequired } from "@/components/layout/setup-required";
import { requireUser } from "@/lib/auth";
import { getUnreadCount } from "@/lib/data/portal";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { shareActive } from "@/lib/share";
import { formatDateTime } from "@/lib/dates";
import { BETA_HOP_HEADER } from "@/lib/beta-route";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  // Vždy vykreslovat až při požadavku – konfigurace i relace se čtou za běhu
  await connection();
  if (!isSupabaseConfigured()) return <SetupRequired />;
  const user = await requireUser();
  const unread = await getUnreadCount(user.id);
  const share = await shareActive();
  // Otevřeno přes weilhub.cz jako tester – jde přepnout na starý vzhled
  const viaMain = (await headers()).has(BETA_HOP_HEADER);

  return (
    <AppShell
      user={{
        name: user.profile.display_name,
        avatarPath: user.profile.avatar_path,
        supporter: !!user.profile.supporter_since,
        role: user.profile.role,
        newsSeen: user.profile.preferences?.newsSeen,
        canSwitchLook: viaMain,
        betaWelcomeSeen: user.profile.preferences?.betaWelcomeSeen === true,
      }}
      unread={unread}
    >
      {share && (
        <p className="mb-5 rounded-card border border-line bg-accent/20 px-4 py-2.5 text-center text-sm text-ink">
          Ukázka jen pro čtení · platí do {formatDateTime(new Date(share.until).toISOString())}
        </p>
      )}
      {children}
    </AppShell>
  );
}
