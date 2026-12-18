import { formatTime } from "@/lib/dates";
import { minutes, type DayRow } from "@/lib/timetable";
import type { WidgetLesson } from "@/lib/widget";

/**
 * Důležité věci daného dne pro horní pruh nástěnky: testy, úkoly,
 * odpadlé hodiny, suplování, akce. Každý druh má vlastní barvu.
 */
export type HighlightKind = "test" | "assignment" | "cancelled" | "changed" | "room" | "event" | "holiday" | "deadline";

export interface DayHighlight {
  key: string;
  kind: HighlightKind;
  /** Krátký štítek nad názvem: „Píšeš test“, „Hodina odpadá“… */
  label: string;
  title: string;
  /** Doplňující řádek: předmět, hodina, učebna… */
  detail: string;
  href: string;
}

type SubjectLite = { name: string; abbreviation: string | null };

export interface HighlightInput {
  date: string;
  /** Minuty od půlnoci (−1 = nejde o dnešek, nic se neskrývá jako proběhlé) */
  nowMin: number;
  lessons: WidgetLesson[];
  dayOverride: DayRow["dayOverride"];
  exams: { id: string; title: string; exam_date: string; exam_time: string | null; subject: SubjectLite }[];
  assignments: { id: string; title: string; due_date: string; due_time: string | null; subject: SubjectLite }[];
  events: { id: string; title: string; kind: string; event_date: string | null; event_time: string | null }[];
  /** Hodiny, ve kterých student dopisuje test (ten má vlastní kartu) */
  makeupLessons?: Set<number>;
}

const ORDER: HighlightKind[] = ["test", "assignment", "holiday", "cancelled", "changed", "room", "event", "deadline"];

const lessonLabel = (l: WidgetLesson) =>
  l.lessonTo > l.lesson ? `${l.lesson}.–${l.lessonTo}. hodina` : `${l.lesson}. hodina`;

/** Hodina, ve které se test píše: podle času, jinak první hodina daného předmětu. */
function examLesson(lessons: WidgetLesson[], time: string | null, subject: SubjectLite) {
  if (time) {
    const t = minutes(time);
    const byTime = lessons.find((l) => minutes(l.start) <= t && t < minutes(l.end));
    if (byTime) return byTime;
  }
  const abbr = subject.abbreviation?.toUpperCase();
  return abbr ? lessons.find((l) => l.status !== "cancelled" && l.code.toUpperCase().startsWith(abbr)) : undefined;
}

export function dayHighlights(input: HighlightInput): DayHighlight[] {
  const { date, nowMin, lessons } = input;
  const out: DayHighlight[] = [];
  const ended = (l: WidgetLesson) => nowMin >= 0 && minutes(l.end) <= nowMin;

  for (const e of input.exams) {
    if (e.exam_date !== date) continue;
    const l = examLesson(lessons, e.exam_time, e.subject);
    const when = l ? `${lessonLabel(l)} (${formatTime(l.start)})` : e.exam_time ? `v ${formatTime(e.exam_time)}` : "";
    out.push({
      key: `test-${e.id}`,
      kind: "test",
      label: "Píšeš test",
      title: e.title,
      detail: [e.subject.name, when, l?.room].filter(Boolean).join(" · "),
      href: `/testy#test-${e.id}`,
    });
  }

  for (const a of input.assignments) {
    if (a.due_date !== date) continue;
    out.push({
      key: `ukol-${a.id}`,
      kind: "assignment",
      label: "Odevzdáváš úkol",
      title: a.title,
      detail: [a.subject.name, a.due_time ? `do ${formatTime(a.due_time)}` : ""].filter(Boolean).join(" · "),
      href: `/ukoly/${a.id}`,
    });
  }

  const ov = input.dayOverride;
  if (ov) {
    out.push({
      key: `den-${date}`,
      kind: ov.kind === "holiday" ? "holiday" : "event",
      label: ov.kind === "holiday" ? "Volno" : "Celodenní akce",
      title: ov.title,
      detail: [ov.room, ov.teacher].filter(Boolean).join(" · "),
      href: "/rozvrh",
    });
  }

  // Akce třídy v rozvrhu: odpadlé hodiny ten den jsou její důsledek, nevypisují se
  const classEvent = ov?.kind === "event" || lessons.some((l) => l.status === "event");
  for (const l of lessons) {
    if (ended(l)) continue;
    if (l.status === "cancelled") {
      if (classEvent) continue;
      out.push({
        key: `odpada-${l.lesson}-${l.group}`,
        kind: "cancelled",
        label: "Hodina odpadá",
        title: `${lessonLabel(l)}: ${l.name || l.code}`,
        detail: l.detail,
        href: "/rozvrh",
      });
    } else if ((l.status === "changed" || l.status === "roomchanged") && !input.makeupLessons?.has(l.lesson)) {
      const room = l.status === "roomchanged";
      out.push({
        key: `zmena-${l.lesson}-${l.group}`,
        kind: room ? "room" : "changed",
        label: room ? "Jiná učebna" : "Suplování",
        title: `${lessonLabel(l)}: ${l.name || l.code}`,
        detail: [room ? (l.room ? `v ${l.room}` : "") : l.teacher, room ? "" : l.room, l.detail].filter(Boolean).join(" · "),
        href: "/rozvrh",
      });
    } else if (l.status === "event") {
      out.push({
        key: `akce-${l.lesson}-${l.group}`,
        kind: "event",
        label: "Akce",
        title: l.name || l.code,
        detail: [lessonLabel(l), `${formatTime(l.start)}–${formatTime(l.end)}`, l.room].filter(Boolean).join(" · "),
        href: "/rozvrh",
      });
    }
  }

  for (const n of input.events) {
    if (n.event_date !== date || (n.kind !== "event" && n.kind !== "deadline")) continue;
    if (nowMin >= 0 && n.event_time && minutes(n.event_time) + 60 <= nowMin) continue;
    out.push({
      key: `oznameni-${n.id}`,
      kind: n.kind === "event" ? "event" : "deadline",
      label: n.kind === "event" ? "Akce" : "Termín",
      title: n.title,
      detail: n.event_time ? `${n.kind === "deadline" ? "do" : "v"} ${formatTime(n.event_time)}` : "",
      href: "/oznameni",
    });
  }

  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
