import Link from "next/link";
import { CalendarDays, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";
import { TimetableGrid, TimetableLegend } from "@/components/timetable/timetable-grid";
import { GroupSwitch, WeekNav, groupQuery } from "@/components/timetable/week-nav";
import { GroupPicker } from "@/components/portal/group-picker";
import { isStaffRole, requireUser } from "@/lib/auth";
import { bakalariConfigured, ensureBakalariWeek, scheduleBakalariSync } from "@/lib/bakalari-sync";
import { getSettings } from "@/lib/data/portal";
import { bakalariRecentlySynced, getLessonNotes, getPermanentWeek, getTimetableMarks, getTimetableWeek } from "@/lib/data/timetable";
import { formatDate, schoolWeek, shiftDate, todayIso } from "@/lib/dates";
import { isSpan, isSplit, parseGroupView, type Cell, type GroupView } from "@/lib/timetable";
import { cn } from "@/lib/utils";

const isChange = (c: Cell) => c.status !== "default" && c.status !== "empty";
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export const metadata = { title: "Rozvrh" };

type Section = "tento" | "pristi" | "staly" | "kalendar";

/** Sekce jako v Bakalářích: tento týden, příští týden, stálý rozvrh, kalendář. */
function SectionTabs({ active, hrefs }: { active: Section; hrefs: Record<Section, string> }) {
  const items: { key: Section; label: string }[] = [
    { key: "tento", label: "Tento týden" },
    { key: "pristi", label: "Příští týden" },
    { key: "staly", label: "Stálý rozvrh" },
    { key: "kalendar", label: "Kalendář" },
  ];
  return (
    <nav aria-label="Zobrazení rozvrhu" className="mb-3">
      <ul className="grid grid-cols-2 gap-1 rounded-card border border-line bg-card p-1 shadow-card sm:grid-cols-4">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={hrefs[i.key]}
              scroll={false}
              aria-current={active === i.key ? "page" : undefined}
              className={cn(
                "flex h-10 items-center justify-center rounded-[14px] px-2 text-sm font-semibold whitespace-nowrap transition-colors duration-150",
                active === i.key ? "bg-primary text-on-primary shadow-sm" : "text-muted hover:bg-slate-soft hover:text-ink",
              )}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default async function TimetablePage({ searchParams }: PageProps<"/rozvrh">) {
  const [sp, user] = await Promise.all([searchParams, requireUser()]);
  // Rozvrh a úkoly z Bakalářů (po odeslání stránky, nejvýš jednou za 20 min)
  scheduleBakalariSync();
  const myGroup = user.profile.preferences?.studyGroup ?? null;
  // Výchozí zobrazení = vlastní skupina; bez ní rozvrh obou skupin
  const view: GroupView = parseGroupView(sp.skupina) ?? myGroup ?? "both";
  const g = `skupina=${groupQuery(view)}`;
  const today = todayIso();
  // O víkendu se jako „tento týden“ zobrazí následující
  const thisWeek = schoolWeek(today);
  const currentMonday = today > thisWeek[4] ? shiftDate(thisWeek[0], 7) : thisWeek[0];
  const nextMonday = shiftDate(currentMonday, 7);
  const picked = isoDate(sp.datum) ?? isoDate(sp.tyden);
  const monday = picked ? schoolWeek(picked)[0] : currentMonday;
  const permanentView = sp.pohled === "staly";
  const section: Section = permanentView
    ? "staly"
    : monday === currentMonday
      ? "tento"
      : monday === nextMonday
        ? "pristi"
        : "kalendar";
  const hrefs: Record<Section, string> = {
    tento: `/rozvrh?tyden=${currentMonday}&${g}`,
    pristi: `/rozvrh?tyden=${nextMonday}&${g}`,
    staly: `/rozvrh?pohled=staly&${g}`,
    kalendar: `/rozvrh?tyden=${section === "kalendar" ? monday : shiftDate(currentMonday, 14)}&${g}`,
  };
  const settings = await getSettings();
  const fromBakalari = bakalariConfigured() || (await bakalariRecentlySynced());
  const footer = (
    <div className="mt-5 space-y-3">
      <TimetableLegend />
      <p className="flex items-start gap-2 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {fromBakalari
          ? "Rozvrh se přebírá z Bakalářů (tento a další tři týdny se pravidelně aktualizují). Ruční úpravy ve WeilHubu mají přednost. Oficiální změny vždy ověř ve škole."
          : "Rozvrh spravují studenti ručně – nejde o živá data ze systému Bakaláři. Oficiální změny vždy ověř ve škole."}
      </p>
    </div>
  );

  /* ------------------------------------------------ stálý rozvrh */
  if (permanentView) {
    const cycleParam = typeof sp.cyklus === "string" ? sp.cyklus.toUpperCase() : null;
    const { week, cycle, letter, hasAnySlots } = await getPermanentWeek(cycleParam, view);
    return (
      <>
        <PageHeader
          title="Rozvrh hodin"
          description={settings ? `Třída ${settings.class_label} · stálý rozvrh, týdny se střídají ${cycle.join(" → ")}.` : undefined}
        />
        <SectionTabs active="staly" hrefs={hrefs} />
        <GroupSwitch view={view} myGroup={myGroup} hrefFor={(q) => `/rozvrh?pohled=staly&cyklus=${letter}&skupina=${q}`} />
        {cycle.length > 1 && (
          <nav aria-label="Týden cyklu" className="mb-4 flex flex-wrap justify-center gap-2">
            {cycle.map((c) => (
              <Link
                key={c}
                href={`/rozvrh?pohled=staly&cyklus=${c}&${g}`}
                scroll={false}
                aria-current={c === letter ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-bold transition-colors",
                  c === letter ? "bg-primary text-on-primary" : "bg-light-blue text-primary hover:bg-primary-soft-hover",
                )}
              >
                Týden {c}
              </Link>
            ))}
          </nav>
        )}
        {!myGroup && <GroupPicker className="mb-4" text="Rozvrh se ti pak otevře rovnou pro tvou skupinu. Ostatní skupinu i celý rozvrh uvidíš přepínačem výše." />}
        {hasAnySlots ? (
          <TimetableGrid week={week} undated />
        ) : (
          <p className="rounded-card border border-line bg-card px-6 py-12 text-center text-muted">Stálý rozvrh zatím není k dispozici.</p>
        )}
        {footer}
      </>
    );
  }

  /* ------------------------------------------------ týden */
  // Týden mimo automaticky načítané (kalendář) se načte z Bakalářů teď
  await ensureBakalariWeek(monday);
  const [{ week, hasAnySlots }, marks, notes] = await Promise.all([
    getTimetableWeek(monday, { group: view }),
    getTimetableMarks(monday),
    getLessonNotes(monday),
  ]);
  const changes = week.days.reduce(
    (n, d) => n + d.items.filter((i) => (isSpan(i) ? true : isSplit(i) ? isChange(i.s1) || isChange(i.s2) : isChange(i))).length,
    0,
  );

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

      <SectionTabs active={section} hrefs={hrefs} />
      <GroupSwitch view={view} myGroup={myGroup} hrefFor={(q) => `/rozvrh?tyden=${week.monday}&skupina=${q}`} />
      {section === "kalendar" && (
        <form action="/rozvrh" method="get" className="mb-3 flex flex-wrap items-center justify-center gap-2 rounded-card border border-line bg-card p-3 shadow-card">
          <label htmlFor="rozvrh-datum" className="text-sm font-medium text-slate-ink">
            Rozvrh na den:
          </label>
          <input
            id="rozvrh-datum"
            type="date"
            name="datum"
            defaultValue={monday}
            className="h-10 rounded-[12px] border border-line bg-bg px-3 text-sm text-ink"
          />
          <input type="hidden" name="skupina" value={groupQuery(view)} />
          <button type="submit" className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">
            Zobrazit
          </button>
        </form>
      )}
      <WeekNav
        basePath="/rozvrh"
        monday={week.monday}
        label={`${formatDate(week.monday, "d. M.")} – ${formatDate(week.days[4].date, "d. M. yyyy")}`}
        cycleWeek={week.cycleWeek}
        isCurrent={week.monday === currentMonday}
        extraQuery={`&${g}`}
      />
      {!myGroup && <GroupPicker className="mb-4" text="Rozvrh se ti pak otevře rovnou pro tvou skupinu. Ostatní skupinu i celý rozvrh uvidíš přepínačem výše." />}

      {hasAnySlots ? (
        <TimetableGrid week={week} marks={marks} notes={notes} canAdd={isStaffRole(user.profile.role)} />
      ) : (
        <p className="rounded-card border border-line bg-card px-6 py-12 text-center text-muted">
          Rozvrh zatím nebyl vyplněn. Správce ho může nastavit v administraci.
        </p>
      )}
      {footer}
    </>
  );
}
