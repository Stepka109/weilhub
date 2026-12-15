"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import {
  CalendarCheck2,
  CalendarOff,
  CalendarPlus,
  CircleSlash,
  NotebookPen,
  Pencil,
  RotateCcw,
  Rows3,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { useConfirm } from "@/components/ui/confirm-dialog";
import {
  AddButtons,
  TimetableGrid,
  addLinks,
} from "@/components/timetable/timetable-grid";
import {
  clearOverride,
  deleteDayOverride,
  deleteLessonNote,
  deleteSlot,
  saveDayOverride,
  saveLessonNote,
  saveLessonVariant,
  saveOverride,
  saveSlot,
} from "@/lib/actions/admin/timetable";
import { useAction } from "@/lib/use-action";
import { WEEKDAYS, formatDate, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  findVariant,
  markMatchesCell,
  noteFor,
  variantsFor,
  type Cell,
  type DayRow,
  type LessonNote,
  type LessonVariant,
  type SlotGroup,
  type TimetableMark,
  type TimetableWeek,
} from "@/lib/timetable";
import type { TimetableSubject, TimetableTeacher } from "@/lib/data/timetable";

type Mode = "default" | "changed" | "new" | "event" | "cancelled";

const MODES: {
  key: Mode;
  label: string;
  hint: string;
  icon: typeof Pencil;
  tone: string;
}[] = [
  {
    key: "default",
    label: "Výchozí rozvrh",
    hint: "Trvalá hodina",
    icon: Rows3,
    tone: "border-line",
  },
  {
    key: "changed",
    label: "Změna / supl.",
    hint: "Jen tento týden",
    icon: Pencil,
    tone: "border-[#db2d2d]",
  },
  {
    key: "new",
    label: "Nová hodina",
    hint: "Dočasně navíc · N",
    icon: CalendarPlus,
    tone: "border-[#4f9a12]",
  },
  {
    key: "event",
    label: "Akce třídy",
    hint: "Zeleně · A",
    icon: CalendarCheck2,
    tone: "border-[#4f9a12] border-dashed",
  },
  {
    key: "cancelled",
    label: "Odpadá",
    hint: "Vyjmuto z rozvrhu",
    icon: CircleSlash,
    tone: "border-[#db2d2d] border-dashed",
  },
];

const GROUPS: { key: SlotGroup; label: string; hint: string }[] = [
  { key: "all", label: "Celá třída", hint: "Obě skupiny" },
  { key: "S1", label: "Skupina S1", hint: "Jen S1" },
  { key: "S2", label: "Skupina S2", hint: "Jen S2" },
];

interface CellValues {
  subject_code: string;
  subject_name: string;
  teacher: string;
  room: string;
  title: string;
  event_code: string;
  lesson_to: string;
  note: string;
}

export interface NoteMaterial {
  id: string;
  title: string;
  subject: string;
  abbr: string;
  draft: boolean;
}

