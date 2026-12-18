import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileCheck,
  FolderOpen,
  GraduationCap,
  LayoutGrid,
  Megaphone,
  Pin,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DueBadge, MaterialRow } from "@/components/portal/shared";
import { CompletionToggle } from "@/components/portal/toggles";
import { requireUser } from "@/lib/auth";
import { scheduleBakalariSync } from "@/lib/bakalari-sync";
import { GroupBadge } from "@/components/portal/group-badge";
import {
  getAnnouncements,
  getPolls,
  getUpcomingEvents,
  getAssignments,
  getExams,
  getMaterials,
} from "@/lib/data/portal";
import {
  dueInfo,
  WEEKDAYS,
  formatDate,
  formatDue,
  formatTime,
  greetingDate,
  hasPassed,
  nowMinutes,
  schoolWeek,
  shiftDate,
  todayIso,
} from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  NoticeDateTile,
  noticeRelative,
  noticeWhen,
} from "@/components/portal/notice-meta";
import { AssignmentDialog } from "@/components/portal/assignment-dialog";
import { NextExamCard, NextTaskCard } from "@/components/portal/next-up";
import { LessonCountdown } from "@/components/portal/lesson-countdown";
import { getUpcomingSchoolDay } from "@/lib/data/timetable";
import type { WidgetLesson } from "@/lib/widget";
import { STATUS_LABEL, minutes, type DayRow } from "@/lib/timetable";
import { PollCard } from "@/components/portal/poll-card";
import { CanteenCard } from "@/components/portal/canteen-menu";
import { canteenDayFor, getCanteenMenu } from "@/lib/canteen";
import { PORTAL_NAV } from "@/components/layout/nav-items";
import {
  DASHBOARD_TILES,
  dashboardLayout,
  type CardKey,
  type TileKey,
} from "@/lib/dashboard";
import { vocative } from "@/lib/vocative";
import { GradeChip } from "@/components/grades/grade-chip";
import { getGradesLink, getMyGrades } from "@/lib/data/grades";
import { getMyStudySessions } from "@/lib/data/study";
import { getMyMakeups } from "@/lib/data/makeup";
import { MakeupNotice } from "@/components/portal/makeup-notice";
import { DayHighlights } from "@/components/portal/day-highlights";
import { dayHighlights } from "@/lib/day-highlights";
import { formatStudy, summarizeStudy } from "@/lib/study";
import { gradesConfigured, scheduleGradesSync } from "@/lib/grades-sync";
import { DashboardEditor } from "@/components/dashboard/dashboard-editor";

export const metadata = { title: "Domů" };

