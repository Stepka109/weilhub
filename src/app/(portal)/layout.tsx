import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { SetupRequired } from "@/components/layout/setup-required";
import { requireUser } from "@/lib/auth";
import { getUnreadCount } from "@/lib/data/portal";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { betaTarget } from "@/lib/beta-route";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  // Vždy vykreslovat až při požadavku – konfigurace i relace se čtou za běhu
  await connection();
  if (!isSupabaseConfigured()) return <SetupRequired />;
  const user = await requireUser();
  const unread = await getUnreadCount(user.id);

  return (
    <AppShell
      user={{
        name: user.profile.display_name,
        avatarPath: user.profile.avatar_path,
        supporter: !!user.profile.supporter_since,
        role: user.profile.role,
        newsSeen: user.profile.preferences?.newsSeen,
        // Tester, který si zvolil starý vzhled – může se vrátit k novému
        canSwitchLook: user.profile.beta_tester === true && betaTarget() !== null,
      }}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
