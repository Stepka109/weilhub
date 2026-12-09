import { describe, expect, it } from "vitest";
import { supportInfo } from "@/lib/support";

describe("Podpora projektu", () => {
  it("bez účtu nic neukáže, jinak číslo účtu", () => {
    expect(supportInfo({})).toBeNull();
    expect(supportInfo({ PODPORA_UCET: " 123456789/0800 " })).toEqual({ account: "123456789/0800", recipient: "", message: "", text: "" });
  });
});
