---
tags: meta
description: Durations, and pure functions of a timer and the time.
---

Part of [[Library/allie-wake-up/Timers]].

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
```
