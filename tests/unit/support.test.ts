import { describe, expect, it } from "vitest";
import { czechIban, spdPayment, supportInfo } from "@/lib/support";

describe("Podpora projektu", () => {
  it("dopočítá IBAN z českého čísla účtu", () => {
    expect(czechIban("19-2000145399/0800")).toBe("CZ6508000000192000145399");
    expect(czechIban("2000145399 / 0800")).toBe(czechIban("000000-2000145399/0800"));
    expect(czechIban("nesmysl")).toBeNull();
  });

  it("QR Platba bez diakritiky a hvězdiček", () => {
    expect(spdPayment({ iban: "CZ6508000000192000145399", message: "Podpora *WeilHub* – díky", recipient: "Štěpán" })).toBe(
      "SPD*1.0*ACC:CZ6508000000192000145399*CC:CZK*MSG:Podpora WeilHub – diky*RN:Stepan",
    );
  });

  it("bez účtu nic neukáže", () => {
    expect(supportInfo({})).toBeNull();
    expect(supportInfo({ PODPORA_UCET: "19-2000145399/0800" })?.message).toBe("Podpora WeilHub");
  });
});
