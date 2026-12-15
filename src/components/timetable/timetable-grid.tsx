"use client";

import * as React from "react";
import Link from "next/link";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, Check, ChevronRight, NotebookPen, Plus, X } from "lucide-react";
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

export interface DetailTarget {
  title: string;
  dayLabel: string;
  rows: [string, string][];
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
  const rows: [string, string][] = [
    ["Předmět", cell.status === "event" ? cell.name : cellName(cell) ? `${cellName(cell)} (${cellCode(cell)})` : cellCode(cell) || "—"],
    ["Vyučující", cell.teacher || "—"],
    ["Čas", start && end ? `${formatTime(start.start_time)}–${formatTime(end.end_time)}` : "—"],
    ["Místnost", cell.room || "—"],
  ];
  if (cell.group !== "all") rows.splice(1, 0, ["Skupina", `${cell.group} (jen tato skupina)`]);
  if (cell.status === "roomchanged" && cell.base?.room) rows.push(["Původní místnost", cell.base.room]);
  if (cell.status === "changed" && cell.base) rows.push(["Původně", `${cell.base.subject_name} (${cell.base.subject_code})`]);
  rows.push(["Týden rozvrhu", week.cycleWeek]);

  let note: DetailTarget["note"];
  if (cell.status === "cancelled") note = { text: "HODINA ODPADÁ", tone: cell.override?.accent === "green" ? "green" : "red" };
  else if (cell.status === "changed") note = { text: "ZMĚNA / SUPLOVÁNÍ", tone: "red" };
  else if (cell.status === "roomchanged") note = { text: "ZMĚNA MÍSTNOSTI", tone: "red" };
  else if (cell.status === "event") note = { text: "AKCE TŘÍDY", tone: "green" };
  else if (cell.status === "new") note = { text: "NOVĚ PŘIDANÁ HODINA", tone: "green" };
  if (cell.note) note = { text: note ? `${note.text} · ${cell.note}` : cell.note, tone: note?.tone ?? "green" };

  return {
    title: cell.status === "event" ? cell.code || "Akce" : cellName(cell) || cellCode(cell),
    dayLabel: `${WEEKDAYS[row.day - 1]} ${formatDate(row.date)} · ${lessonLabel}`,
    rows,
    note,
  };
}

export function dayDetail(row: DayRow): DetailTarget {
  const o = row.dayOverride!;
  const rows: [string, string][] = [["Typ", o.kind === "event" ? "Celodenní akce" : "Volno / svátek"]];
  if (o.room) rows.push(["Místo", o.room]);
  if (o.teacher) rows.push(["Doprovod", o.teacher]);
  return {
    title: o.title,
    dayLabel: `${WEEKDAYS[row.day - 1]} ${formatDate(row.date)} · celý den`,
    rows,
    note: { text: o.kind === "event" ? "CELODENNÍ AKCE" : "VOLNO – NEUČÍ SE", tone: o.kind === "event" ? "green" : "purple" },
  };
}

/** Detail: na počítači dialog, na telefonu celá obrazovka (jako ve Family Station). */
export function TimetableDetail({ target, onClose }: { target: DetailTarget | null; onClose: () => void }) {
  return (
    <D.Root open={!!target} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-navy/35 backdrop-blur-[2px] data-[state=open]:animate-fade-in max-sm:hidden" />
        <D.Content className="fixed z-50 flex flex-col overflow-hidden bg-card shadow-pop data-[state=open]:animate-fade-in max-sm:inset-0 max-sm:bg-bg sm:top-1/2 sm:left-1/2 sm:w-[min(540px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-dialog">
          {target && (
            <>
              <div className="flex items-start gap-3 bg-bg px-5 pt-[max(20px,var(--safe-top))] pb-5 sm:px-6 sm:pt-6">
                <D.Close className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-card sm:hidden" aria-label="Zpět">
                  <ArrowLeft className="size-6" />
                </D.Close>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-ink">{target.dayLabel}</p>
                  <D.Title className="mt-1 font-display text-2xl font-bold break-words text-ink sm:text-[1.65rem]">{target.title}</D.Title>
                  <D.Description className="sr-only">Detail vyučovací hodiny</D.Description>
                </div>
                <D.Close className="hidden size-10 shrink-0 place-items-center rounded-full bg-card text-muted hover:text-ink sm:grid" aria-label="Zavřít">
                  <X className="size-5" />
                </D.Close>
              </div>
              <dl className="mx-4 mb-4 overflow-hidden rounded-2xl bg-card sm:mx-0 sm:mb-0 sm:rounded-none">
                {target.rows.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[120px_1fr] gap-4 border-t border-line/80 px-5 py-4 first:border-t-0 sm:grid-cols-[150px_1fr] sm:px-6 sm:first:border-t">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="text-right font-semibold break-words text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              {target.lessonNote && (
                <section className="mx-4 mb-4 rounded-2xl border border-lime-ink/25 bg-lime-soft px-4 py-3 sm:mx-6 sm:mt-4" aria-label="Zápis z hodiny">
                  <p className="flex items-center gap-2 text-xs font-semibold text-[#3d7a13] uppercase">
                    <NotebookPen className="size-4" aria-hidden /> Zápis z hodiny
                  </p>
                  {target.lessonNote.content && <p className="mt-1.5 whitespace-pre-line text-ink">{target.lessonNote.content}</p>}
                  {target.lessonNote.material && (
                    <Link
                      href={`/materialy/${target.lessonNote.material.id}`}
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#3d7a13] hover:underline"
                    >
                      {target.lessonNote.material.title} <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  )}
                </section>
              )}
              {!!target.marks?.length && (
                <ul className="mx-4 mb-4 space-y-2 sm:mx-6 sm:mt-4" aria-label="Testy a úkoly">
                  {target.marks.map((m) => (
                    <li key={`${m.kind}-${m.id}`}>
                      <Link
                        href={m.href}
                        className="flex items-center gap-3 rounded-2xl border border-orange-ink/25 bg-orange px-4 py-3 transition-colors hover:border-orange-ink/50"
                      >
                        <span className="tt-mark-letter" data-kind={m.kind} aria-hidden>
                          {MARK_LETTER[m.kind]}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-[#b45d00] uppercase">{MARK_LABEL[m.kind]}</span>
                          <span className="block font-semibold break-words text-ink">{m.title}</span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-[#b45d00]" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {target.add && <AddButtons links={target.add} className="mx-4 mb-4 sm:mx-6 sm:mt-4" />}
              {target.note && (
                <p
                  className={cn(
                    "mx-4 mb-6 w-fit rounded-lg px-3.5 py-2 text-sm font-bold text-white sm:mx-6 sm:mt-1",
                    { red: "bg-[#db2d2d]", green: "bg-[#4f9a12]", purple: "bg-[#7c4ddc]" }[target.note.tone],
                  )}
                >
                  {target.note.text}
                </p>
              )}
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
