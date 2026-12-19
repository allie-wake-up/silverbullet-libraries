-- Run with npm run test:timers, which uses a throwaway space
local failures = {}
local function same(name, got, want)
  if got ~= want then
    table.insert(failures, name .. ": got " .. tostring(got) .. ", want " .. tostring(want))
  end
end
local nine = os.time { year = 2026, month = 12, day = 19, hour = 9, min = 0, sec = 0 }
local keptPending = timer.pending()
local flashNotification = editor.flashNotification
editor.flashNotification = function() end
timer.setPending({})

space.writePage("Spike/Log", "---\nfoo: bar\n---\nBody\n")
timer.record("Spike/Log", nine, nine + 60)
timer.record("Spike/Log", nine, nine + 120)
timer.record("Spike/Log", nine + 600, nine + 660)
local log = timer.readLog("Spike/Log")
same("entries", #log, 2)
same("total", timer.totalLogged(log), 180)
same("other frontmatter", space.readPage("Spike/Log"):find("foo: bar", 1, true) ~= nil, true)
same("body", space.readPage("Spike/Log"):find("Body", 1, true) ~= nil, true)
same("nothing pending", #timer.pending(), 0)

space.writePage("Spike/Bad", "---\ntimeLog: yes please\n---\nBody\n")
timer.record("Spike/Bad", nine, nine + 60)
same("bad log untouched", space.readPage("Spike/Bad"), "---\ntimeLog: yes please\n---\nBody\n")
same("bad log pending", #timer.pending(), 1)
space.writePage("Spike/Bad", "Body\n")
timer.flush()
same("retried", #timer.pending(), 0)
same("retried total", timer.totalLogged(timer.readLog("Spike/Bad")), 60)

timer.record("Spike/Never existed", nine, nine + 60)
same("deleted page dropped", #timer.pending(), 0)
same("not recreated", space.pageExists("Spike/Never existed"), false)

local kept = timer.running()
timer.setRunning { page = "a/b", before = 5 }
same("running", timer.running().page, "a/b")
timer.setRunning(nil)
same("not running", timer.running(), nil)

local keptPaused = timer.allPaused()
local countdown = { page = "a/b", kind = "countdown", duration = 1500 }
local endless = { page = "a/b", kind = "endless", duration = 900 }
timer.setAllPaused({})
timer.setPaused(countdown, 7)
same("paused", timer.paused(countdown).before, 7)
same("other timer on the page", timer.paused(endless), nil)
timer.start(countdown)
same("resumed", timer.running().before, 7)
same("no longer paused", timer.paused(countdown), nil)
timer.start(endless)
same("second runs", timer.running().kind, "endless")
same("second starts over", timer.running().before, 0)
same("first paused", timer.paused(countdown).before >= 7, true)
timer.stop(countdown)
same("stopping the first leaves the second", timer.running().kind, "endless")
same("first reset", timer.paused(countdown), nil)
timer.pause()
timer.renamed("a/b", "a/c")
same("renamed", timer.paused({ page = "a/c", kind = "endless", duration = 900 }) ~= nil, true)
timer.setAllPaused(keptPaused)
timer.setRunning(kept)
timer.updateDisplay()

space.deletePage("Spike/Log")
space.deletePage("Spike/Bad")
timer.setPending(keptPending)
editor.flashNotification = flashNotification
if #failures > 0 then error(table.concat(failures, "\n")) end
return "all passed"