/** Zápis z hodiny: co se dělalo + odkaz na zápis (materiál). */
function LessonNoteSection({
  date,
  cell,
  group,
  existing,
  materials,
  onDone,
}: {
  date: string;
  cell: Cell;
  group: SlotGroup;
  existing: LessonNote | null;
  materials: NoteMaterial[];
  onDone: () => void;
}) {
  const { pending, run } = useAction();
  const [content, setContent] = React.useState(existing?.content ?? "");
  const [materialId, setMaterialId] = React.useState(
    existing?.material_id ?? "",
  );
  // Zápisy předmětu hodiny nahoře, ostatní pod nimi
  const own = materials.filter((m) =>
    markMatchesCell({ subjectName: m.subject, subjectAbbr: m.abbr }, cell),
  );
  const rest = materials.filter((m) => !own.includes(m));
  const option = (m: NoteMaterial) => (
    <option key={m.id} value={m.id}>
      {m.title}
      {m.draft ? " (koncept)" : ""}
    </option>
  );

  return (
    <section
      className="mt-6 space-y-3 border-t border-line pt-5"
      aria-labelledby="ln-title"
    >
      <h3 id="ln-title" className="font-semibold text-ink">
        Zápis z hodiny
        {group !== "all" && (
          <span className="ml-2 text-sm font-normal text-muted">
            (skupina {group})
          </span>
        )}
      </h3>
      <Field
        label="Co se v hodině dělalo"
        htmlFor="ln-content"
        hint="Studenti to uvidí v detailu hodiny, u hodiny se ukáže zelená fajfka."
      >
        <Textarea
          id="ln-content"
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="např. Převody číselných soustav, příklady 1–5"
        />
      </Field>
      <Field
        label="Odkaz na zápis"
        htmlFor="ln-material"
        hint="Nepovinné. Koncept uvidí studenti až po zveřejnění."
      >
        <Select
          id="ln-material"
          value={materialId}
          onChange={(e) => setMaterialId(e.target.value)}
        >
          <option value="">Bez odkazu</option>
          {own.length > 0 && (
            <optgroup label={`Předmět ${cell.code}`}>
              {own.map(option)}
            </optgroup>
          )}
          {rest.length > 0 && (
            <optgroup label="Ostatní materiály">{rest.map(option)}</optgroup>
          )}
        </Select>
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        {existing && (
          <Button
            variant="danger-soft"
            loading={pending}
            onClick={async () => {
              const res = await run(() => deleteLessonNote(existing.id));
              if (res.ok) onDone();
            }}
          >
            <Trash2 /> Smazat zápis
          </Button>
        )}
        <Button
          variant="secondary"
          loading={pending}
          onClick={async () => {
            const res = await run(() =>
              saveLessonNote({
                date,
                lesson_number: cell.lesson,
                study_group: group,
                subject_code: cell.code || null,
                content,
                material_id: materialId,
              }),
            );
            if (res.ok) onDone();
          }}
        >
          <NotebookPen /> Uložit zápis
        </Button>
      </div>
    </section>
  );
}

/* -------------------------------------------- upřesnění hodiny (ČJ-L / ČJ-M) */

function VariantSection({
  cell,
  row,
  week,
  group,
  variants,
  onDone,
}: {
  cell: Cell;
  row: DayRow;
  week: TimetableWeek;
  group: SlotGroup;
  variants: LessonVariant[];
  onDone: () => void;
}) {
  const { pending, run } = useAction();
  const options = variantsFor(cell.code);
  const at = { cycleWeek: week.cycleWeek, day: row.day, lesson: cell.lesson, group, code: cell.code };
  const permanent = findVariant(variants, { ...at, date: "" });
  const exception = variants.find(
    (v) => v.date === row.date && v.lesson_number === cell.lesson && v.study_group === group && v.subject_code.toUpperCase() === cell.code.toUpperCase(),
  );
  const [scope, setScope] = React.useState<"permanent" | "date">(exception ? "date" : "permanent");
  const [value, setValue] = React.useState<string>(
    exception ? (exception.variant ?? "none") : (permanent?.variant ?? "none"),
  );
  const changeScope = (next: "permanent" | "date") => {
    setScope(next);
    setValue(next === "date" ? (exception ? (exception.variant ?? "none") : "inherit") : (permanent?.variant ?? "none"));
  };
  const permanentLabel = permanent?.variant ?? "nerozlišovat";

  return (
    <section className="mt-6 space-y-3 border-t border-line pt-5" aria-labelledby="var-title">
      <h3 id="var-title" className="font-semibold text-ink">
        Literatura, nebo mluvnice?
        {group !== "all" && <span className="ml-2 text-sm font-normal text-muted">(skupina {group})</span>}
      </h3>
      <p className="text-sm text-muted">
        V rozvrhu se místo {cell.code} ukáže {options.map((o) => o.code).join(" / ")}. Stálý rozvrh: <strong className="text-ink">{permanentLabel}</strong>
        {exception && (
          <>
            {" "}· tento den: <strong className="text-ink">{exception.variant ?? "nerozlišovat"}</strong>
          </>
        )}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Platí" htmlFor="var-scope">
          <Select id="var-scope" value={scope} onChange={(e) => changeScope(e.target.value as "permanent" | "date")}>
            <option value="permanent">Každý týden {week.cycleWeek} (stálý rozvrh)</option>
            <option value="date">Jen {formatDate(row.date)}</option>
          </Select>
        </Field>
        <Field label="Hodina" htmlFor="var-value">
          <Select id="var-value" value={value} onChange={(e) => setValue(e.target.value)}>
            {scope === "date" && <option value="inherit">Podle stálého rozvrhu ({permanentLabel})</option>}
            {options.map((o) => (
              <option key={o.code} value={o.code}>
                {o.code} – {o.name.replace(/^.*– /, "")}
              </option>
            ))}
            <option value="none">Nerozlišovat ({cell.code})</option>
          </Select>
        </Field>
      </div>
      <div className="flex justify-end">
        <Button
          variant="secondary"
          loading={pending}
          onClick={async () => {
            const common = { lesson_number: cell.lesson, study_group: group, subject_code: cell.code };
            const res = await run(() =>
              scope === "permanent"
                ? saveLessonVariant({ ...common, scope, cycle_week: week.cycleWeek, day_of_week: row.day, variant: value as "ČJ-L" | "ČJ-M" | "none" })
                : saveLessonVariant({ ...common, scope, date: row.date, variant: value as "ČJ-L" | "ČJ-M" | "none" | "inherit" }),
            );
            if (res.ok) onDone();
          }}
        >
          Uložit
        </Button>
      </div>
    </section>
  );
}

