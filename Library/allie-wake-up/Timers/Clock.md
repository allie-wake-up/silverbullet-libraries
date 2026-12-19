---
tags: meta
description: Durations, and pure functions of a timer and the time.
---

Part of [[Library/allie-wake-up/Timers]].

```space-lua
-- priority: 20
timer = timer or {}

local staleAfter = 180

--- A timer is known by its page, kind and duration, so two alike on one page run as one.
function timer.isSame(a, b)
  return a.page == b.page and a.kind == b.kind and a.duration == b.duration
end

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

function timer.describeDuration(seconds)
  local hours, minutes, rest = seconds // 3600, seconds % 3600 // 60, seconds % 60
  local parts = {}
  for _, unit in ipairs { { hours, "h", "hour" }, { minutes, "min", "minute" }, { rest, "s", "second" } } do
    if unit[1] > 0 then table.insert(parts, unit) end
  end
  if #parts == 1 then
    local count, name = parts[1][1], parts[1][3]
    return count .. " " .. name .. (count == 1 and "" or "s")
  end
  local words = {}
  for _, unit in ipairs(parts) do table.insert(words, unit[1] .. " " .. unit[2]) end
  return table.concat(words, " ")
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

--- How much of the ring is drawn, from 0 to 1.
--- @param state table
--- @param now number
function timer.ringFraction(state, now)
  if state.kind == "countdown" then return timer.shownTime(state, now) / state.duration end
  return timer.elapsed(state, now) % state.duration / state.duration
end

function timer.nextChime(state, now)
  return state.duration - timer.elapsed(state, now) % state.duration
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
```
