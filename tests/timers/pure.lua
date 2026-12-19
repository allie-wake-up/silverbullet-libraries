-- Run with npm run test:timers
local failures = {}
local function same(name, got, want)
  if got ~= want then
    table.insert(failures, name .. ": got " .. tostring(got) .. ", want " .. tostring(want))
  end
end

same("seconds", timer.parseDuration("90s"), 90)
same("minutes", timer.parseDuration("25m"), 1500)
same("combined", timer.parseDuration("1h30m"), 5400)
same("spaces and capitals", timer.parseDuration("1H 5S"), 3605)
for _, bad in ipairs { "", "25", "m", "0m", "5m1h", "5 minutes", "-5m" } do
  same("rejects '" .. bad .. "'", timer.parseDuration(bad), nil)
end
same("rejects a number", timer.parseDuration(25), nil)

same("short time", timer.formatTime(65), "1:05")
same("long time", timer.formatTime(3723), "1:02:03")
same("zero", timer.formatTime(0), "0:00")

same("one unit", timer.describeDuration(1500), "25 minutes")
same("singular", timer.describeDuration(3600), "1 hour")
same("two units", timer.describeDuration(5400), "1 h 30 min")
same("seconds in words", timer.describeDuration(90), "1 min 30 s")

local countdown = { kind = "countdown", duration = 100, before = 40, start = 1000, lastSeen = 1000 }
same("elapsed", timer.elapsed(countdown, 1010), 50)
same("clock set back", timer.elapsed(countdown, 990), 40)
same("paused elapsed", timer.elapsed({ before = 40 }, 5000), 40)
same("finish", timer.finishTime(countdown), 1060)
same("time left", timer.shownTime(countdown, 1010), 50)
same("time left stops at zero", timer.shownTime(countdown, 2000), 0)
same("countdown never chimes", timer.chimesDue(countdown, 2000), 0)

local endless = { kind = "endless", duration = 60, before = 50, start = 1000, lastSeen = 1000 }
same("no finish", timer.finishTime(endless), nil)
same("elapsed shown", timer.shownTime(endless, 1010), 60)
same("before a chime", timer.chimesDue(endless, 1009), 0)
same("at a chime", timer.chimesDue(endless, 1010), 1)
same("after sleep", timer.chimesDue(endless, 1200), 4)

same("countdown ring", timer.ringFraction(countdown, 1010), 0.5)
same("finished ring", timer.ringFraction(countdown, 2000), 0)
same("endless ring", timer.ringFraction(endless, 1025), 0.25)
same("next chime", timer.nextChime(endless, 1025), 45)

same("ends now", timer.endTime(endless, 1010, true), 1010)
same("owner ignores last seen", timer.endTime(endless, 5000, true), 5000)
same("others use a stale last seen", timer.endTime(endless, 5000, false), 1000)
same("others trust a fresh last seen", timer.endTime(endless, 1100, false), 1100)
same("countdown ends on schedule", timer.endTime(countdown, 5000, true), 1060)
same("closing time", timer.endTime({
  kind = "endless", duration = 60, before = 0, start = 1000, lastSeen = 1000, closedAt = 1030,
}, 5000, false), 1030)

local nine = os.time { year = 2026, month = 12, day = 19, hour = 9, min = 0, sec = 0 }
same("stamp", timer.stamp(nine), "2026-12-19T09:00:00")

local entry = { start = "2026-12-19T09:00:00", ["end"] = "2026-12-19T09:25:00" }
local log = timer.mergeEntry(nil, entry)
same("first entry", #log, 1)
same("total", timer.totalLogged(log), 1500)

log = timer.mergeEntry({
  { start = "2026-12-18T08:00:00.000Z", ["end"] = "2026-12-18T08:30:00.000Z", note = "kept" },
}, entry)
same("appended", #log, 2)
same("unquoted time", log[1].start, "2026-12-18T08:00:00")
same("other keys", log[1].note, "kept")

log = timer.mergeEntry(log, { start = entry.start, ["end"] = "2026-12-19T09:30:00" })
same("same start replaces", #log, 2)
same("new end", log[2]["end"], "2026-12-19T09:30:00")
same("sum", timer.totalLogged(log), 3600)

same("not a list", (pcall(timer.mergeEntry, { a = 1 }, entry)), false)
same("text", (pcall(timer.mergeEntry, "yes", entry)), false)
same("total of text", timer.totalLogged("yes"), 0)
same("total skips bad entries", timer.totalLogged { "x", { start = "soon" }, entry }, 1500)

local days = timer.secondsByDay {
  { start = "2026-12-18T23:30:00", ["end"] = "2026-12-19T00:15:00" },
  { start = "2026-12-19T09:00:00.000Z", ["end"] = "2026-12-19T09:10:00.000Z" },
  { start = "2026-12-20T10:00:00", ["end"] = "2026-12-20T09:00:00" },
  "x",
}
same("before midnight", days["2026-12-18"], 1800)
same("after midnight", days["2026-12-19"], 1500)
same("backwards entry", days["2026-12-20"], nil)
same("no log", next(timer.secondsByDay(nil)), nil)

if #failures > 0 then error(table.concat(failures, "\n")) end
return "all passed"
