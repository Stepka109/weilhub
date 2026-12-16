"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form-controls";
import { GradeChip } from "@/components/grades/grade-chip";
import {
  CALC_MARKS,
  formatAverage,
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
const TARGETS = [1.5, 2, 2.5, 3, 3.5, 4, 4.5];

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
  const [target, setTarget] = React.useState(2);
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
  const need = requiredMark(base, target, targetWeight);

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

      {/* Jakou známku potřebuju */}
      <section className="rounded-card border border-line bg-card p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-semibold text-ink">
          <Target className="size-[18px] text-muted" aria-hidden />
          Co potřebuju na průměr
        </h3>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Chci průměr nejvýš" htmlFor="calc-target" className="w-40">
            <Select
              id="calc-target"
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
            >
              {TARGETS.map((t) => (
                <option key={t} value={t}>
                  {formatAverage(t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Váha testu" htmlFor="calc-tweight" className="w-24">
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
        <p
          className="mt-4 flex items-center gap-3 rounded-2xl bg-bg px-4 py-3 text-ink"
          aria-live="polite"
        >
          {need === "any" ? (
            <>Průměr {formatAverage(target)} udržíš s jakoukoli známkou.</>
          ) : need === "impossible" ? (
            <>
              Na průměr {formatAverage(target)} jedna známka s vahou{" "}
              {targetWeight} nestačí ani jako jednička.
            </>
          ) : (
            <>
              <GradeChip mark={need} size="md" />
              <span>
                Potřebuješ <strong>{need}</strong> nebo lepší (váha{" "}
                {targetWeight}).
              </span>
            </>
          )}
        </p>
        {extra.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            Počítá i se známkami přidanými nahoře.
          </p>
        )}
      </section>

      <p className="text-xs text-muted">
        Počítá se vážený průměr jako v Bakalářích (2- = 2,5). Body a slovní
        hodnocení se nepočítají. Nic se neukládá.
      </p>
    </div>
  );
}
