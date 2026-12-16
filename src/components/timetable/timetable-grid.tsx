"use client";

import * as React from "react";
import Link from "next/link";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, CalendarDays, Check, ChevronRight, Clock, MapPin, NotebookPen, Plus, UserRound, Users, X } from "lucide-react";
import { WEEKDAYS, WEEKDAYS_SHORT, formatDate, formatTime, TIME_ZONE } from "@/lib/dates";
import {
  STATUS_LABEL,
  cellCode,
  cellName,
  isSpan,
  isSplit,
  markKey,
  minutes,
  noteFor,
  placeMarks,
  type Cell,
  type DayRow,
  type EventSpan,
  type LessonNote,
  type TimetableMark,
  type TimetableWeek,
} from "@/lib/timetable";
import { cn } from "@/lib/utils";

const TAG: Partial<Record<Cell["status"], string>> = {
  changed: "S",
  roomchanged: "M",
  event: "A",
  cancelled: "O",
  new: "N",
};

const MARK_LETTER: Record<TimetableMark["kind"], string> = { test: "T", assignment: "U", makeup: "D" };
const MARK_LABEL: Record<TimetableMark["kind"], string> = { test: "Test", assignment: "Odevzdání úkolu", makeup: "Dopisuješ test" };

/* -------------------------------------------------------- aktuální čas (Praha) */

let nowCache = { key: "", value: { date: "", minutes: -1 } };
function readNow() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  if (parts !== nowCache.key) {
    const [date, time] = parts.split(" ");
    nowCache = { key: parts, value: { date, minutes: minutes(time) } };
  }
  return nowCache.value;
}
const serverNow = { date: "", minutes: -1 };
function useNow() {
  return React.useSyncExternalStore(
    (cb) => {
      const t = window.setInterval(cb, 30_000);
      return () => window.clearInterval(t);
    },
    readNow,
    () => serverNow,
  );
}

/* --------------------------------------------------------------- detail hodiny */

/** Tlačítka „Přidat úkol / test“ k hodině (jen pro administrátory). */
export function AddButtons({ links, className }: { links: { assignment: string; exam: string }; className?: string }) {
  const cls = "inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-sm font-semibold text-ink hover:bg-bg";
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <Link href={links.assignment} className={cls}>
        <Plus className="size-4" aria-hidden /> Přidat úkol na tuto hodinu
      </Link>
      <Link href={links.exam} className={cls}>
        <Plus className="size-4" aria-hidden /> Přidat test
      </Link>
    </div>
  );
}

export type DetailFactKind = "time" | "room" | "teacher" | "group" | "place" | "type";

/** Jeden údaj v detailu (čas, učebna, učitel…), u změny i původní hodnota. */
export interface DetailFact {
  kind: DetailFactKind;
  label: string;
  value: string;
  /** Původní hodnota (přeškrtnutá), např. učebna před změnou */
  was?: string;
  /** Zvýraznit jako změnu */
  changed?: boolean;
}

export interface DetailTarget {
  title: string;
  /** Zkratka předmětu do barevné dlaždice (ČJ-L, MAT…) */
  code?: string;
  /** Stav buňky kvůli barvě dlaždice (st-changed, st-cancelled…) */
  status?: string;
  dayLabel: string;
  /** Týden cyklu (A/E/B/F) do patičky */
  cycleWeek?: string;
  facts: DetailFact[];
  /** Původní předmět u suplování */
  originally?: string;
  note?: { text: string; tone: "red" | "green" | "purple" };
  marks?: TimetableMark[];
  /** Zápis z hodiny – co se dělalo, případně odkaz na zápis */
  lessonNote?: LessonNote | null;
  /** Odkazy pro správce: přidat úkol / test na tuto hodinu */
  add?: { assignment: string; exam: string };
}

/** Odkazy do administrace s předvyplněným předmětem, datem a skupinou hodiny. */
export function addLinks(cell: Cell, row: DayRow, week: TimetableWeek, back = `/rozvrh?tyden=${week.monday}`) {
  const start = week.lessons.find((l) => l.lesson_number === cell.lesson)?.start_time;
  const q = new URLSearchParams({ predmet: cell.code, nazev: cell.name, datum: row.date, zpet: back });
  if (cell.group !== "all") q.set("skupina", cell.group);
  const exam = new URLSearchParams(q);
  exam.set("novy", "1");
  if (start) exam.set("cas", formatTime(start));
  return { assignment: `/admin/ukoly/novy?${q}`, exam: `/admin/testy?${exam}` };
}