function CellDialog({
  target,
  week,
  catalog,
  onClose,
  notes,
  materials,
  canAdd,
  variants,
}: {
  canAdd: boolean;
  variants: LessonVariant[];
  target: { cell: Cell; row: DayRow } | null;
  week: TimetableWeek;
  catalog: { subjects: TimetableSubject[]; teachers: TimetableTeacher[] };
  onClose: () => void;
  notes: LessonNote[];
  materials: NoteMaterial[];
}) {
  const { pending, run } = useAction();
  const cell = target?.cell;
  const ov = cell?.override ?? null;
  const base = cell?.base ?? null;
  const initialMode: Mode = ov?.kind ?? (base ? "default" : "new");
  const [mode, setMode] = React.useState<Mode>(initialMode);
  const [error, setError] = React.useState<string | null>(null);
  const [accent, setAccent] = React.useState<"red" | "green">(
    ov?.kind === "cancelled" && ov.accent === "green" ? "green" : "red",
  );
  const initialGroup: SlotGroup = cell?.group ?? "all";
  const [group, setGroup] = React.useState<SlotGroup>(initialGroup);

  const values: CellValues = {
    subject_code:
      (ov && (ov.kind === "changed" || ov.kind === "new")
        ? ov.subject_code
        : base?.subject_code) ?? "",
    subject_name:
      (ov && (ov.kind === "changed" || ov.kind === "new")
        ? ov.subject_name
        : base?.subject_name) ?? "",
    teacher: (ov && ov.kind !== "cancelled" ? ov.teacher : base?.teacher) ?? "",
    room: (ov && ov.kind !== "cancelled" ? ov.room : base?.room) ?? "",
    title: ov?.kind === "event" ? (ov.title ?? "Akce třídy") : "Akce třídy",
    event_code: ov?.kind === "event" ? (ov.subject_code ?? "AKT") : "AKT",
    lesson_to: String(cell?.lesson ?? ""),
    note: ov?.note ?? "",
  };
  const { register, handleSubmit, setValue, watch, reset } =
    useForm<CellValues>({ values });
  const subjectCode = watch("subject_code");

  // Při otevření jiné hodiny nastavit odpovídající režim
  const key = target
    ? `${target.row.date}-${target.cell.lesson}-${target.cell.group}`
    : "";
  const [lastKey, setLastKey] = React.useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setMode(initialMode);
    setError(null);
    setAccent(
      ov?.kind === "cancelled" && ov.accent === "green" ? "green" : "red",
    );
    setGroup(initialGroup);
  }

  if (!target || !cell) return null;
  const period = week.lessons.find((l) => l.lesson_number === cell.lesson);
  const dayLabel = `${WEEKDAYS[target.row.day - 1]} ${formatDate(target.row.date)} · ${cell.lesson}. hodina${period ? ` (${formatTime(period.start_time)}–${formatTime(period.end_time)})` : ""}`;
  const teacherList = [
    ...new Set([
      ...catalog.teachers.map((t) => t.name),
      ...(values.teacher ? [values.teacher] : []),
    ]),
  ];

  /** Učitel předmětu pro zvolenou skupinu (S1 / S2 mohou mít jiného) */
  function teacherFor(codeValue: string, g: SlotGroup) {
    const s = catalog.subjects.find((x) => x.code === codeValue);
    return (
      (g === "S1" ? s?.teacher_s1 : g === "S2" ? s?.teacher_s2 : null) ??
      s?.default_teacher ??
      null
    );
  }

  function onSubject(codeValue: string) {
    const s = catalog.subjects.find((x) => x.code === codeValue);
    setValue("subject_code", codeValue);
    setValue("subject_name", s?.name ?? "");
    const t = teacherFor(codeValue, group);
    if (t) setValue("teacher", t);
  }

  function onGroup(g: SlotGroup) {
    setGroup(g);
    // Při přepnutí skupiny nabídnout učitele té skupiny
    const t =
      subjectCode && mode !== "event" && mode !== "cancelled"
        ? teacherFor(subjectCode, g)
        : null;
    if (t) setValue("teacher", t);
  }

  const submit = handleSubmit(async (v) => {
    setError(null);
    const common = { day_of_week: target.row.day, lesson_number: cell.lesson };
    const res =
      mode === "default"
        ? await run(() =>
            saveSlot({
              ...common,
              cycle_week: week.cycleWeek,
              subject_code: v.subject_code,
              subject_name: v.subject_name,
              teacher: v.teacher,
              room: v.room,
              study_group: group,
            }),
          )
        : await run(() =>
            saveOverride({
              ...common,
              week_start: week.monday,
              kind: mode,
              subject_code: mode === "event" ? v.event_code : v.subject_code,
              subject_name: v.subject_name,
              title: v.title,
              teacher: v.teacher,
              room: v.room,
              note: v.note,
              lesson_to:
                mode === "event" || mode === "cancelled"
                  ? Number(v.lesson_to)
                  : undefined,
              accent: mode === "cancelled" ? accent : undefined,
              study_group: group,
            }),
          );
    if (res.ok) {
      // Uložení výchozí hodiny nesmí ponechat starou týdenní změnu nečekaně aktivní – jen informujeme
      onClose();
    } else setError(res.error);
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Úprava rozvrhu"
        description={`${dayLabel} · týden ${week.cycleWeek}`}
        wide
      >
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <p
              className="mb-1.5 text-sm font-medium text-ink"
              id="tt-group-label"
            >
              Platí pro
            </p>
            <div
              role="radiogroup"
              aria-labelledby="tt-group-label"
              className="grid grid-cols-3 gap-2"
            >
              {GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  role="radio"
                  aria-checked={group === g.key}
                  onClick={() => onGroup(g.key)}
                  className={cn(
                    "flex items-center gap-2 rounded-2xl border-2 px-3 py-2.5 text-left transition-colors",
                    group === g.key
                      ? "border-primary bg-light-blue/40"
                      : "border-line hover:border-line-strong",
                  )}
                >
                  {g.key === "all" ? (
                    <span className="tt-group bg-slate-soft! text-slate-ink!">
                      S1+2
                    </span>
                  ) : (
                    <span className="tt-group" data-g={g.key}>
                      {g.key}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">
                      {g.label}
                    </span>
                    <span className="block text-xs text-muted max-sm:hidden">
                      {g.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {group !== "all" &&
              (base?.study_group ?? "all") === "all" &&
              base &&
              mode === "default" && (
                <p className="mt-2 text-xs text-muted">
                  Vznikne samostatná hodina skupiny {group}. Druhá skupina si
                  ponechá hodinu celé třídy ({base.subject_code}).
                </p>
              )}
            {group === "all" && cell.group !== "all" && (
              <p className="mt-2 text-xs text-muted">
                Uložením pro celou třídu se na tomto místě nahradí hodiny obou
                skupin.
              </p>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label="Typ úpravy"
            className="grid grid-cols-2 gap-2 sm:grid-cols-5"
          >
            {MODES.filter((m) => m.key !== "cancelled" || base).map((m) => (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={mode === m.key}
                onClick={() => setMode(m.key)}
                className={cn(
                  "flex flex-col items-start gap-1 rounded-2xl border-2 p-3 text-left transition-colors",
                  mode === m.key
                    ? cn(m.tone, "bg-light-blue/40")
                    : "border-line hover:border-line-strong",
                )}
              >
                <m.icon
                  className={cn(
                    "size-[18px]",
                    mode === m.key ? "text-primary" : "text-muted",
                  )}
                  aria-hidden
                />
                <span className="text-sm font-semibold text-ink">
                  {m.label}
                </span>
                <span className="text-xs text-muted">{m.hint}</span>
              </button>
            ))}
          </div>

          {mode === "default" && (
            <p className="rounded-2xl bg-bg px-4 py-3 text-sm text-slate-ink">
              Hodina se uloží natrvalo do výchozího rozvrhu{" "}
              <strong>týdne {week.cycleWeek}</strong> (opakuje se každý{" "}
              {week.cycleWeek}-týden).
              {ov &&
                " Pro tento týden ale stále platí uložená změna – vraťte ji tlačítkem „Vrátit běžný stav“."}
            </p>
          )}

          {(mode === "default" || mode === "changed" || mode === "new") && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Předmět" htmlFor="tt-subject" required>
                <Select
                  id="tt-subject"
                  value={subjectCode}
                  onChange={(e) => onSubject(e.target.value)}
                >
                  <option value="">Vyberte předmět…</option>
                  {catalog.subjects.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} – {s.name}
                    </option>
                  ))}
                  {subjectCode &&
                    !catalog.subjects.some((s) => s.code === subjectCode) && (
                      <option value={subjectCode}>{subjectCode}</option>
                    )}
                </Select>
              </Field>
              <Field
                label="Učitel"
                htmlFor="tt-teacher"
                hint="Vyberte nebo napište jméno."
              >
                <Input
                  id="tt-teacher"
                  list="tt-teachers"
                  {...register("teacher")}
                />
              </Field>
              <Field label="Místnost" htmlFor="tt-room">
                <Input
                  id="tt-room"
                  placeholder="např. S113"
                  {...register("room")}
                />
              </Field>
              {mode !== "default" && (
                <Field
                  label="Poznámka"
                  htmlFor="tt-note"
                  hint="Nepovinné, uvidí ji studenti v detailu."
                >
                  <Input id="tt-note" {...register("note")} />
                </Field>
              )}
            </div>
          )}

          {mode === "event" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Název akce" htmlFor="tt-title" required>
                <Input id="tt-title" {...register("title")} />
              </Field>
              <Field label="Zkratka v rozvrhu" htmlFor="tt-ecode">
                <Input
                  id="tt-ecode"
                  maxLength={10}
                  {...register("event_code")}
                />
              </Field>
              <Field label="Učitel / doprovod" htmlFor="tt-eteacher">
                <Input
                  id="tt-eteacher"
                  list="tt-teachers"
                  {...register("teacher")}
                />
              </Field>
              <Field label="Místnost / místo" htmlFor="tt-eroom">
                <Input id="tt-eroom" {...register("room")} />
              </Field>
              <Field
                label="Akce trvá do hodiny"
                htmlFor="tt-to"
                hint="Navazující hodiny se spojí do jedné karty."
              >
                <Select id="tt-to" {...register("lesson_to")}>
                  {week.lessons
                    .filter((l) => l.lesson_number >= cell.lesson)
                    .map((l) => (
                      <option key={l.lesson_number} value={l.lesson_number}>
                        {l.lesson_number}. hodina ({formatTime(l.end_time)})
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Poznámka" htmlFor="tt-enote">
                <Input id="tt-enote" {...register("note")} />
              </Field>
            </div>
          )}

          {mode === "cancelled" && (
            <div className="space-y-4">
              <p className="rounded-2xl bg-rose px-4 py-3 text-sm text-rose-ink">
                Hodina{" "}
                <strong>{cell.merged ? cell.name : base?.subject_name}</strong>{" "}
                v tomto týdnu odpadá. Výchozí rozvrh zůstane beze změny.
              </p>
              <div>
                <p
                  className="mb-1.5 text-sm font-medium text-ink"
                  id="tt-accent-label"
                >
                  Ohraničení v rozvrhu
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="tt-accent-label"
                  className="grid grid-cols-2 gap-2"
                >
                  {(
                    [
                      {
                        key: "red",
                        label: "Červeně šrafované",
                        hint: "Běžné odpadnutí",
                        color: "#db2d2d",
                      },
                      {
                        key: "green",
                        label: "Zeleně šrafované",
                        hint: "Např. kvůli akci",
                        color: "#4f9a12",
                      },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      role="radio"
                      aria-checked={accent === o.key}
                      onClick={() => setAccent(o.key)}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors",
                        accent === o.key
                          ? "border-primary bg-light-blue/40"
                          : "border-line hover:border-line-strong",
                      )}
                    >
                      <span
                        className="relative grid h-11 w-14 shrink-0 place-items-center rounded-lg border-2 border-dashed bg-card"
                        style={{ borderColor: o.color }}
                        aria-hidden
                      >
                        <span
                          className="absolute top-1/2 -left-0.5 grid h-5 w-4 -translate-y-1/2 place-items-center rounded-r text-[10px] font-extrabold text-white"
                          style={{ background: o.color }}
                        >
                          O
                        </span>
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">
                          {o.label}
                        </span>
                        <span className="block text-xs text-muted">
                          {o.hint}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Odpadá do hodiny"
                  htmlFor="tt-cto"
                  hint="Např. od 3. do 6. hodiny – zruší všechny hodiny v rozsahu."
                >
                  <Select id="tt-cto" {...register("lesson_to")}>
                    {week.lessons
                      .filter((l) => l.lesson_number >= cell.lesson)
                      .map((l) => (
                        <option key={l.lesson_number} value={l.lesson_number}>
                          {l.lesson_number === cell.lesson
                            ? `jen ${l.lesson_number}. hodina`
                            : `do ${l.lesson_number}. hodiny (${formatTime(l.end_time)})`}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field
                  label="Poznámka"
                  htmlFor="tt-cnote"
                  hint="Např. důvod (nemoc, exkurze…)."
                >
                  <Input id="tt-cnote" {...register("note")} />
                </Field>
              </div>
            </div>
          )}

          <datalist id="tt-teachers">
            {teacherList.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>

          {error && (
            <p
              className="rounded-2xl bg-rose px-4 py-3 text-sm text-rose-ink"
              role="alert"
            >
              {error}
            </p>
          )}

          <DialogFooter className="sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row">
              {ov && (
                <Button
                  variant="outline"
                  loading={pending}
                  onClick={async () => {
                    const res = await run(() =>
                      clearOverride({
                        week_start: week.monday,
                        day_of_week: target.row.day,
                        lesson_number: cell.lesson,
                        study_group: ov.study_group,
                        every: cell.merged,
                      }),
                    );
                    if (res.ok) onClose();
                  }}
                >
                  <RotateCcw /> Vrátit běžný stav
                </Button>
              )}
              {mode === "default" && base && (
                <Button
                  variant="danger-soft"
                  loading={pending}
                  onClick={async () => {
                    const res = await run(() =>
                      deleteSlot({
                        cycle_week: week.cycleWeek,
                        day_of_week: target.row.day,
                        lesson_number: cell.lesson,
                        study_group: base.study_group,
                      }),
                    );
                    if (res.ok) {
                      reset();
                      onClose();
                    }
                  }}
                >
                  <Trash2 /> Smazat výchozí hodinu
                  {base.study_group && base.study_group !== "all"
                    ? ` ${base.study_group}`
                    : ""}
                </Button>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="ghost" onClick={onClose}>
                Zavřít
              </Button>
              <Button type="submit" loading={pending}>
                {mode === "default"
                  ? "Uložit jako výchozí"
                  : "Uložit pro tento týden"}
              </Button>
            </div>
          </DialogFooter>
        </form>
        {canAdd &&
          cell.code &&
          !["empty", "event", "cancelled"].includes(cell.status) && (
            <AddButtons
              links={addLinks(
                cell,
                target.row,
                week,
                `/admin/rozvrh?tyden=${week.monday}`,
              )}
              className="mt-5 border-t border-line pt-5"
            />
          )}
        {variantsFor(cell.code).length > 0 &&
          !["empty", "event", "cancelled"].includes(cell.status) && (
            <VariantSection
              key={`var-${key}-${group}`}
              cell={cell}
              row={target.row}
              week={week}
              group={group}
              variants={variants}
              onDone={onClose}
            />
          )}
        {cell.status !== "empty" && (
          <LessonNoteSection
            key={`${key}-${group}`}
            date={target.row.date}
            cell={cell}
            group={group}
            existing={
              notes.find(
                (n) =>
                  n.date === target.row.date &&
                  n.lesson_number === cell.lesson &&
                  n.study_group === group,
              ) ??
              noteFor(notes, target.row.date, { lesson: cell.lesson, group })
            }
            materials={materials}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface DayValues {
  kind: "holiday" | "event";
  title: string;
  room: string;
  teacher: string;
}

function DayDialog({
  row,
  onClose,
  teachers,
}: {
  row: DayRow | null;
  onClose: () => void;
  teachers: string[];
}) {
  const { pending, run } = useAction();
  const [confirmDialog, ask] = useConfirm();
  const o = row?.dayOverride?.source === "timetable" ? row.dayOverride : null;
  const { register, handleSubmit, watch } = useForm<DayValues>({
    values: {
      kind: o?.kind ?? "holiday",
      title: o?.title ?? "",
      room: o?.room ?? "",
      teacher: o?.teacher ?? "",
    },
  });
  if (!row) return null;
  const kind = watch("kind");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Celý den"
        description={`${WEEKDAYS[row.day - 1]} ${formatDate(row.date)} – volno, svátek nebo celodenní akce`}
      >
        {row.dayOverride?.source === "calendar" && (
          <p className="mb-4 rounded-2xl bg-lavender px-4 py-3 text-sm text-lavender-ink">
            Tento den je volný podle kalendáře akcí („{row.dayOverride.title}“).
            Upravit ho lze v sekci{" "}
            <Link href="/admin/akce" className="font-semibold underline">
              Akce a volné dny
            </Link>
            .
          </p>
        )}
        <form
          className="space-y-5"
          noValidate
          onSubmit={handleSubmit(async (v) => {
            const res = await run(() =>
              saveDayOverride({ date: row.date, ...v }),
            );
            if (res.ok) onClose();
          })}
        >
          <Field label="Typ celého dne" htmlFor="d-kind">
            <Select id="d-kind" {...register("kind")}>
              <option value="holiday">Volno / svátek (fialově)</option>
              <option value="event">Akce (zeleně)</option>
            </Select>
          </Field>
          <Field label="Text dne" htmlFor="d-title" required>
            <Input
              id="d-title"
              placeholder={
                kind === "event"
                  ? "např. Exkurze – Technické muzeum"
                  : "např. Státní svátek"
              }
              {...register("title")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Místo / učebna" htmlFor="d-room">
              <Input id="d-room" {...register("room")} />
            </Field>
            <Field label="Učitel / doprovod" htmlFor="d-teacher">
              <Input
                id="d-teacher"
                list="d-teachers"
                {...register("teacher")}
              />
            </Field>
            <datalist id="d-teachers">
              {teachers.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
          <DialogFooter className="sm:justify-between">
            {o ? (
              <Button
                variant="danger-soft"
                onClick={() =>
                  ask({
                    title: "Smazat celodenní záznam?",
                    description: `„${o.title}“ zmizí a den se zobrazí podle běžného rozvrhu.`,
                    confirmLabel: "Smazat",
                    onConfirm: async () => {
                      const res = await run(() => deleteDayOverride(row.date));
                      if (res.ok) onClose();
                    },
                  })
                }
              >
                <CalendarOff /> Smazat celodenní záznam
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="ghost" onClick={onClose}>
                Zavřít
              </Button>
              <Button type="submit" loading={pending}>
                Uložit
              </Button>
            </div>
          </DialogFooter>
        </form>
        {confirmDialog}
      </DialogContent>
    </Dialog>
  );
}

export function TimetableEditor({
  week,
  catalog,
  allLessons,
  groupParam,
  notes,
  materials,
  marks,
  canAdd,
  variants,
}: {
  /** Varianty hodin (ČJ-L / ČJ-M) – stálé a výjimky v týdnu */
  variants: LessonVariant[];
  /** Testy a úkoly v týdnu (odznaky T / U) */
  marks: TimetableMark[];
  /** Administrátor: tlačítka „Přidat úkol / test“ v úpravě hodiny */
  canAdd: boolean;
  week: TimetableWeek;
  catalog: { subjects: TimetableSubject[]; teachers: TimetableTeacher[] };
  allLessons: boolean;
  /** `&skupina=…` – zachová zvolenou skupinu při přepnutí rozsahu hodin */
  groupParam: string;
  notes: LessonNote[];
  materials: NoteMaterial[];
}) {
  const [cellTarget, setCellTarget] = React.useState<{
    cell: Cell;
    row: DayRow;
  } | null>(null);
  const [dayTarget, setDayTarget] = React.useState<DayRow | null>(null);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Klikněte na hodinu pro úpravu (u rozdělené hodiny na část skupiny), na
          den vlevo pro volno nebo celodenní akci.
        </p>
        <Button
          asChild
          variant={allLessons ? "secondary" : "outline"}
          size="sm"
        >
          <Link
            href={`/admin/rozvrh?tyden=${week.monday}${groupParam}${allLessons ? "" : "&vse=1"}`}
            scroll={false}
          >
            {allLessons
              ? "Zobrazit jen používané hodiny"
              : "Zobrazit 0.–15. hodinu"}
          </Link>
        </Button>
      </div>
      <TimetableGrid
        week={week}
        notes={notes}
        marks={marks}
        editable
        onCellClick={(cell, row) => setCellTarget({ cell, row })}
        onDayClick={(row) => setDayTarget(row)}
      />
      <CellDialog
        target={cellTarget}
        week={week}
        catalog={catalog}
        notes={notes}
        materials={materials}
        canAdd={canAdd}
        variants={variants}
        onClose={() => setCellTarget(null)}
      />
      <DayDialog
        row={dayTarget}
        onClose={() => setDayTarget(null)}
        teachers={catalog.teachers.map((t) => t.name)}
      />
    </>
  );
}