export default async function DashboardPage() {
  const user = await requireUser();
  // Změny rozvrhu a úkoly z Bakalářů (po odeslání stránky, nejvýš jednou za 20 min)
  scheduleBakalariSync();
  const gradesOn = gradesConfigured();
  const today = todayIso();
  const group = user.profile.preferences?.studyGroup ?? null;
  const [
    assignments,
    exams,
    materials,
    announcements,
    upcoming,
    schoolDay,
    polls,
    canteen,
    gradesLink,
    studySessions,
    makeups,
    openAssignments,
  ] = await Promise.all([
    // Nesplněné úkoly včetně těch po termínu (za poslední 2 týdny)
    getAssignments(user.id, {
      from: shiftDate(today, -14),
      onlyOpen: true,
      limit: 4,
      group,
    }),
    getExams({ upcoming: true, limit: 4, group }),
    getMaterials({ limit: 3, group }),
    getAnnouncements({ limit: 5 }),
    // Události a termíny z oznámení na nejbližší dva týdny
    getUpcomingEvents({ days: 14, limit: 3 }),
    // Dnešní hodiny pro odpočet
    getUpcomingSchoolDay(today, nowMinutes(), group ?? "both").catch(
      () => null,
    ),
    // Otevřená hlasování, ve kterých student ještě nehlasoval – na nástěnce jako důležité
    getPolls(user.id, { onlyOpen: true }).catch(() => []),
    // Jídelníček ze Strava.cz (při výpadku se karta nezobrazí)
    getCanteenMenu(),
    gradesOn ? getGradesLink(user.id) : Promise.resolve(null),
    getMyStudySessions().catch(() => []),
    // Testy k dopsání po absenci (jen s propojenými Bakaláři)
    gradesOn ? getMyMakeups().catch(() => []) : Promise.resolve([]),
    // Nesplněné úkoly od dneška (pro pruh „co se dnes děje“)
    getAssignments(user.id, { from: today, onlyOpen: true, group }),
  ]);
  const study = summarizeStudy(studySessions);
  // Nejbližší test (bez těch, které už dnes proběhly) a nejbližší nesplněný úkol
  const nowMin = nowMinutes();
  const upcomingExams = exams.filter((e) => !hasPassed(e.exam_date, e.exam_time, today, nowMin));
  const nextExam = upcomingExams[0] ?? null;
  const nextTask = openAssignments[0] ?? null;
  // Známky: obnoví se po odeslání stránky (vlastní + pár dalších kvůli upozorněním)
  if (gradesOn) scheduleGradesSync(gradesLink?.active ? user.id : null);
  const myGrades = gradesLink?.active ? await getMyGrades(5) : null;
  const canteenDay = canteen
    ? canteenDayFor(canteen, today, nowMinutes())
    : null;
  const pendingPolls = polls.filter((p) => !p.myVote);
  // Karta rozvrhu: dnes, po skončení výuky už další školní den
  const shownDay = schoolDay?.date ?? today;
  const isToday = !schoolDay || schoolDay.offset === 0;
  const dayTitle = isToday
    ? "Dnes"
    : schoolDay.offset === 1
      ? "Zítra"
      : `${WEEKDAYS[schoolDay.row.day - 1]} ${formatDate(shownDay, "d. M.")}`;
  const dayLessonsShown = schoolDay?.lessons ?? [];
  const todayLessons = isToday ? dayLessonsShown : [];
  const makeupLessons = new Set(
    makeups.flatMap((m) =>
      m.kind === "makeup" && m.lesson?.date === shownDay ? [m.lesson.lesson] : [],
    ),
  );
  // Co se ten den děje: testy, úkoly, odpadlé hodiny, suplování, akce
  const highlights = dayHighlights({
    date: shownDay,
    nowMin: isToday ? nowMinutes() : -1,
    lessons: dayLessonsShown,
    dayOverride: schoolDay?.row.dayOverride ?? null,
    exams,
    assignments: openAssignments,
    events: upcoming,
    makeupLessons,
  });
  const upcomingIds = new Set(upcoming.map((a) => a.id));
  const pinned = announcements.filter((a) => a.pinned);
  const firstName = vocative(user.profile.display_name.split(" ")[0]);

  const layout = dashboardLayout(user.profile.preferences?.dashboard);
  const counts: Partial<Record<TileKey, number>> = {
    ukoly: assignments.length,
    testy: exams.length,
  };
  const news = announcements.filter((a) => !a.pinned && !upcomingIds.has(a.id));

  const cards: Record<CardKey, React.ReactNode> = {
    today: (
      <DashCard
        title={dayTitle}
        href={isToday ? "/rozvrh" : `/rozvrh?tyden=${schoolWeek(shownDay)[0]}`}
        icon={CalendarDays}
      >
        <TodayTimetable
          makeupLessons={makeupLessons}
          lessons={dayLessonsShown}
          dayOverride={schoolDay?.row.dayOverride ?? null}
          nowMin={isToday ? nowMinutes() : -1}
        />
      </DashCard>
    ),
    tests: (
      <DashCard title="Testy" href="/testy" icon={FileCheck}>
        {exams.length === 0 ? (
          <Empty>Žádný test v plánu</Empty>
        ) : (
          <ul className="space-y-2">
            {exams.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/testy#test-${e.id}`}
                  className="group flex items-center gap-3 rounded-2xl border border-line bg-bg/60 p-2 transition-colors hover:border-line-strong hover:bg-bg"
                >
                  <ExamCountdown date={e.exam_date} today={today} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">
                      {e.title}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {e.subject.name} ·{" "}
                      {formatDate(e.exam_date, "EEEEEE d. M.")}
                      {e.exam_time ? ` · ${formatTime(e.exam_time)}` : ""}
                    </span>
                  </span>
                  {e.study_group && <GroupBadge group={e.study_group} />}
                  <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-ink px-3 text-sm font-semibold text-card transition-colors group-hover:bg-ink/85">
                    Otevřít
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DashCard>
    ),
    tasks: (
      <DashCard title="Úkoly" href="/ukoly" icon={ClipboardCheck}>
        {assignments.length === 0 ? (
          <Empty>Všechno hotovo</Empty>
        ) : (
          <ul className="-mx-1.5">
            {assignments.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 hover:bg-bg"
              >
                <CompletionToggle
                  assignmentId={a.id}
                  completed={a.completed}
                  title={a.title}
                />
                <AssignmentDialog
                  assignment={a}
                  className="group min-w-0 flex-1"
                >
                  <span className="block truncate font-semibold text-ink">
                    {a.title}
                  </span>
                  <span className="block truncate text-sm text-muted">
                    {a.subject.name}
                    {a.study_group ? ` (${a.study_group})` : ""} ·{" "}
                    {formatDue(a.due_date, a.due_time)}
                  </span>
                </AssignmentDialog>
                <DueBadge date={a.due_date} />
              </li>
            ))}
          </ul>
        )}
      </DashCard>
    ),
    study: (
      <DashCard title="Čas učení" href="/uceni" icon={Timer}>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-bg/70 px-3 py-2.5">
            <p className="text-xs text-muted">Dnes</p>
            <p className="font-display text-xl font-bold text-ink tabular-nums">
              {formatStudy(study.todayMs)}
            </p>
          </div>
          <div className="rounded-xl bg-bg/70 px-3 py-2.5">
            <p className="text-xs text-muted">Tento týden</p>
            <p className="font-display text-xl font-bold text-ink tabular-nums">
              {formatStudy(study.weekMs)}
            </p>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">Měří se samo v Materiálech.</p>
      </DashCard>
    ),
    grades: !gradesOn ? null : (
      <DashCard title="Známky" href="/znamky" icon={GraduationCap}>
        {!myGrades ? (
          <Link
            href="/znamky"
            className="flex items-center gap-3 rounded-xl bg-bg/70 px-3 py-3 text-sm font-medium text-ink hover:bg-bg"
          >
            <GraduationCap className="size-5 text-muted" aria-hidden />
            <span className="flex-1">
              {gradesLink
                ? "Propoj Bakaláře znovu"
                : "Propoj Bakaláře a uvidíš tu své známky"}
            </span>
            <ArrowRight className="size-4 text-muted" aria-hidden />
          </Link>
        ) : myGrades.grades.length === 0 ? (
          <Empty>Zatím žádné známky</Empty>
        ) : (
          <ul className="-mx-1.5">
            {myGrades.grades.map((g) => {
              const subject = myGrades.subjects.find(
                (s) => s.subject_id === g.subject_id,
              );
              return (
                <li key={g.id}>
                  <Link
                    href="/znamky"
                    className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 hover:bg-bg"
                  >
                    <GradeChip
                      mark={g.mark_text}
                      weight={g.weight}
                      isNew={!g.seen}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">
                        {subject?.name || subject?.abbr}
                      </span>
                      <span className="block truncate text-sm text-muted">
                        {g.caption || g.theme || "—"}
                      </span>
                    </span>
                    {g.mark_date && (
                      <span className="text-sm text-muted">
                        {formatDate(g.mark_date, "d. M.")}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </DashCard>
    ),
    canteen: canteenDay ? <CanteenCard day={canteenDay} today={today} /> : null,
    events: upcoming.length ? (
      <DashCard title="Akce a termíny" href="/kalendar" icon={CalendarRange}>
        <ul className="-mx-1.5">
          {upcoming.map((a) => {
            const rel = noticeRelative(a);
            return (
              <li key={a.id}>
                <Link
                  href="/oznameni"
                  className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 hover:bg-bg"
                >
                  <NoticeDateTile
                    notice={a}
                    className="w-12 rounded-xl py-1.5 [&>span:nth-child(2)]:text-xl"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">
                      {a.title}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {noticeWhen(a)}
                    </span>
                  </span>
                  {rel.soon && <Badge tone="orange">{rel.label}</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      </DashCard>
    ) : null,
    news: news.length ? (
      <DashCard title="Oznámení" href="/oznameni" icon={Megaphone}>
        <ul className="-mx-1.5">
          {news.map((a) => (
            <li key={a.id}>
              <Link
                href="/oznameni"
                className="block rounded-xl px-1.5 py-2 hover:bg-bg"
              >
                <span className="block truncate font-semibold text-ink">
                  {a.title}
                </span>
                <span className="line-clamp-1 block text-sm text-muted">
                  {a.body}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </DashCard>
    ) : null,
    materials: materials.length ? (
      <DashCard title="Nové materiály" href="/materialy" icon={FolderOpen}>
        <div className="-mx-3">
          {materials.map((m) => (
            <MaterialRow key={m.id} material={m} />
          ))}
        </div>
      </DashCard>
    ) : null,
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-muted">
              {greetingDate(today)}
            </p>
            <h1 className="mt-1 font-display text-[2rem] leading-tight font-bold text-ink">
              Ahoj, {firstName}
            </h1>
            <LessonCountdown date={today} lessons={todayLessons} />
          </div>
          <div className="lg:hidden">
            <DashboardEditor tiles={layout.tiles} cards={layout.cards} />
          </div>
        </div>
        <div className="flex items-end gap-3">
          {/* Nejbližší test a úkol – hned u data, obojí jde otevřít */}
          <div className="grid min-w-0 flex-1 gap-2.5 sm:grid-cols-2 lg:w-[36rem] lg:flex-none">
            <NextExamCard exam={nextExam} today={today} more={upcomingExams.length - 1} />
            <NextTaskCard task={nextTask} today={today} />
          </div>
          <div className="max-lg:hidden">
            <DashboardEditor tiles={layout.tiles} cards={layout.cards} />
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Dlaždice sekcí – jen na počítači v levém sloupci; na mobilu je mají spodní lišta a „Sekce“ */}
        {layout.tiles.length > 0 && (
          <nav
            aria-label="Sekce"
            className="hidden lg:sticky lg:top-24 lg:grid lg:w-[13.5rem] lg:shrink-0 lg:grid-cols-2 lg:gap-2.5"
          >
            {layout.tiles.map((key) => {
              const tile = DASHBOARD_TILES.find((t) => t.key === key)!;
              const Icon =
                PORTAL_NAV.find((n) => n.href === tile.href)?.icon ??
                LayoutGrid;
              const count = counts[key];
              return (
                <Link
                  key={key}
                  href={tile.href}
                  className="group relative flex flex-col items-center justify-center gap-1.5 rounded-card border border-line bg-card px-1.5 py-3.5 text-center transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-ink/25 active:translate-y-0"
                >
                  <span className="grid size-11 place-items-center rounded-xl text-ink transition-colors group-hover:bg-accent/30">
                    <Icon className="size-7" strokeWidth={1.5} aria-hidden />
                  </span>
                  <span className="text-[0.82rem] leading-tight font-semibold text-ink">
                    {tile.label}
                  </span>
                  {!!count && (
                    <span className="absolute top-1.5 right-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] leading-5 font-bold text-accent-ink tabular-nums">
                      {count}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="min-w-0 flex-1 space-y-4">
          {/* Důležité: dopisování testů, nehlasovaná hlasování a připnutá oznámení */}
          <MakeupNotice states={makeups} />
          <DayHighlights items={highlights} dayLabel={dayTitle} />
          {pendingPolls.map((p) => (
            <PollCard key={p.id} poll={p} highlight />
          ))}
          {pinned.map((a) => (
            <Link
              key={a.id}
              href="/oznameni"
              className={cn(
                "flex items-start gap-3 rounded-card border p-4 transition-colors",
                a.priority === "important"
                  ? "border-rose-ink/20 bg-rose hover:border-rose-ink/40"
                  : "border-line bg-card hover:border-line-strong",
              )}
            >
              {a.priority === "important" ? (
                <Megaphone
                  className="mt-0.5 size-5 shrink-0 text-rose-ink"
                  aria-hidden
                />
              ) : (
                <Pin
                  className="mt-0.5 size-5 shrink-0 text-muted"
                  aria-hidden
                />
              )}
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{a.title}</span>
                <span className="mt-0.5 line-clamp-2 block text-sm text-slate-ink">
                  {a.body}
                </span>
              </span>
            </Link>
          ))}

          {/* Karty: 2 sloupce se stejnou výškou v řadě, lichá poslední přes celou šířku */}
          <div className="grid gap-4 md:grid-cols-2 [&>*]:h-full md:[&>*:last-child:nth-child(odd)]:col-span-2">
            {layout.cards.map((key) =>
              cards[key] ? (
                <React.Fragment key={key}>{cards[key]}</React.Fragment>
              ) : null,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DashCard({
  title,
  href,
  icon: Icon,
  children,
}: {
  title: string;
  href: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card border border-line bg-card p-4 sm:p-5">
      <Link href={href} className="group mb-3 flex items-center gap-2">
        <Icon className="size-[18px] text-muted" aria-hidden />
        <h2 className="flex-1 font-display text-[1.05rem] font-semibold text-ink">
          {title}
        </h2>
        <ArrowRight
          className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
          aria-hidden
        />
      </Link>
      {children}
    </section>
  );
}

const TT_TAG: Partial<Record<WidgetLesson["status"], string>> = {
  changed: "S",
  roomchanged: "M",
  event: "A",
  cancelled: "O",
  new: "N",
};

/** Dnešní rozvrh ve stejném vizuálním jazyce jako mřížka v sekci Rozvrh (barvy a ohraničení změn). */
function TodayTimetable({
  lessons,
  dayOverride,
  nowMin,
  makeupLessons,
}: {
  /** Hodiny, ve kterých student dnes dopisuje test */
  makeupLessons: Set<number>;
  lessons: WidgetLesson[];
  dayOverride: DayRow["dayOverride"];
  nowMin: number;
}) {
  if (dayOverride) {
    return (
      <div className="wh-tt">
        <div
          className={cn(
            "tt-row",
            dayOverride.kind === "holiday" ? "st-holiday" : "st-event",
          )}
        >
          <span className="tt-tag">
            {dayOverride.kind === "holiday" ? "V" : "A"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="tt-code">{dayOverride.title}</span>
            {(dayOverride.room || dayOverride.teacher) && (
              <span className="tt-sub">
                {[dayOverride.room, dayOverride.teacher]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </span>
        </div>
      </div>
    );
  }
  if (lessons.length === 0)
    return <Empty>V nejbližších dnech není výuka</Empty>;
  return (
    <ol className="wh-tt space-y-2">
      {lessons.map((l, i) => {
        const tag = TT_TAG[l.status];
        const now =
          l.status !== "cancelled" &&
          minutes(l.start) <= nowMin &&
          nowMin < minutes(l.end);
        const sub =
          l.status === "default"
            ? l.name
            : [
                STATUS_LABEL[l.status],
                l.detail && l.detail !== l.teacher ? l.detail : l.name,
              ]
                .filter(Boolean)
                .join(" · ");
        return (
          <li
            key={i}
            className={cn(
              "tt-row",
              `st-${l.status}`,
              l.status === "cancelled" &&
                l.accent === "green" &&
                "st-cancelled-green",
              now && "is-now",
            )}
          >
            {tag && <span className="tt-tag">{tag}</span>}
            <span className="tt-time">
              <b>
                {l.lessonTo > l.lesson
                  ? `${l.lesson}.–${l.lessonTo}.`
                  : `${l.lesson}.`}
              </b>
              {l.start}–{l.end}
            </span>
            <span className="min-w-0 flex-1">
              <span className="tt-code">{l.code || l.name}</span>
              {sub && <span className="tt-sub">{sub}</span>}
              {makeupLessons.has(l.lesson) && l.status !== "cancelled" && (
                <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#6b3fd0] uppercase dark:text-[#b9a0f5]">
                  <span
                    className="tt-mark-letter"
                    data-kind="makeup"
                    aria-hidden
                  >
                    D
                  </span>
                  Dopisuješ test
                </span>
              )}
            </span>
            {l.group !== "all" && (
              <span className="tt-group" data-g={l.group}>
                {l.group}
              </span>
            )}
            {l.room && <span className="tt-room">{l.room}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-3 text-sm text-muted">{children}</p>;
}

/** Výrazný odpočet do testu: DNES / ZÍTRA / za N dní, barva podle blízkosti. */
function ExamCountdown({ date, today }: { date: string; today: string }) {
  const { days } = dueInfo(date, today);
  const tone =
    days <= 0
      ? "bg-rose text-rose-ink"
      : days === 1
        ? "bg-accent text-accent-ink"
        : days <= 4
          ? "bg-yellow text-yellow-ink"
          : "bg-card text-ink border border-line";
  const [big, small] =
    days <= 0
      ? ["DNES", ""]
      : days === 1
        ? ["ZÍTRA", ""]
        : [String(days), days < 5 ? "dny" : "dní"];
  return (
    <span
      className={cn(
        "flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-xl leading-none",
        tone,
      )}
    >
      <span className="sr-only">
        {days <= 0
          ? "Píše se dnes"
          : days === 1
            ? "Píše se zítra"
            : `Za ${days} ${small}`}
      </span>
      <span
        aria-hidden
        className={cn(
          "font-display font-bold tabular-nums",
          days > 1 ? "text-2xl" : "text-[0.95rem] tracking-wide",
        )}
      >
        {big}
      </span>
      {small && (
        <span
          className="mt-0.5 text-[11px] font-semibold opacity-75"
          aria-hidden
        >
          {small}
        </span>
      )}
    </span>
  );
}