export function cellDetail(cell: Cell, row: DayRow, week: TimetableWeek, endLesson?: number): DetailTarget {
  const start = week.lessons.find((l) => l.lesson_number === cell.lesson);
  const end = week.lessons.find((l) => l.lesson_number === (endLesson ?? cell.lesson));
  const lessonLabel = endLesson && endLesson !== cell.lesson ? `${cell.lesson}.–${endLesson}. hodina` : `${cell.lesson}. hodina`;
  const facts: DetailFact[] = [
    { kind: "time", label: "Čas", value: start && end ? `${formatTime(start.start_time)}–${formatTime(end.end_time)}` : "—" },
    {
      kind: "room",
      label: "Učebna",
      value: cell.room || "—",
      was: cell.status === "roomchanged" && cell.base?.room && cell.base.room !== cell.room ? cell.base.room : undefined,
      changed: cell.status === "roomchanged",
    },
    {
      kind: "teacher",
      label: "Vyučující",
      value: cell.teacher || "—",
      was: cell.status === "changed" && cell.base?.teacher && cell.base.teacher !== cell.teacher ? cell.base.teacher : undefined,
      changed: cell.status === "changed",
    },
  ];
  if (cell.group !== "all") facts.push({ kind: "group", label: "Skupina", value: `Jen ${cell.group}` });

  let note: DetailTarget["note"];
  if (cell.status === "cancelled") note = { text: "HODINA ODPADÁ", tone: cell.override?.accent === "green" ? "green" : "red" };
  else if (cell.status === "changed") note = { text: "ZMĚNA / SUPLOVÁNÍ", tone: "red" };
  else if (cell.status === "roomchanged") note = { text: "ZMĚNA MÍSTNOSTI", tone: "red" };
  else if (cell.status === "event") note = { text: "AKCE TŘÍDY", tone: "green" };
  else if (cell.status === "new") note = { text: "NOVĚ PŘIDANÁ HODINA", tone: "green" };
  if (cell.note) note = { text: note ? `${note.text} · ${cell.note}` : cell.note, tone: note?.tone ?? "green" };

  const subject = cellName(cell);
  return {
    title: cell.status === "event" ? cell.name || cell.code || "Akce" : subject || cellCode(cell),
    code: cell.status === "event" ? cell.code || "AKT" : cellCode(cell),
    status: cell.status,
    dayLabel: `${WEEKDAYS[row.day - 1]} ${formatDate(row.date)} · ${lessonLabel}`,
    cycleWeek: week.cycleWeek,
    facts,
    originally:
      cell.status === "changed" && cell.base && cell.base.subject_code !== cell.code
        ? `${cell.base.subject_name} (${cell.base.subject_code})`
        : undefined,
    note,
  };
}

export function dayDetail(row: DayRow): DetailTarget {
  const o = row.dayOverride!;
  const facts: DetailFact[] = [{ kind: "type", label: "Typ", value: o.kind === "event" ? "Celodenní akce" : "Volno / svátek" }];
  if (o.room) facts.push({ kind: "place", label: "Místo", value: o.room });
  if (o.teacher) facts.push({ kind: "teacher", label: "Doprovod", value: o.teacher });
  return {
    title: o.title,
    code: o.kind === "event" ? "A" : "V",
    status: o.kind === "event" ? "event" : "holiday",
    dayLabel: `${WEEKDAYS[row.day - 1]} ${formatDate(row.date)} · celý den`,
    facts,
    note: { text: o.kind === "event" ? "CELODENNÍ AKCE" : "VOLNO – NEUČÍ SE", tone: o.kind === "event" ? "green" : "purple" },
  };
}

const FACT_ICON: Record<DetailFactKind, typeof Clock> = {
  time: Clock,
  room: MapPin,
  place: MapPin,
  teacher: UserRound,
  group: Users,
  type: CalendarDays,
};

/** Barva dlaždice se zkratkou předmětu podle stavu hodiny. */
const CODE_TONE: Record<string, string> = {
  default: "bg-accent text-accent-ink",
  roomchanged: "bg-card text-ink ring-2 ring-[#db2d2d] ring-inset",
  changed: "bg-card text-ink ring-2 ring-[#db2d2d] ring-inset",
  cancelled: "bg-card text-[#db2d2d] ring-2 ring-[#db2d2d] ring-inset line-through",
  new: "bg-card text-ink ring-2 ring-[#4f9a12] ring-inset",
  event: "bg-card text-ink ring-2 ring-[#4f9a12] ring-inset",
  holiday: "bg-card text-[#7c4ddc] ring-2 ring-[#7c4ddc] ring-inset",
};

