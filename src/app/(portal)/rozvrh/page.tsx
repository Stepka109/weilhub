import { CalendarDays, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";
import { TimetableGrid, TimetableLegend } from "@/components/timetable/timetable-grid";
import { GroupSwitch, WeekNav, groupQuery } from "@/components/timetable/week-nav";
import { GroupPicker } from "@/components/portal/group-picker";
import { requireUser } from "@/lib/auth";
import { bakalariConfigured, scheduleBakalariSync } from "@/lib/bakalari-sync";
import { getSettings } from "@/lib/data/portal";
import { getLessonNotes, getTimetableMarks, getTimetableWeek } from "@/lib/data/timetable";
import { formatDate, schoolWeek, shiftDate, todayIso } from "@/lib/dates";
import { isSpan, isSplit, parseGroupView, type Cell } from "@/lib/timetable";

const isChange = (c: Cell) => c.status !== "default" && c.status !== "empty";

export const metadata = { title: "Rozvrh" };

export default async function TimetablePage({ searchParams }: PageProps<"/rozvrh">) {
  const [sp, user] = await Promise.all([searchParams, requireUser()]);
  // Změny rozvrhu a úkoly z Bakalářů (po odeslání stránky, nejvýš jednou za 20 min)
  scheduleBakalariSync();
  const myGroup = user.profile.preferences?.studyGroup ?? null;
  // Výchozí zobrazení = vlastní skupina; bez ní rozvrh obou skupin
  const view = parseGroupView(sp.skupina) ?? myGroup ?? "both";
  const today = todayIso();
  // O víkendu se automaticky zobrazí následující týden
  const thisWeek = schoolWeek(today);
  const defaultMonday = today > thisWeek[4] ? shiftDate(thisWeek[0], 7) : thisWeek[0];
  const monday = typeof sp.tyden === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.tyden) ? schoolWeek(sp.tyden)[0] : defaultMonday;
  const [{ week, hasAnySlots }, settings, marks, notes] = await Promise.all([
    getTimetableWeek(monday, { group: view }),
    getSettings(),
    getTimetableMarks(monday),
    getLessonNotes(monday),
  ]);
  const changes = week.days.reduce(
    (n, d) => n + d.items.filter((i) => (isSpan(i) ? true : isSplit(i) ? isChange(i.s1) || isChange(i.s2) : isChange(i))).length,
    0,
  );
  const groupParam = `&skupina=${groupQuery(view)}`;

  return (
    <>
      <PageHeader
        title="Rozvrh hodin"
        description={settings ? `Třída ${settings.class_label} · týdny se střídají ${settings.timetable_cycle.join(" → ")}.` : undefined}
        eyebrow={
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">
              <CalendarDays aria-hidden /> Týden {week.cycleWeek}
            </Badge>
            {changes > 0 && <Badge tone="red">Změny v tomto týdnu: {changes}</Badge>}
          </div>
        }
      />

      <GroupSwitch view={view} myGroup={myGroup} hrefFor={(q) => `/rozvrh?tyden=${week.monday}&skupina=${q}`} />
      <WeekNav
        basePath="/rozvrh"
        monday={week.monday}
        label={`${formatDate(week.monday, "d. M.")} – ${formatDate(week.days[4].date, "d. M. yyyy")}`}
        cycleWeek={week.cycleWeek}
        isCurrent={week.monday === defaultMonday}
        extraQuery={groupParam}
      />
      {!myGroup && <GroupPicker className="mb-4" text="Rozvrh se ti pak otevře rovnou pro tvou skupinu. Ostatní skupinu i celý rozvrh uvidíš přepínačem výše." />}

      {hasAnySlots ? (
        <TimetableGrid week={week} marks={marks} notes={notes} />
      ) : (
        <p className="rounded-card border border-line bg-card px-6 py-12 text-center text-muted">
          Rozvrh zatím nebyl vyplněn. Správce ho může nastavit v administraci.
        </p>
      )}

      <div className="mt-5 space-y-3">
        <TimetableLegend />
        <p className="flex items-start gap-2 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {bakalariConfigured()
            ? "Změny (odpadlé hodiny, suplování, akce) se načítají z Bakalářů zhruba každých 20 minut a doplňují ručně. Oficiální změny vždy ověř ve škole."
            : "Rozvrh spravují studenti ručně – nejde o živá data ze systému Bakaláři. Oficiální změny vždy ověř ve škole."}
        </p>
      </div>
    </>
  );
}
