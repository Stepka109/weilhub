"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form-controls";
import { GradeChip } from "@/components/grades/grade-chip";
import {
  CALC_MARKS,
  finalGradeLimit,
  formatAverage,
  marksNeeded,
  requiredMark,
  weightedAverage,
  type CalcMark,
} from "@/lib/grades";
import { cn } from "@/lib/utils";

export interface CalcSubject {
  id: string;
  name: string;
  marks: CalcMark[];
}

const WEIGHTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const FINAL_GRADES = [1, 2, 3, 4];
/** Známky, které se v přehledu „kolik jich potřebuju“ nabízejí */
const PLAN_MARKS = ["1", "1-", "2", "2-", "3", "3-", "4"];
const GRADE_WORD: Record<string, string> = {
  "1": "jednička",
  "1-": "jednička s mínusem",
  "2": "dvojka",
  "2-": "dvojka s mínusem",
  "3": "trojka",
  "3-": "trojka s mínusem",
  "4": "čtyřka",
};

/** Výsledná známka podle průměru (do 1,50 = 1 …) */
function gradeFor(avg: number | null): number | null {
  if (avg === null) return null;
  return Math.min(5, Math.max(1, Math.ceil(avg - 0.5 - 1e-9)));
}

/** Nejčastější váha známek předmětu – výchozí pro novou známku. */
function usualWeight(marks: CalcMark[]): number {
  const count = new Map<number, number>();
  for (const m of marks) {
    const w = m.weight && m.weight > 0 ? m.weight : 1;
    count.set(w, (count.get(w) ?? 0) + 1);
  }
  let best = 1;
  for (const [w, n] of count) if (n > (count.get(best) ?? 0)) best = w;
  return best;
}

/**
 * Kalkulačka známek: „co kdybych dostal…“ a „co potřebuju na průměr…“.
 * Počítá se jen v prohlížeči z vlastních známek, nic se neukládá.
 */
