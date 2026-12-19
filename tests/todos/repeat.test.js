import { describe, expect, it } from "vitest";
import {
  advance,
  parseRepeat,
} from "../../Library/allie-wake-up/Todos/src/repeat.ts";

describe("repeat phrases", () => {
  it.each([
    ["every day", { rule: "FREQ=DAILY;INTERVAL=1" }],
    ["Every 2 weeks", { rule: "FREQ=WEEKLY;INTERVAL=2" }],
    ["every month", { rule: "FREQ=MONTHLY;INTERVAL=1" }],
    ["every year", { rule: "FREQ=YEARLY;INTERVAL=1" }],
    ["every week on Mon, Thu", { rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TH" }],
    ["every week on tuesday", { rule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=TU" }],
    [
      "every month on the 15th",
      { rule: "FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=15" },
    ],
    [
      "every month on the last Fri",
      { rule: "FREQ=MONTHLY;INTERVAL=1;BYDAY=-1FR" },
    ],
    [
      "every week until 2027-03-01",
      { rule: "FREQ=WEEKLY;INTERVAL=1", until: "2027-03-01" },
    ],
    ["every day for 10 times", { rule: "FREQ=DAILY;INTERVAL=1", count: 10 }],
  ])("reads %j", (phrase, repeat) => {
    expect(parseRepeat(phrase)).toEqual(repeat);
  });

  it.each([
    "",
    "weekly",
    "every 0 days",
    "every day for 0 times",
    "every day on Mon",
    "every week on Funday",
    "every week on the 15th",
    "every month on the 32nd",
    "every month on the 5th Fri",
    "custom",
  ])("refuses %j", (phrase) => {
    expect(parseRepeat(phrase)).toBeNull();
  });
});

describe("the next date", () => {
  it.each([
    // [due, phrase, today, next due]
    ["2027-01-01", "every week", "2027-01-10", "2027-01-15"],
    ["2027-01-01", "every week", "2027-01-08", "2027-01-15"],
    ["2027-01-15", "every week", "2027-01-13", "2027-01-22"],
    ["2027-01-01T09:00", "every week", "2027-01-10", "2027-01-15T09:00"],
    ["2027-03-13T02:30", "every day", "2027-03-13", "2027-03-14T02:30"],
    ["2027-01-01", "every 2 weeks", "2027-01-10", "2027-01-15"],
    ["2027-01-31", "every month", "2027-01-31", "2027-03-31"],
    ["2028-02-29", "every year", "2028-02-29", "2032-02-29"],
    ["2027-01-04", "every week on Mon, Thu", "2027-01-04", "2027-01-07"],
    ["2027-01-29", "every month on the last Fri", "2027-01-29", "2027-02-26"],
    ["2027-01-05", "every month on the 15th", "2027-01-05", "2027-01-15"],
    ["2020-01-01", "every day", "2027-01-10", "2027-01-11"],
  ])("from %s, %s, done %s, is %s", (due, phrase, today, next) => {
    expect(advance(due, phrase, today)).toEqual({ due: next, repeat: phrase });
  });

  it("ends after the until date", () => {
    const phrase = "every week until 2027-01-15";
    expect(advance("2027-01-08", phrase, "2027-01-08").due).toBe("2027-01-15");
    expect(advance("2027-01-15", phrase, "2027-01-15")).toBeNull();
  });

  it("uses up a count, skipped dates included", () => {
    expect(
      advance("2027-01-01", "every week for 3 times", "2027-01-01"),
    ).toEqual({ due: "2027-01-08", repeat: "every week for 2 times" });
    expect(
      advance("2027-01-01", "every week for 3 times", "2027-01-10"),
    ).toEqual({ due: "2027-01-15", repeat: "every week for 1 time" });
    expect(
      advance("2027-01-01", "every week for 3 times", "2027-01-20"),
    ).toBeNull();
    expect(
      advance("2027-01-15", "every week for 1 time", "2027-01-15"),
    ).toBeNull();
  });

  it("keeps the time of day while using up a count", () => {
    expect(
      advance("2027-01-01T09:00", "every week for 3 times", "2027-01-01"),
    ).toEqual({
      due: "2027-01-08T09:00",
      repeat: "every week for 2 times",
    });
  });

  it("throws rather than ending a series that has no end", () => {
    expect(() =>
      advance("2027-06-01", "every 5 months on the 31st", "2027-06-01"),
    ).toThrow();
  });

  it("rejects an until date that doesn't exist", () => {
    expect(parseRepeat("every week until 2027-02-30")).toBeNull();
  });

  it("throws on a phrase it doesn't understand", () => {
    expect(() => advance("2027-01-01", "weekly", "2027-01-01")).toThrow(
      /Unsupported repeat/,
    );
  });
});
