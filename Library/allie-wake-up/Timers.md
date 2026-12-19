---
name: Library/allie-wake-up/Timers
tags: meta/library
description: A timer on any page that keeps running while you visit other pages, sounds an alarm, and logs when it ran in the page's frontmatter.
---

**Timers** puts a timer on a page. It keeps running while you visit other pages, and the page's frontmatter logs when it ran.

# Using it

| Slash command    | Inserts                     | Does                                              |
| ---------------- | --------------------------- | ------------------------------------------------- |
| `/timer`         | `${timer.countdown("25m")}` | Counts down, then rings for up to a minute         |
| `/endless-timer` | `${timer.endless("15m")}`   | Runs until you stop it, chiming every 15 minutes   |

Change the duration in the text: `90s`, `25m` and `1h30m` all work.

**Pause** keeps your place and **Stop** resets the timer. A page has one timer, and only one timer runs at a time: starting another pauses the first. On other pages, a button in the corner shows the running timer and takes you back to it.

Closing SilverBullet stops the timer. Its log entry appears about 15 seconds after you next open SilverBullet. Reloading doesn't stop it.

# The log

Each stretch between starting and pausing or stopping is logged in local time:

```yaml
timeLog:
  - start: '2026-12-19T09:00:00'
    end: '2026-12-19T09:25:00'
```

Time logged on each page:

```markdown
${query[[
  from p = index.pages()
  where p.timeLog
  select { Page = "[[" .. p.name .. "]]", Time = timer.formatTime(timer.totalLogged(p.timeLog)) }
]]}
```

# Implementation

Pure functions of a timer's state and the time:

```space-lua
-- priority: 20
timer = timer or {}

local staleAfter = 180

function timer.parseDuration(text)
  if type(text) ~= "string" then return nil end
  local rest, total = text:gsub("%s", ""):lower(), 0
  for _, unit in ipairs { { "h", 3600 }, { "m", 60 }, { "s", 1 } } do
    local number, after = rest:match("^(%d+)" .. unit[1] .. "(.*)$")
    if number then
      total = total + tonumber(number) * unit[2]
      rest = after
    end
  end
  if rest ~= "" or total == 0 then return nil end
  return total
end

--- Formats seconds as m:ss or h:mm:ss.
--- @param seconds number
function timer.formatTime(seconds)
  local hours, minutes = seconds // 3600, seconds % 3600 // 60
  if hours > 0 then
    return string.format("%d:%02d:%02d", hours, minutes, seconds % 60)
  end
  return string.format("%d:%02d", minutes, seconds % 60)
end

function timer.elapsed(state, now)
  if not state.start then return state.before end
  return state.before + math.max(0, now - state.start)
end

function timer.finishTime(state)
  if state.kind ~= "countdown" then return nil end
  return state.start + state.duration - state.before
end

function timer.shownTime(state, now)
  local elapsed = timer.elapsed(state, now)
  if state.kind == "countdown" then return math.max(0, state.duration - elapsed) end
  return elapsed
end

function timer.chimesDue(state, now)
  if state.kind ~= "endless" then return 0 end
  return timer.elapsed(state, now) // state.duration
end

function timer.isStale(state, now)
  return now - state.lastSeen > staleAfter
end

function timer.endTime(state, now, owned)
  local last = now
  if not owned then
    last = state.closedAt or (timer.isStale(state, now) and state.lastSeen) or now
  end
  local finish = timer.finishTime(state)
  return finish and math.min(last, finish) or last
end

function timer.stamp(time)
  return os.date("%Y-%m-%dT%H:%M:%S", time)
end

-- YAML reads an unquoted time as UTC, though it was written as local time
local function plainTime(value)
  return type(value) == "string" and (value:gsub("%.000Z$", "")) or value
end

local function readTime(value)
  if type(value) ~= "string" then return nil end
  local year, month, day, hour, min, sec = value:match("^(%d+)-(%d+)-(%d+)T(%d+):(%d+):(%d+)")
  if not year then return nil end
  return os.time {
    year = tonumber(year), month = tonumber(month), day = tonumber(day),
    hour = tonumber(hour), min = tonumber(min), sec = tonumber(sec),
  }
end

function timer.mergeEntry(log, entry)
  if log == nil then log = {} end
  if type(log) ~= "table" or (#log == 0 and next(log) ~= nil) then
    error("timeLog isn't a list")
  end
  local merged, replaced = {}, false
  for _, old in ipairs(log) do
    local copy = old
    if type(old) == "table" then
      copy = {}
      for key, value in pairs(old) do copy[key] = value end
      copy.start, copy["end"] = plainTime(old.start), plainTime(old["end"])
      if copy.start == entry.start then
        copy["end"] = entry["end"]
        replaced = true
      end
    end
    table.insert(merged, copy)
  end
  if not replaced then table.insert(merged, entry) end
  return merged
end

--- Adds up the seconds in a page's timeLog.
--- @param log table
function timer.totalLogged(log)
  if type(log) ~= "table" then return 0 end
  local total = 0
  for _, entry in ipairs(log) do
    local from = type(entry) == "table" and readTime(entry.start)
    local to = type(entry) == "table" and readTime(entry["end"])
    if from and to then total = total + math.max(0, to - from) end
  end
  return total
end
```
