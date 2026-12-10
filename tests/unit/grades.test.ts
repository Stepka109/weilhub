import { describe, expect, it } from "vitest";
import { gradeTone, newGradeIds, parseMarks } from "@/lib/grades";

describe("známky", () => {
  it("převede odpověď Bakalářů na předměty a známky", () => {
    const { subjects, grades } = parseMarks({
      Subjects: [
        {
          Subject: { Id: " 12 ", Abbrev: "M", Name: "Matematika" },
          AverageText: "1,50",
          Marks: [
            { Id: "a1", MarkText: "1-", Caption: "Písemka  zlomky", Weight: 3, MarkDate: "2026-12-07T00:00:00+01:00" },
            { Id: "a2", MarkText: "", IsPoints: true, PointsText: "8", MaxPoints: 10, MarkDate: null, EditDate: "2026-12-08T10:00:00+01:00" },
            { Id: null, MarkText: "5" },
          ],
        },
        { Subject: null, Marks: [{ Id: "x", MarkText: "1" }] },
      ],
    });
    expect(subjects).toEqual([{ subject_id: "12", abbr: "M", name: "Matematika", average: "1,50", position: 0 }]);
    expect(grades).toHaveLength(2);
    expect(grades[0]).toMatchObject({ id: "a1", mark_text: "1-", caption: "Písemka zlomky", weight: 3, mark_date: "2026-12-07" });
    expect(grades[1]).toMatchObject({ id: "a2", mark_text: "8", points: "8/10", mark_date: "2026-12-08" });
  });

  it("barvy a nové známky", () => {
    expect(gradeTone("1-")).toBe("1");
    expect(gradeTone("5")).toBe("5");
    expect(gradeTone("N")).toBe("other");
    const incoming = [
      { id: "a", subject_id: "1", mark_text: "1", caption: "", theme: "", weight: 1, points: "", mark_date: null },
      { id: "b", subject_id: "1", mark_text: "2", caption: "", theme: "", weight: 1, points: "", mark_date: null },
    ];
    expect(newGradeIds(new Set(["a"]), incoming, false)).toEqual(["b"]);
    expect(newGradeIds(new Set(), incoming, true)).toEqual([]);
  });
});

describe("šifrování tokenu", () => {
  it("zašifruje a rozšifruje; jiný klíč token nepřečte", async () => {
    const { randomBytes } = await import("node:crypto");
    process.env.BAKALARI_TOKEN_KEY = randomBytes(32).toString("base64");
    const { encryptToken, decryptToken } = await import("@/lib/token-crypto");
    const enc = encryptToken("refresh-token-123");
    expect(enc).not.toContain("refresh-token-123");
    expect(decryptToken(enc)).toBe("refresh-token-123");
    process.env.BAKALARI_TOKEN_KEY = randomBytes(32).toString("base64");
    expect(() => decryptToken(enc)).toThrow();
    delete process.env.BAKALARI_TOKEN_KEY;
  });
});
