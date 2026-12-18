import { describe, expect, it } from "vitest";
import {
  archivable,
  complete,
  hasValues,
  inverse,
  liveLink,
  localTime,
  parseTaskLine,
  problems,
  settle,
} from "../../Library/allie-wake-up/Todos/src/todo.ts";

const NOW = "2027-01-10T18:30";
const weekly = {
  title: "Water the plants",
  completed: false,
  due: "2027-01-01T09:00",
  repeat: "every week",
  completions: ["2026-12-25T08:00"],
};

describe("completing", () => {
  it("completes a todo that doesn't repeat", () => {
    expect(complete({ title: "A", completed: false }, NOW)).toEqual({
      completed: true,
      completedAt: NOW,
    });
  });

  it("rolls a repeating todo forward and logs the completion first", () => {
    expect(complete(weekly, NOW)).toEqual({
      completed: false,
      completedAt: null,
      completions: [NOW, "2026-12-25T08:00"],
      due: "2027-01-15T09:00",
      repeat: "every week",
    });
  });

  it("completes a series with no dates left", () => {
    expect(
      complete({ ...weekly, repeat: "every week until 2027-01-02" }, NOW),
    ).toEqual({
      completed: true,
      completedAt: NOW,
      completions: [NOW, "2026-12-25T08:00"],
    });
  });

  it("rolls a repeating todo forward without a title", () => {
    expect(complete({ ...weekly, title: " " }, NOW)).toMatchObject({
      completed: false,
      due: "2027-01-15T09:00",
    });
  });

  it.each([
    [{ ...weekly, due: undefined }, /needs a due date/],
    [{ ...weekly, repeat: "weekly" }, /isn't a repeat/],
    [{ ...weekly, repeat: "custom" }, /custom repeat/],
  ])("refuses a repeat it can't advance", (todo, message) => {
    expect(() => complete(todo, NOW)).toThrow(message);
  });
});

describe("a completed value typed by hand", () => {
  it("is finished once, then left alone", () => {
    const typed = { title: "A", completed: true };
    const patch = settle(typed, NOW);
    expect(patch).toEqual({ completed: true, completedAt: NOW });
    expect(settle({ ...typed, ...patch }, NOW)).toBeNull();
  });

  it("rolls a repeating todo forward", () => {
    expect(settle({ ...weekly, completed: true }, NOW)).toMatchObject({
      completed: false,
      due: "2027-01-15T09:00",
    });
  });

  it("clears the completion time of a reopened todo", () => {
    expect(
      settle({ title: "A", completed: false, completedAt: NOW }, NOW),
    ).toEqual({ completedAt: null });
  });

  it("leaves an open todo alone", () => {
    expect(settle(weekly, NOW)).toBeNull();
  });
});

describe("undoing", () => {
  it("restores every field the completion changed", () => {
    const patch = complete(weekly, NOW);
    const after = { ...weekly, ...patch, completedAt: undefined };
    expect(hasValues(after, patch)).toBe(true);
    const back = inverse(weekly, patch);
    expect(back).toEqual({
      completed: false,
      completedAt: null,
      completions: ["2026-12-25T08:00"],
      due: "2027-01-01T09:00",
      repeat: "every week",
    });
  });

  it("notices a later edit", () => {
    const patch = complete(weekly, NOW);
    expect(hasValues({ ...weekly, ...patch, due: "2027-02-01" }, patch)).toBe(
      false,
    );
  });
});

describe("problems", () => {
  it("finds none in a sound todo", () => {
    expect(problems(weekly)).toEqual([]);
    expect(problems({ ...weekly, repeat: "custom" })).toEqual([]);
  });

  it.each(["2027-13-45", "2027-02-30", "2027-01-10T25:00", "2027-01-10T09:60"])(
    "rejects the due date %s, which can't exist",
    (due) => {
      expect(problems({ title: "A", due })).toEqual([
        expect.stringMatching(/due date must look like/),
      ]);
    },
  );

  it.each(["2028-02-29", "2027-01-10T00:00", "2027-12-31T23:59"])(
    "accepts the due date %s",
    (due) => {
      expect(problems({ title: "A", due })).toEqual([]);
    },
  );

  it("names each one", () => {
    expect(problems({ title: " ", due: "tomorrow" })).toHaveLength(2);
    expect(problems({ title: "A", repeat: "weekly" })).toHaveLength(2);
  });
});

describe("task lines", () => {
  it.each([
    ["* [ ] Buy milk", { marker: "* ", state: " ", text: "Buy milk" }],
    ["  - [x] Done  ", { marker: "  - ", state: "x", text: "Done" }],
    ["1. [ ] First", { marker: "1. ", state: " ", text: "First" }],
  ])("reads %j", (line, task) => {
    expect(parseTaskLine(line)).toEqual(task);
  });

  it.each(["Buy milk", "* Buy milk", "* [ ] ", "# [ ] No"])(
    "refuses %j",
    (line) => {
      expect(parseTaskLine(line)).toBeNull();
    },
  );

  it("links with a live label", () => {
    expect(liveLink("Todos/Buy milk", "5f0c2a1e")).toBe(
      '[[Todos/Buy milk|${todos.label("5f0c2a1e")}]]',
    );
  });
});

describe("local time", () => {
  it("uses the space's time zone", () => {
    const date = new Date("2027-01-01T04:05:00Z");
    expect(localTime(date, "America/New_York")).toBe("2026-12-31T23:05");
    expect(localTime(date, "UTC")).toBe("2027-01-01T04:05");
    expect(localTime(new Date("2027-01-01T00:05:00Z"), "UTC")).toBe(
      "2027-01-01T00:05",
    );
  });
});

describe("archiving", () => {
  const done = (name, completedAt, completed = true) => ({
    name,
    title: "A",
    completed,
    completedAt,
  });

  it("takes only old completed todos directly in Todos/", () => {
    const old = done("Todos/Old", "2026-12-31T18:29");
    expect(
      archivable(
        [
          old,
          done("Todos/Exactly ten days", "2026-12-31T18:30"),
          done("Todos/Recent", "2027-01-09T10:00"),
          done("Todos/Open", undefined, false),
          done("Todos/Undated", undefined),
          done("Todos/Completed/Archived", "2026-01-01T10:00"),
          done("Projects/Garden/Filed", "2026-01-01T10:00"),
        ],
        NOW,
        10,
      ),
    ).toEqual([old]);
  });
});
