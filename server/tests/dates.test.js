const { parseDay, addMonths, membershipEnd, effectiveStatus } = require("../utils/dates");

describe("parseDay", () => {
  test("no value means today at local midnight", () => {
    const d = parseDay();
    const n = new Date();
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([n.getFullYear(), n.getMonth(), n.getDate(), 0]);
  });
  test("YYYY-MM-DD becomes local midnight of that day", () => {
    const d = parseDay("2026-09-21");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 8, 21, 0]);
  });
  test("garbage is null", () => {
    expect(parseDay("not a date")).toBeNull();
  });
});

describe("addMonths", () => {
  test("31 Jan + 1 month clamps to 28 Feb", () => {
    const d = addMonths(new Date(2027, 0, 31), 1);
    expect([d.getMonth(), d.getDate()]).toEqual([1, 28]);
  });
  test("31 Jan + 1 month clamps to 29 Feb in a leap year", () => {
    const d = addMonths(new Date(2028, 0, 31), 1);
    expect([d.getMonth(), d.getDate()]).toEqual([1, 29]);
  });
  test("rolls over the year", () => {
    const d = addMonths(new Date(2026, 10, 15), 3);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 1, 15]);
  });
  test("does not mutate its input", () => {
    const start = new Date(2026, 0, 31);
    addMonths(start, 1);
    expect(start.getMonth()).toBe(0);
  });
});

describe("membershipEnd", () => {
  test("1 Sep + 6 months ends 28 Feb at 23:59:59.999", () => {
    const e = membershipEnd(new Date(2026, 8, 1), 6);
    expect([e.getFullYear(), e.getMonth(), e.getDate(), e.getHours(), e.getMinutes(), e.getSeconds(), e.getMilliseconds()]).toEqual([2027, 1, 28, 23, 59, 59, 999]);
  });
  test("a 1 month plan from the 1st ends on the last day of that month", () => {
    const e = membershipEnd(new Date(2026, 9, 1), 1);
    expect([e.getMonth(), e.getDate()]).toEqual([9, 31]);
  });
  test("a 12 month plan ends the day before the anniversary", () => {
    const e = membershipEnd(new Date(2026, 9, 14), 12);
    expect([e.getFullYear(), e.getMonth(), e.getDate()]).toEqual([2027, 9, 13]);
  });
});

describe("effectiveStatus", () => {
  const now = new Date(2026, 9, 14, 12);
  const day = 86400000;
  test("running membership is Active", () => {
    expect(effectiveStatus({ status: "Active", startDate: new Date(+now - 5 * day), endDate: new Date(+now + 5 * day) }, now)).toBe("Active");
  });
  test("ended membership is Expired", () => {
    expect(effectiveStatus({ status: "Active", startDate: new Date(+now - 40 * day), endDate: new Date(+now - day) }, now)).toBe("Expired");
  });
  test("future membership is Upcoming", () => {
    expect(effectiveStatus({ status: "Active", startDate: new Date(+now + day), endDate: new Date(+now + 31 * day) }, now)).toBe("Upcoming");
  });
  test("Frozen wins over the dates", () => {
    expect(effectiveStatus({ status: "Frozen", startDate: new Date(+now - 40 * day), endDate: new Date(+now - day) }, now)).toBe("Frozen");
  });
});