export function GradeCalculator({ subjects }: { subjects: CalcSubject[] }) {
  const [subjectId, setSubjectId] = React.useState(subjects[0]?.id ?? "");
  const subject = subjects.find((s) => s.id === subjectId) ?? subjects[0];
  const defaultWeight = subject ? usualWeight(subject.marks) : 1;
  const [extra, setExtra] = React.useState<CalcMark[]>([]);
  const [newMark, setNewMark] = React.useState("1");
  const [newWeight, setNewWeight] = React.useState(defaultWeight);
  const [goal, setGoal] = React.useState(1);
  const [targetWeight, setTargetWeight] = React.useState(defaultWeight);

  if (!subject) return null;

  const changeSubject = (id: string) => {
    const next = subjects.find((s) => s.id === id);
    const w = next ? usualWeight(next.marks) : 1;
    setSubjectId(id);
    setExtra([]);
    setNewWeight(w);
    setTargetWeight(w);
  };

  const now = weightedAverage(subject.marks);
  const after = weightedAverage([...subject.marks, ...extra]);
  const diff = now !== null && after !== null ? after - now : 0;
  const base = [...subject.marks, ...extra];
  const target = finalGradeLimit(goal);
  const need = requiredMark(base, target, targetWeight);
  const baseAvg = weightedAverage(base);
  const already = baseAvg !== null && baseAvg <= target + 1e-9;
  // Kolik známek s vybranou vahou je potřeba (jen ty, kterými se cíl dá splnit)
  const plan = PLAN_MARKS.map((mark) => {
    const n = marksNeeded(base, target, mark, targetWeight);
    const avg =
      n && n > 0
        ? weightedAverage([
            ...base,
            ...Array.from({ length: n }, () => ({ mark, weight: targetWeight })),
          ])
        : null;
    return { mark, n, avg };
  }).filter((p) => p.n !== null && p.n > 0);

  return (
    <div className="space-y-4">
      <Field label="Předmět" htmlFor="calc-subject">
        <Select
          id="calc-subject"
          value={subject.id}
          onChange={(e) => changeSubject(e.target.value)}
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>

      {/* Průměr teď a po přidaných známkách */}
      <section className="rounded-card border border-line bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <p className="text-sm text-muted">Průměr teď</p>
            <p className="font-display text-3xl font-bold text-ink tabular-nums">
              {formatAverage(now)}
            </p>
          </div>
          {extra.length > 0 && (
            <div>
              <p className="text-sm text-muted">Po nových známkách</p>
              <p className="flex items-center gap-2 font-display text-3xl font-bold text-ink tabular-nums">
                {formatAverage(after)}
                {Math.abs(diff) >= 0.005 && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-sm font-semibold",
                      diff < 0
                        ? "bg-[#d5f5e3] text-[#0d6b3f]"
                        : "bg-[#ffd9df] text-[#b42343]",
                    )}
                  >
                    {diff < 0 ? (
                      <ArrowDown className="size-3.5" aria-hidden />
                    ) : (
                      <ArrowUp className="size-3.5" aria-hidden />
                    )}
                    {formatAverage(Math.abs(diff))}
                    <span className="sr-only">
                      {diff < 0 ? "lepší" : "horší"}
                    </span>
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        <h3 className="mt-5 font-semibold text-ink">Co když dostanu…</h3>
        {extra.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Přidané známky">
            {extra.map((m, i) => (
              <li
                key={i}
                className="flex items-center gap-2 rounded-xl border border-line bg-bg py-1 pr-1 pl-1"
              >
                <GradeChip mark={m.mark} weight={m.weight} size="sm" />
                <span className="text-xs text-muted">váha {m.weight}</span>
                <button
                  type="button"
                  className="grid size-7 place-items-center rounded-lg text-muted hover:bg-card hover:text-ink"
                  onClick={() => setExtra(extra.filter((_, j) => j !== i))}
                  aria-label={`Odebrat známku ${m.mark}`}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Známka" htmlFor="calc-mark" className="w-24">
            <Select
              id="calc-mark"
              value={newMark}
              onChange={(e) => setNewMark(e.target.value)}
            >
              {CALC_MARKS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Váha" htmlFor="calc-weight" className="w-24">
            <Select
              id="calc-weight"
              value={newWeight}
              onChange={(e) => setNewWeight(Number(e.target.value))}
            >
              {WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            onClick={() =>
              setExtra([...extra, { mark: newMark, weight: newWeight }])
            }
          >
            <Plus aria-hidden /> Přidat
          </Button>
          {extra.length > 0 && (
            <Button variant="ghost" onClick={() => setExtra([])}>
              Vymazat
            </Button>
          )}
        </div>
      </section>

      {/* Co potřebuju na vysvědčení */}
      <section className="rounded-card border border-line bg-card p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-semibold text-ink">
          <Target className="size-[18px] text-muted" aria-hidden />
          Co potřebuju na vysvědčení
        </h3>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Chci dostat" htmlFor="calc-goal" className="w-44">
            <Select
              id="calc-goal"
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
            >
              {FINAL_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g} (průměr do {formatAverage(finalGradeLimit(g))})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Váha známek" htmlFor="calc-tweight" className="w-28">
            <Select
              id="calc-tweight"
              value={targetWeight}
              onChange={(e) => setTargetWeight(Number(e.target.value))}
            >
              {WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div aria-live="polite" className="mt-4">
          {already ? (
            <div className="rounded-2xl bg-[#d5f5e3] px-4 py-3 text-[#0d6b3f] dark:bg-[#0d6b3f]/25 dark:text-[#8ee0b5]">
              <p className="font-semibold">
                Na {goal} to teď máš (průměr {formatAverage(baseAvg)}).
              </p>
              <p className="mt-0.5 text-sm">
                {need === "any"
                  ? "Udržíš to s jakoukoli další známkou s vahou " + targetWeight + "."
                  : need === "impossible"
                    ? ""
                    : `Další známka s vahou ${targetWeight} nesmí být horší než ${need}.`}
              </p>
            </div>
          ) : plan.length === 0 ? (
            <p className="rounded-2xl bg-[#ffd9df] px-4 py-3 text-[#b42343] dark:bg-[#b42343]/25 dark:text-[#f5a3b3]">
              Na {goal} to se známkami s vahou {targetWeight} už nedáš ani
              samými jedničkami. Zkus vyšší váhu.
            </p>
          ) : (
            <>
              <p className="text-sm text-slate-ink">
                {baseAvg === null ? (
                  <>Zatím nemáš žádné známky.</>
                ) : (
                  <>
                    Teď máš průměr <strong>{formatAverage(baseAvg)}</strong> (na{" "}
                    {gradeFor(baseAvg)}).
                  </>
                )}{" "}
                Na{" "}
                <strong>{goal}</strong> potřebuješ s vahou {targetWeight}:
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {plan.map((p, i) => (
                  <li
                    key={p.mark}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border px-3 py-2.5",
                      i === 0 ? "border-ink/20 bg-bg" : "border-line bg-bg/60",
                    )}
                  >
                    <span className="min-w-12 font-display text-2xl font-bold text-ink tabular-nums">
                      {p.n}×
                    </span>
                    <GradeChip mark={p.mark} weight={targetWeight} size="md" />
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold text-ink">
                        {GRADE_WORD[p.mark]}
                      </span>
                      <span className="block text-muted">
                        průměr pak {formatAverage(p.avg)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                Počet znamená, kolik takových známek za sebou bys musel dostat
                (žádná horší mezi nimi).
              </p>
            </>
          )}
        </div>
        {extra.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            Počítá i se známkami přidanými nahoře.
          </p>
        )}
      </section>

      <p className="text-xs text-muted">
        Počítá se vážený průměr jako v Bakalářích (2- = 2,5). Body a slovní
        hodnocení se nepočítají. Známka na vysvědčení podle průměru: do 1,50 = 1, do 2,50 = 2 atd. – konečné rozhodnutí je na vyučujícím. Nic se neukládá.
      </p>
    </div>
  );
}
