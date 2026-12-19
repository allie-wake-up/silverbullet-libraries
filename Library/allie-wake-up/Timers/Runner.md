---
tags: meta
description: Starting, pausing, stopping and finishing timers.
---

Part of [[Library/allie-wake-up/Timers]].

Starting, pausing, stopping and finishing. The new state is saved before the log is written, as writing takes a moment:

```space-lua
-- priority: 12
timer = timer or {}

local lastSeenEvery = 60

local function owns(state)
  return state.window == timer.windowId()
end

local function keepPlace(state, now)
  local closed = timer.endTime(state, now, owns(state)) < now
  if not closed and (state.kind == "endless" or timer.shownTime(state, now) > 0) then
    timer.setPaused(state, timer.elapsed(state, now))
  end
end

local function recordUntil(state, now)
  timer.record(state.page, state.start, timer.endTime(state, now, owns(state)))
end

--- @param which table the timer's page, kind and duration
--- @param color? string
function timer.start(which, color)
  local now, previous = os.time(), timer.running()
  if previous and timer.isSame(previous, which) then return end
  local resumed = timer.paused(which)
  local before = resumed and resumed.before or 0
  if previous then keepPlace(previous, now) end
  timer.setPaused(which, nil)
  timer.setRunning {
    page = which.page,
    color = color,
    kind = which.kind,
    duration = which.duration,
    before = before,
    start = now,
    lastSeen = now,
    window = timer.windowId(),
    chimed = before // which.duration,
  }
  timer.updateDisplay()
  if previous then recordUntil(previous, now) end
end

function timer.pause()
  local now, state = os.time(), timer.running()
  if not state then return end
  keepPlace(state, now)
  timer.setRunning(nil)
  timer.updateDisplay()
  recordUntil(state, now)
end

--- @param which table the timer's page, kind and duration
function timer.stop(which)
  local now, state = os.time(), timer.running()
  timer.setPaused(which, nil)
  local running = state and timer.isSame(state, which)
  if running then timer.setRunning(nil) end
  timer.updateDisplay()
  if running then recordUntil(state, now) end
end

function timer.isRinging(which, now)
  local finished = timer.finished
  return finished ~= nil and timer.isSame(finished, which) and now - finished.at < timer.ringSeconds
end

-- SilverBullet has no call for closing a notification
local function closeNotification(text)
  local messages = js.window.document.querySelectorAll(".sb-notification-message")
  for i = 0, messages.length - 1 do
    local message = messages.item(i)
    local close = message.textContent == text and message.parentElement.querySelector(".sb-notification-dismiss")
    if close then close.click() end
  end
end

function timer.dismiss()
  if timer.finished then closeNotification("Time's up: " .. timer.finished.page) end
  timer.finished = nil
  timer.silence()
  timer.updateDisplay()
end

local function finish(state, now)
  timer.setRunning(nil)
  timer.finished = { page = state.page, kind = state.kind, duration = state.duration, at = now }
  timer.ring()
  editor.flashNotification("Time's up: " .. state.page, "info", {
    timeout = 0,
    actions = { { name = "Dismiss", run = function() timer.dismiss() end } },
  })
  recordUntil(state, now)
end

function timer.tick()
  local now, state = os.time(), timer.running()
  if state and owns(state) then
    local finishTime = timer.finishTime(state)
    if finishTime and now >= finishTime then
      finish(state, now)
    else
      local due = timer.chimesDue(state, now)
      local chimeNow = due > state.chimed
      if chimeNow or state.closedAt or now - state.lastSeen >= lastSeenEvery then
        state.chimed = due
        state.closedAt = nil
        state.lastSeen = now
        timer.setRunning(state)
      end
      if chimeNow then timer.chime() end
    end
  elseif state and timer.recover then
    timer.recover(state, now)
  end
  timer.updateDisplay()
end
```

Logging a timer whose window has closed, and following renamed pages:

```space-lua
-- priority: 12
timer = timer or {}

local w = js.window
local closedFor = 15
local unchangedFor = 70
local staleKey, staleSince

local function isAbandoned(state, now)
  -- A reloading window clears closedAt when it comes back
  if state.closedAt then return now - state.closedAt > closedFor end
  if not timer.isStale(state, now) then
    staleKey = nil
    return false
  end
  -- After the computer sleeps, the owner may just not have had its turn yet
  local key = state.window .. ":" .. state.lastSeen
  if staleKey ~= key then
    staleKey, staleSince = key, now
    return false
  end
  return now - staleSince >= unchangedFor
end

function timer.recover(state, now)
  if not w.sbTimerReady or not isAbandoned(state, now) then return end
  timer.setRunning(nil)
  timer.record(state.page, state.start, timer.endTime(state, now, false))
end

function timer.renamed(from, to)
  local running = timer.running()
  if running and running.page == from then
    running.page = to
    timer.setRunning(running)
  end
  local paused = timer.allPaused()
  for _, state in ipairs(paused) do
    if state.page == from then state.page = to end
  end
  timer.setAllPaused(paused)
  local entries = timer.pending()
  for _, entry in ipairs(entries) do
    if entry.page == from then entry.page = to end
  end
  timer.setPending(entries)
end

event.listen {
  name = "file:renamed",
  run = function(e)
    for _, file in ipairs(e.data) do
      if file.from:endsWith(".md") and file.to:endsWith(".md") then
        timer.renamed(file.from:sub(1, -4), file.to:sub(1, -4))
      end
    end
    timer.updateDisplay()
  end,
}

-- Pages can't be read or written reliably before the first one has loaded
event.listen {
  name = "editor:pageLoaded",
  run = function()
    if not w.sbTimerReady then
      w.sbTimerReady = true
      timer.flush()
    end
    timer.updateDisplay()
  end,
}
```

Scripts can load again in the same window, so this replaces what an earlier load left behind:

```space-lua
-- priority: 5
local w = js.window

if w.sbTimerTick then w.clearInterval(w.sbTimerTick) end
w.sbTimerTick = w.setInterval(function() timer.tick() end, 1000)

if w.sbTimerHide then w.removeEventListener("pagehide", w.sbTimerHide) end
-- Only the device can be written to here: a page write doesn't finish before the window is gone
w.sbTimerHide = js.tojs(function()
  local state = timer.running()
  if state and state.window == timer.windowId() then
    state.closedAt = os.time()
    timer.setRunning(state)
  end
end)
w.addEventListener("pagehide", w.sbTimerHide)
```