const NOTE_TONE = { red: "bg-[#db2d2d]", green: "bg-[#4f9a12]", purple: "bg-[#7c4ddc]" } as const;

/** Detail hodiny: na počítači dialog uprostřed, na telefonu přes celou obrazovku. */
export function TimetableDetail({ target, onClose }: { target: DetailTarget | null; onClose: () => void }) {
  return (
    <D.Root open={!!target} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy/40 backdrop-blur-[3px] data-[state=open]:animate-fade-in max-sm:hidden" />
        <D.Content
          tabIndex={-1}
          style={{ outline: "none" }}
          // Po otevření bez zvýrazněného křížku (Esc a Tab fungují dál)
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="fixed z-50 flex flex-col overflow-hidden bg-card shadow-pop data-[state=open]:animate-fade-in max-sm:inset-0 sm:top-1/2 sm:left-1/2 sm:max-h-[min(720px,calc(100vh-48px))] sm:w-[min(600px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-dialog">
          {target && (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {/* Hlavička: zkratka předmětu, den a název */}
                <div className="relative px-5 pt-[max(16px,var(--safe-top))] pb-5 sm:px-7 sm:pt-7">
                  <D.Close className="-ml-2 mb-2 grid size-11 place-items-center rounded-full text-ink hover:bg-bg sm:hidden" aria-label="Zpět">
                    <ArrowLeft className="size-6" />
                  </D.Close>
                  <D.Close className="absolute top-5 right-5 hidden size-10 place-items-center rounded-full bg-bg text-muted transition-colors hover:text-ink sm:grid" aria-label="Zavřít">
                    <X className="size-5" />
                  </D.Close>
                  <div className="flex items-center gap-4 sm:pr-12">
                    {target.code && (
                      <span
                        className={cn(
                          "grid size-16 shrink-0 place-items-center rounded-2xl px-1 text-center font-display text-lg leading-none font-extrabold break-all sm:size-[72px] sm:text-xl",
                          CODE_TONE[target.status ?? "default"] ?? CODE_TONE.default,
                        )}
                        aria-hidden
                      >
                        {target.code}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-muted">{target.dayLabel}</p>
                      <D.Title className="mt-0.5 font-display text-2xl leading-tight font-bold break-words text-ink sm:text-[1.75rem]">
                        {target.title}
                      </D.Title>
                      <D.Description className="sr-only">Detail vyučovací hodiny</D.Description>
                    </div>
                  </div>
                  {target.note && (
                    <p className={cn("mt-4 w-fit rounded-lg px-3 py-1.5 text-sm font-bold text-white", NOTE_TONE[target.note.tone])}>
                      {target.note.text}
                    </p>
                  )}
                </div>

                {/* Údaje jako dlaždice */}
                <dl className="grid grid-cols-2 gap-2 px-5 sm:gap-3 sm:px-7">
                  {target.facts.map((f) => {
                    const Icon = FACT_ICON[f.kind];
                    return (
                      <div
                        key={f.label}
                        className={cn(
                          "flex min-w-0 items-start gap-2.5 rounded-2xl border p-3 sm:gap-3 sm:p-4",
                          f.changed ? "border-[#db2d2d]/40 bg-rose/50" : "border-line bg-bg",
                        )}
                      >
                        <span
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-xl sm:size-9",
                            f.changed ? "bg-card text-[#db2d2d]" : "bg-card text-muted",
                          )}
                          aria-hidden
                        >
                          <Icon className="size-[18px]" />
                        </span>
                        <div className="min-w-0">
                          <dt className="text-xs font-medium text-muted">{f.label}</dt>
                          <dd className="font-semibold break-words text-ink">{f.value}</dd>
                          {f.was && (
                            <dd className="text-xs text-muted">
                              původně <s>{f.was}</s>
                            </dd>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </dl>
                {target.originally && (
                  <p className="mx-5 mt-3 text-sm text-muted sm:mx-7">
                    Původně: <span className="font-semibold text-ink">{target.originally}</span>
                  </p>
                )}

                {!!target.marks?.length && (
                  <ul className="mt-5 space-y-2 px-5 sm:px-7" aria-label="Testy a úkoly">
                    {target.marks.map((m) => (
                      <li key={`${m.kind}-${m.id}`}>
                        <Link
                          href={m.href}
                          className={cn(
                            "flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors",
                            m.kind === "makeup"
                              ? "border-[#7c4ddc]/30 bg-[#7c4ddc]/10 hover:border-[#7c4ddc]/60"
                              : "border-orange-ink/25 bg-orange hover:border-orange-ink/50",
                          )}
                        >
                          <span className="tt-mark-letter" data-kind={m.kind} aria-hidden>
                            {MARK_LETTER[m.kind]}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block text-xs font-semibold uppercase",
                                m.kind === "makeup" ? "text-[#6b3fd0] dark:text-[#b9a0f5]" : "text-[#b45d00]",
                              )}
                            >
                              {MARK_LABEL[m.kind]}
                            </span>
                            <span className="block font-semibold break-words text-ink">{m.title}</span>
                          </span>
                          <span className="hidden shrink-0 text-sm font-semibold text-ink sm:inline">Otevřít</span>
                          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                {target.lessonNote && (
                  <section className="mx-5 mt-5 rounded-2xl border border-lime-ink/25 bg-lime-soft px-4 py-3.5 sm:mx-7" aria-label="Zápis z hodiny">
                    <p className="flex items-center gap-2 text-xs font-semibold text-lime-ink uppercase">
                      <NotebookPen className="size-4" aria-hidden /> Zápis z hodiny
                    </p>
                    {target.lessonNote.content && <p className="mt-1.5 whitespace-pre-line text-ink">{target.lessonNote.content}</p>}
                    {target.lessonNote.material && (
                      <Link
                        href={`/materialy/${target.lessonNote.material.id}`}
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-lime-ink hover:underline"
                      >
                        {target.lessonNote.material.title} <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    )}
                  </section>
                )}

                {target.add && <AddButtons links={target.add} className="mx-5 mt-5 sm:mx-7" />}
                <div className="h-5 sm:h-6" />
              </div>

              {/* Patička: týden cyklu a zavření */}
              <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 pb-[max(12px,var(--safe-bottom,0px))] sm:px-7 sm:py-4">
                <span className="text-sm text-muted">{target.cycleWeek ? `Týden rozvrhu ${target.cycleWeek}` : ""}</span>
                <D.Close className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-card transition-colors hover:bg-ink/85">
                  Zavřít
                </D.Close>
              </div>
            </>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/* ------------------------------------------------------------------- mřížka */

export function TimetableGrid({
  week,
  editable = false,
  onCellClick,
  onDayClick,
  marks = [],
  notes = [],
  undated = false,
  canAdd = false,
}: {
  week: TimetableWeek;
  /** Správce: v detailu hodiny tlačítka „Přidat úkol / test“ */
  canAdd?: boolean;
  /** Stálý rozvrh – dny bez data, bez zvýraznění dneška */
  undated?: boolean;
  /** Testy a úkoly – odznaky T / U u první hodiny předmětu v daný den */
  marks?: TimetableMark[];
  /** Zápisy z hodin – u hodiny se zápisem zelená fajfka vpravo dole */
  notes?: LessonNote[];
  editable?: boolean;
  onCellClick?: (cell: Cell, row: DayRow) => void;
  onDayClick?: (row: DayRow) => void;
}) {
  const now = useNow();
  const [detail, setDetail] = React.useState<DetailTarget | null>(null);
  const today = now.date;
  const placed = React.useMemo(() => placeMarks(week, marks), [week, marks]);
  const marksFor = (row: DayRow, cell: Cell) => placed.get(markKey(row.date, cell)) ?? [];
  const nowLesson = week.lessons.find((l) => now.minutes >= minutes(l.start_time) && now.minutes < minutes(l.end_time))?.lesson_number;

  function openCell(cell: Cell, row: DayRow, span?: EventSpan) {
    if (editable) return onCellClick?.(cell, row);
    if (cell.status === "empty") return;
    const detail = cellDetail(cell, row, week, span?.endLesson);
    if (undated) detail.dayLabel = detail.dayLabel.replace(` ${formatDate(row.date)}`, "");
    const lesson = canAdd && !undated && cell.code && cell.status !== "event" && cell.status !== "cancelled";
    setDetail({ ...detail, marks: marksFor(row, cell), lessonNote: noteFor(notes, row.date, cell), add: lesson ? addLinks(cell, row, week) : undefined });
  }

  /** `half` = polovina rozdělené buňky (jedna skupina) */
  function renderCell(cell: Cell, row: DayRow, half = false) {
    const isNow = row.date === today && cell.lesson === nowLesson;
    const groupLabel = cell.group !== "all" ? ` – skupina ${cell.group}` : "";
    const label = `${WEEKDAYS[row.day - 1]}, ${cell.lesson}. hodina${groupLabel}`;
    if (cell.status === "empty") {
      if (half) {
        return editable ? (
          <button type="button" className="tt-half tt-half-empty is-add" onClick={() => openCell(cell, row)} aria-label={`Přidat hodinu – ${label}`}>
            <span className="tt-group" data-g={cell.group}>{cell.group}</span>
            <Plus className="size-4" aria-hidden />
          </button>
        ) : (
          <span className="tt-half tt-half-empty" aria-label={`Skupina ${cell.group} nemá hodinu`}>
            <span className="tt-group" data-g={cell.group}>{cell.group}</span>
          </span>
        );
      }
      return editable ? (
        <button type="button" className="tt-empty-add" onClick={() => openCell(cell, row)} aria-label={`Přidat hodinu – ${label}`}>
          <Plus className="size-5" aria-hidden />
        </button>
      ) : null;
    }
    const tag = TAG[cell.status];
    const cancelled = cell.status === "cancelled";
    const greenCancel = cancelled && cell.override?.accent === "green";
    const cellMarks = marksFor(row, cell);
    const hasNote = !!noteFor(notes, row.date, cell);
    const kinds = (["makeup", "test", "assignment"] as const).filter((k) => cellMarks.some((m) => m.kind === k));
    return (
      <button
        type="button"
        className={cn(half ? "tt-half" : "tt-card", `st-${cell.status}`, greenCancel && "st-cancelled-green", isNow && "is-now")}
        onClick={() => openCell(cell, row)}
        aria-label={`${label}: ${cellName(cell) || cellCode(cell)}${cell.status !== "default" ? ` – ${STATUS_LABEL[cell.status as keyof typeof STATUS_LABEL]}` : ""}${kinds.map((k) => ` – ${MARK_LABEL[k].toLowerCase()}`).join("")}${hasNote ? " – zápis z hodiny" : ""}`}
      >
        {tag && <span className="tt-tag">{tag}</span>}
        {cell.group !== "all" && <span className="tt-group" data-g={cell.group}>{cell.group}</span>}
        {/* Odpadlá hodina je uprostřed prázdná – jen ohraničení a odznak O */}
        {!cancelled && <span className="tt-code">{cellCode(cell)}</span>}
        {!cancelled && cell.room && <span className="tt-room">{cell.room}</span>}
        {hasNote && (
          <span className="tt-note-check" aria-hidden>
            <Check strokeWidth={3.5} />
          </span>
        )}
        {kinds.length > 0 && (
          <span className="tt-marks" aria-hidden>
            {kinds.map((k) => (
              <span key={k} className="tt-mark-letter" data-kind={k}>
                {MARK_LETTER[k]}
              </span>
            ))}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="wh-tt">
      <div className="wh-tt-scroll">
        {/* Sloupce se na širokém displeji roztáhnou, na úzkém se rozvrh posouvá do strany */}
        <table style={{ minWidth: `calc(var(--tt-day) + ${week.lessons.length} * var(--tt-col))` }}>
          <thead>
            <tr>
              <th className="tt-day" scope="col">
                <span className="sr-only">Den</span>
              </th>
              {week.lessons.map((l) => (
                <th key={l.lesson_number} scope="col">
                  {l.lesson_number}.
                  <small>
                    {formatTime(l.start_time)}–{formatTime(l.end_time)}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {week.days.map((row) => {
              const isToday = row.date === today;
              const dayHead = (
                <>
                  {WEEKDAYS_SHORT[row.day - 1]}
                  {!undated && <small>{formatDate(row.date, "d. M.")}</small>}
                </>
              );
              return (
                <tr key={row.date}>
                  <th scope="row" className={cn("tt-day", isToday && "is-today")}>
                    {editable ? (
                      <button
                        type="button"
                        className="tt-day-btn"
                        onClick={() => onDayClick?.(row)}
                        title="Upravit celý den (volno, akce)"
                        aria-label={`Upravit celý den – ${WEEKDAYS[row.day - 1]} ${formatDate(row.date)}`}
                      >
                        {dayHead}
                      </button>
                    ) : (
                      dayHead
                    )}
                  </th>

                  {row.outsidePeriod && !editable ? (
                    week.lessons.map((l) => <td key={l.lesson_number} className="tt-cell tt-outside" />)
                  ) : row.dayOverride ? (
                    <td className={cn("tt-wide", isToday && "is-today")} colSpan={week.lessons.length}>
                      <button
                        type="button"
                        className={cn("tt-wide-card", row.dayOverride.kind === "event" && "is-event")}
                        onClick={() => (editable ? onDayClick?.(row) : setDetail(dayDetail(row)))}
                      >
                        <span className="tt-tag">{row.dayOverride.kind === "event" ? "A" : "V"}</span>
                        <span className="tt-wide-label is-sticky">
                          <strong>{row.dayOverride.title}</strong>
                          {(row.dayOverride.room || row.dayOverride.teacher) && (
                            <span>{[row.dayOverride.room, row.dayOverride.teacher].filter(Boolean).join(" · ")}</span>
                          )}
                          {row.dayOverride.source === "calendar" && editable && <span>z kalendáře akcí</span>}
                        </span>
                      </button>
                    </td>
                  ) : (
                    row.items.map((item) =>
                      isSplit(item) ? (
                        <td key={item.lesson} className={cn("tt-cell", isToday && "is-today")}>
                          <div className="tt-split">
                            {renderCell(item.s1, row, true)}
                            {renderCell(item.s2, row, true)}
                          </div>
                        </td>
                      ) : isSpan(item) ? (
                        <td key={`s${item.startLesson}`} className={cn("tt-wide", isToday && "is-today")} colSpan={item.length}>
                          <button type="button" className="tt-wide-card is-event" onClick={() => openCell(item.cell, row, item)}>
                            <span className="tt-tag">A</span>
                            <span className="tt-wide-label">
                              <strong>{item.cell.code || "AKT"}</strong>
                              {item.cell.name && item.cell.name !== item.cell.code && <span>{item.cell.name}</span>}
                            </span>
                          </button>
                        </td>
                      ) : (
                        <td key={item.lesson} className={cn("tt-cell", isToday && "is-today")}>
                          {renderCell(item, row)}
                        </td>
                      ),
                    )
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TimetableDetail target={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

/** Legenda rozvrhu – sbalená pod rozvrhem, rozbalí se kliknutím. */
export function TimetableLegend({ source }: { source?: string }) {
  const states: [string, string, string][] = [
    ["", "", "Běžná hodina"],
    ["st-changed", "S", "Suplování / změna"],
    ["st-roomchanged", "M", "Jiná místnost"],
    ["st-cancelled", "O", "Odpadá"],
    ["st-new", "N", "Hodina navíc"],
    ["st-event", "A", "Akce třídy"],
    ["st-holiday", "V", "Volno"],
  ];
  return (
    <details className="group rounded-card border border-line bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        Legenda
        <ChevronRight className="ml-auto size-4 text-muted transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line px-4 py-3 text-sm text-ink sm:grid-cols-3 lg:grid-cols-4" aria-label="Legenda rozvrhu">
        {states.map(([cls, letter, label]) => (
          <li key={label} className="flex items-center gap-2.5">
            <span className={cn("tt-legend-dot tt-legend-cell", cls)} data-letter={letter || undefined} aria-hidden />
            {label}
          </li>
        ))}
        <li className="flex items-center gap-2.5">
          <span className="tt-legend-dot tt-legend-cell is-now-legend" aria-hidden />
          Právě probíhá
        </li>
        <li className="flex items-center gap-2.5">
          <span className="inline-flex gap-1" aria-hidden>
            <span className="tt-mark-letter">T</span>
            <span className="tt-mark-letter">U</span>
          </span>
          Test / úkol
        </li>
        <li className="flex items-center gap-2.5">
          <span className="tt-mark-letter" data-kind="makeup" aria-hidden>
            D
          </span>
          Dopisuješ test
        </li>
        <li className="flex items-center gap-2.5">
          <span className="tt-legend-check" aria-hidden>
            <Check strokeWidth={3.5} />
          </span>
          Zápis z hodiny
        </li>
        <li className="flex items-center gap-2.5">
          <span className="tt-group" data-g="S1" aria-hidden>
            S1
          </span>
          Jen pro skupinu
        </li>
      </ul>
      {source && <p className="border-t border-line px-4 py-2.5 text-xs text-muted">{source}</p>}
    </details>
  );
}
