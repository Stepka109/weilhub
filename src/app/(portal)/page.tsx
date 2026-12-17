import Link from "next/link";
import {
  TreePine,
  ArrowRight,
  CalendarDays,
  ClipboardCheck,
  FileCheck,
  FolderOpen,
  Megaphone,
  Pin,
  PartyPopper,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/misc";
import { AnimatedIcon } from "@/components/icons/animated-icon";
import { DueBadge, MaterialRow, SubjectBadge, SubjectIcon } from "@/components/portal/shared";
import { CompletionToggle } from "@/components/portal/toggles";
import { requireUser } from "@/lib/auth";
import { isChristmasSeason } from "@/lib/xmas";
import { scheduleBakalariSync } from "@/lib/bakalari-sync";
import { GroupBadge } from "@/components/portal/group-badge";
import { getAnnouncements, getPolls, getUpcomingEvents, getAssignments, getExams, getMaterials, getSettings } from "@/lib/data/portal";
import { dueInfo, formatDate, formatDue, formatTime, greetingDate, nowMinutes, schoolWeek, shiftDate, todayIso } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { NOTICE_KIND, NoticeDateTile, noticeRelative, noticeWhen } from "@/components/portal/notice-meta";
import { AssignmentDialog } from "@/components/portal/assignment-dialog";
import { DueBar } from "@/components/portal/due-bar";
import { LessonCountdown } from "@/components/portal/lesson-countdown";
import { getTimetableWeek } from "@/lib/data/timetable";
import { dayLessons } from "@/lib/widget";
import { PollCard } from "@/components/portal/poll-card";
import { CanteenCard } from "@/components/portal/canteen-menu";
import { canteenDayFor, getCanteenMenu } from "@/lib/canteen";

export const metadata = { title: "Domů" };

const QUICK = [
  { href: "/testy", title: "Testy", text: "Kdy se píše a z čeho", icon: FileCheck, tone: "bg-rose text-rose-ink", card: "bg-rose/50", anim: "wiggle" as const },
  { href: "/ukoly", title: "Úkoly", text: "Co je potřeba odevzdat", icon: ClipboardCheck, tone: "bg-lime-soft text-lime-ink", card: "bg-lime-soft/60", anim: "pop" as const },
  { href: "/rozvrh", title: "Rozvrh", text: "Hodiny a změny tento týden", icon: CalendarDays, tone: "bg-cyan-soft text-cyan-ink", card: "bg-cyan-soft/60", anim: "bounce" as const },
  { href: "/materialy", title: "Materiály", text: "Zápisy, prezentace a dokumenty", icon: FolderOpen, tone: "bg-light-blue text-primary", card: "bg-light-blue/60", anim: "bounce" as const },
];

export default async function DashboardPage() {
  const user = await requireUser();
  // Změny rozvrhu a úkoly z Bakalářů (po odeslání stránky, nejvýš jednou za 20 min)
  scheduleBakalariSync();
  const today = todayIso();
  const group = user.profile.preferences?.studyGroup ?? null;
  const [assignments, exams, materials, announcements, settings, upcoming, timetable, polls, canteen] = await Promise.all([
    // Nesplněné úkoly včetně těch po termínu (za poslední 2 týdny)
    getAssignments(user.id, { from: shiftDate(today, -14), onlyOpen: true, limit: 6, group }),
    getExams({ upcoming: true, limit: 5, group }),
    getMaterials({ limit: 6, group }),
    getAnnouncements({ limit: 4 }),
    getSettings(),
    // Události a termíny z oznámení na nejbližší dva týdny
    getUpcomingEvents({ days: 14, limit: 3 }),
    // Dnešní hodiny pro odpočet
    getTimetableWeek(schoolWeek(today)[0], { group: group ?? "both" }).catch(() => null),
    // Otevřená hlasování, ve kterých student ještě nehlasoval – na nástěnce jako důležité
    getPolls(user.id, { onlyOpen: true }).catch(() => []),
    // Jídelníček ze Strava.cz (při výpadku se karta nezobrazí)
    getCanteenMenu(),
  ]);
  const canteenDay = canteen ? canteenDayFor(canteen, today, nowMinutes()) : null;
  const pendingPolls = polls.filter((p) => !p.myVote);
  const todayRow = timetable?.week.days.find((d) => d.date === today);
  const todayLessons = timetable && todayRow ? dayLessons(todayRow, timetable.week) : [];
  const upcomingIds = new Set(upcoming.map((a) => a.id));
  const pinned = announcements.filter((a) => a.pinned);
  const firstName = user.profile.display_name.split(" ")[0];
  const nextExam = exams[0];
  // Nejbližší úkol: první nesplněný, který ještě není po termínu
  const nextTask = assignments.find((a) => a.due_date >= today) ?? null;
  const nextInfo = nextExam ? dueInfo(nextExam.exam_date, today) : null;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Uvítací panel – vlevo pozdrav, vpravo nejbližší test */}
      <section className="rounded-card border border-line/80 bg-card shadow-card">
        <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-medium text-muted">{greetingDate(today)}</p>
            <h1 className="mt-1.5 text-[1.9rem] leading-tight font-bold text-ink sm:text-[2.2rem]">Ahoj, {firstName}!</h1>
            {isChristmasSeason(today) && (
              <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#2e8b47]/25 bg-[#e2f3e6] px-3.5 py-1.5 text-sm font-semibold text-[#1e6b35]">
                <TreePine className="size-4 text-[#2e8b47]" aria-hidden />
                Přejeme vám krásné Vánoce a šťastný nový rok!
                <span className="text-[#c0262d]" aria-hidden>
                  ✦
                </span>
              </p>
            )}
            {settings && (
              <p className="mt-2 text-[0.95rem] text-muted">
                Třída {settings.class_label} · školní rok {settings.school_year}
              </p>
            )}
            <LessonCountdown date={today} lessons={todayLessons} />
          </div>

          <div className="flex w-full flex-col gap-3 lg:w-[400px]">
          <Link
            href={nextExam ? `/testy#test-${nextExam.id}` : "/testy"}
            className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-bg p-4 transition-colors hover:border-rose-ink/30"
          >
            {nextExam && nextInfo ? (
              <>
                <span className="flex w-16 shrink-0 flex-col items-center rounded-xl border-2 border-rose-ink/80 bg-card py-2">
                  <span className="text-[11px] font-semibold text-rose-ink uppercase">{formatDate(nextExam.exam_date, "EEEEEE")}</span>
                  <span className="font-display text-2xl leading-none font-bold text-ink">{formatDate(nextExam.exam_date, "d.")}</span>
                  <span className="text-[11px] text-muted">{formatDate(nextExam.exam_date, "LLL")}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-rose-ink uppercase">
                    <FileCheck className="size-3.5" aria-hidden /> Nejbližší test · {nextInfo.label.toLowerCase()}
                  </span>
                  <span className="mt-1 block truncate font-display text-lg font-bold text-ink group-hover:text-primary">{nextExam.title}</span>
                  <span className="block truncate text-sm text-muted">
                    {nextExam.subject.name}
                    {nextExam.exam_time ? ` · ${formatTime(nextExam.exam_time)}` : ""}
                    {exams.length > 1 ? ` · další testy: ${exams.length - 1}` : ""}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-card text-muted">
                  <FileCheck className="size-6" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold text-ink">Žádný test v plánu</span>
                  <span className="block text-sm text-muted">Nové testy se objeví tady.</span>
                </span>
              </>
            )}
            <ArrowRight className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
          {nextTask && (
            <AssignmentDialog
              assignment={nextTask}
              className="group rounded-2xl border border-line bg-bg p-4 transition-colors hover:border-mint-ink/30"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-mint-ink uppercase">
                <ClipboardCheck className="size-3.5" aria-hidden /> Nejbližší úkol
              </span>
              <span className="mt-1 block truncate font-display text-lg font-bold text-ink group-hover:text-primary">{nextTask.title}</span>
              <span className="block truncate text-sm text-muted">
                {nextTask.subject.name} · odevzdat {formatDue(nextTask.due_date, nextTask.due_time)}
              </span>
              <DueBar assignedOn={nextTask.assigned_on} dueDate={nextTask.due_date} dueTime={nextTask.due_time} className="mt-2.5" />
            </AssignmentDialog>
          )}
          </div>
        </div>
      </section>

      {/* Hlasování, ve kterých ještě nehlasoval */}
      {pendingPolls.map((p) => (
        <PollCard key={p.id} poll={p} highlight />
      ))}

      {/* Připnutá oznámení */}
      {pinned.map((a) => (
        <Link
          key={a.id}
          href="/oznameni"
          className={cn(
            "group flex items-start gap-4 rounded-card border p-5 transition-shadow hover:shadow-hover",
            a.priority === "important" ? "border-rose-ink/15 bg-rose" : "border-primary/15 bg-light-blue/70",
          )}
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl bg-card",
              a.priority === "important" ? "text-rose-ink" : "text-primary",
            )}
          >
            <AnimatedIcon icon={a.priority === "important" ? Megaphone : Pin} animation="wiggle" className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
              {a.title}
              {a.priority === "important" && <Badge tone="red">Důležité</Badge>}
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-slate-ink">{a.body}</p>
          </div>
        </Link>
      ))}

      {/* Rychlé akce */}
      <section aria-label="Rychlé akce" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {QUICK.map((q) => (
          <Link
            key={q.href}
            href={q.href}
            className={cn(
              "group relative flex flex-col gap-4 rounded-card border border-line/60 p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover sm:p-5",
              q.card,
            )}
          >
            <span className={cn("grid size-11 place-items-center rounded-[14px]", q.tone)}>
              <AnimatedIcon icon={q.icon} animation={q.anim} className="size-5" />
            </span>
            <span>
              <span className="block font-display text-[1.02rem] font-semibold text-ink">{q.title}</span>
              <span className="mt-0.5 hidden text-sm text-muted sm:block">{q.text}</span>
            </span>
            <ArrowRight
              className="absolute top-5 right-5 size-5 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
              aria-hidden
            />
          </Link>
        ))}
      </section>

      {/* Jídelna – oběd dnes (po obědech zítřek) */}
      {canteenDay && <CanteenCard day={canteenDay} today={today} />}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Nadcházející testy */}
        <Card>
          <CardHeader
            title="Nadcházející testy"
            description="Písemky a testy v nejbližších dnech"
            action={
              <Link href="/testy" className="text-sm font-medium text-primary hover:underline">
                Všechny
              </Link>
            }
          />
          <div className="space-y-3 px-5 pt-4 pb-5 sm:px-6">
            {exams.length === 0 ? (
              <EmptyState icon={FileCheck} title="Žádné testy v plánu" description="Jakmile se objeví, uvidíš je tady." />
            ) : (
              exams.map((e) => {
                const info = dueInfo(e.exam_date, today);
                return (
                  <div key={e.id} className="flex gap-4 rounded-2xl border border-line/80 p-4">
                    <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-bg py-2 text-center">
                      <span className="font-display text-xl leading-none font-bold text-ink">{formatDate(e.exam_date, "d.")}</span>
                      <span className="mt-1 text-xs text-muted">{formatDate(e.exam_date, "LLL")}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SubjectBadge subject={e.subject} />
                        <GroupBadge group={e.study_group} className="h-6" />
                        <Badge tone={info.days <= 1 ? "orange" : "slate"}>
                          {info.label}
                          {e.exam_time ? ` · ${formatTime(e.exam_time)}` : ""}
                        </Badge>
                      </div>
                      <p className="mt-2 font-semibold text-ink">{e.title}</p>
                      {e.scope && <p className="mt-1 line-clamp-2 text-sm text-muted">{e.scope}</p>}
                      {e.materials.length > 0 && (
                        <Link
                          href={`/materialy/${e.materials[0].material!.id}`}
                          className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          Materiály k přípravě <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
        {/* Nadcházející úkoly */}
        <Card>
          <CardHeader
            title="Nadcházející úkoly"
            description="Nesplněné úkoly seřazené podle termínu"
            action={
              <Link href="/ukoly" className="text-sm font-medium text-primary hover:underline">
                Všechny
              </Link>
            }
          />
          <div className="px-3 pt-3 pb-4 sm:px-4">
            {assignments.length === 0 ? (
              <EmptyState icon={PartyPopper} title="Žádné nesplněné úkoly" description="Máš hotovo. Užij si volno!" />
            ) : (
              <ul>
                {assignments.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-bg sm:px-3">
                    <CompletionToggle assignmentId={a.id} completed={a.completed} title={a.title} />
                    <AssignmentDialog assignment={a} className="group min-w-0 flex-1">
                      <span className="line-clamp-2 block font-medium text-ink group-hover:text-primary sm:truncate">{a.title}</span>
                      <span className="block truncate text-sm text-muted">
                        {a.subject.name}
                        {a.study_group ? ` (${a.study_group})` : ""} · {formatDue(a.due_date, a.due_time)}
                      </span>
                    </AssignmentDialog>
                    <DueBadge date={a.due_date} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Poslední materiály */}
        <Card>
          <CardHeader
            title="Poslední přidané materiály"
            action={
              <Link href="/materialy" className="text-sm font-medium text-primary hover:underline">
                Všechny
              </Link>
            }
          />
          <div className="px-2 pt-3 pb-4 sm:px-3">
            {materials.length === 0 ? (
              <EmptyState icon={FolderOpen} title="Zatím žádné materiály" description="Nové materiály se zobrazí hned po zveřejnění." />
            ) : (
              materials.map((m) => <MaterialRow key={m.id} material={m} />)
            )}
          </div>
        </Card>

        {/* Oznámení */}
        <Card>
          <CardHeader
            title="Oznámení a novinky"
            action={
              <Link href="/oznameni" className="text-sm font-medium text-primary hover:underline">
                Všechna
              </Link>
            }
          />
          <div className="space-y-1 px-3 pt-3 pb-4 sm:px-4">
            {upcoming.map((a) => {
              const rel = noticeRelative(a);
              return (
                <Link key={a.id} href="/oznameni" className="flex items-center gap-3 rounded-2xl px-2 py-3 hover:bg-bg sm:px-3">
                  <NoticeDateTile notice={a} className="w-12 rounded-xl py-1.5 [&>span:nth-child(2)]:text-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{a.title}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted">
                      {NOTICE_KIND[a.kind as "event" | "deadline"].label} · {noticeWhen(a)}
                    </span>
                  </span>
                  {rel.soon && <Badge tone="orange">{rel.label}</Badge>}
                </Link>
              );
            })}
            {announcements.length === 0 && upcoming.length === 0 ? (
              <EmptyState icon={Megaphone} title="Žádná oznámení" />
            ) : (
              announcements.filter((a) => !upcomingIds.has(a.id)).map((a) => (
                <Link key={a.id} href="/oznameni" className="flex gap-3 rounded-2xl px-2 py-3 hover:bg-bg sm:px-3">
                  <SubjectIcon subject={{ color: a.priority === "important" ? "red" : "blue", icon: "mail" }} size="sm" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-medium text-ink">
                      <span className="truncate">{a.title}</span>
                      {a.pinned && <Pin className="size-3.5 shrink-0 text-muted" aria-label="Připnuto" />}
                    </span>
                    <span className="mt-0.5 line-clamp-1 block text-sm text-muted">{a.body}</span>
                  </span>
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>

    </div>
  );
}
