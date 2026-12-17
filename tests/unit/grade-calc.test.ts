import { describe, expect, it } from "vitest";
import { finalGradeLimit, formatAverage, markValue, marksNeeded, requiredMark, weightedAverage } from "@/lib/grades";

describe("kalkulačka známek", () => {
  it("hodnota známky: mínus = o půl hůř, body a N se nepočítají", () => {
    expect(markValue("1")).toBe(1);
    expect(markValue("2-")).toBe(2.5);
    expect(markValue("5")).toBe(5);
    expect(markValue("N")).toBeNull();
    expect(markValue("8/10")).toBeNull();
  });

  it("vážený průměr jako v Bakalářích", () => {
    const marks = [{ mark: "1", weight: 2 }, { mark: "3", weight: 1 }, { mark: "N", weight: 5 }];
    expect(weightedAverage(marks)).toBeCloseTo(5 / 3);
    expect(formatAverage(weightedAverage(marks))).toBe("1,67");
    expect(weightedAverage([{ mark: "2", weight: null }, { mark: "4", weight: null }])).toBe(3);
    expect(weightedAverage([])).toBeNull();
  });

  it("jakou známku potřebuju na cílový průměr", () => {
    const marks = [{ mark: "2", weight: 1 }, { mark: "3", weight: 1 }]; // 2,5
    expect(requiredMark(marks, 2, 2)).toBe("1-"); // (5 + 1,5·2) / 4 = 2,0
    expect(requiredMark(marks, 3, 1)).toBe("4");
    expect(requiredMark(marks, 1.5, 1)).toBe("impossible");
    expect(requiredMark([{ mark: "1", weight: 5 }], 3, 1)).toBe("any");
  });
});


describe("marksNeeded – kolik známek na vysvědčení", () => {
  const marks = [
    { mark: "3", weight: 5 },
    { mark: "4", weight: 5 },
  ]; // průměr 3,5
  it("počítá počet jedniček / dvojek", () => {
    // chci 2 (≤ 2,5): s váhou 5 → (35 + 5n)/(10 + 5n) ≤ 2,5 → n ≥ 1,33 → 2
    expect(marksNeeded(marks, finalGradeLimit(2), "1", 5)).toBe(2);
    // dvojkami: (35 + 10n)/(10 + 5n) ≤ 2,5 → 35 + 10n ≤ 25 + 12,5n → n ≥ 4
    expect(marksNeeded(marks, finalGradeLimit(2), "2", 5)).toBe(4);
  });
  it("horší známkou než cíl to nejde", () => expect(marksNeeded(marks, finalGradeLimit(2), "3", 5)).toBeNull());
  it("už teď stačí → 0", () => expect(marksNeeded(marks, finalGradeLimit(4), "1", 1)).toBe(0));
  it("bez známek stačí jedna", () => expect(marksNeeded([], finalGradeLimit(1), "1", 3)).toBe(1));
});
