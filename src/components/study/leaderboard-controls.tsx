"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setLeaderboardJoined } from "@/lib/actions/study";

export function LeaderboardJoinButton({ joined }: { joined: boolean }) {
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const res = await setLeaderboardJoined(!joined);
      if (!res.ok) toast.error(res.error);
      else toast.success(res.message ?? "Hotovo.");
    });
  return joined ? (
    <Button variant="ghost" size="sm" loading={pending} onClick={run}>
      Odejít ze žebříčku
    </Button>
  ) : (
    <Button size="sm" loading={pending} onClick={run}>
      {!pending && <Trophy aria-hidden />}
      Zapojit se
    </Button>
  );
}
