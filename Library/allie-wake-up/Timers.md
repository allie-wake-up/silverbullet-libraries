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

What the device remembers. `localStorage` is shared by all windows; `sessionStorage` belongs to one and survives a reload:

```space-lua
-- priority: 15
timer = timer or {}

local w = js.window
-- Spaces on one server share storage
local prefix = "timer:" .. w.document.baseURI .. ":"

local function load(storage, key)
  local raw = storage.getItem(prefix .. key)
  return raw and js.tolua(w.JSON.parse(raw)) or nil
end

local function save(storage, key, value)
  if value == nil then
    storage.removeItem(prefix .. key)
  else
    storage.setItem(prefix .. key, w.JSON.stringify(js.tojs(value)))
  end
end

if not w.sbTimerWindow then
  local reloaded = w.performance.getEntriesByType("navigation")[1].type == "reload"
  local id = reloaded and w.sessionStorage.getItem(prefix .. "window")
  if not id then
    id = tostring(w.Math.random())
    w.sessionStorage.setItem(prefix .. "window", id)
    -- A reopened tab gets its old sessionStorage back
    w.sessionStorage.removeItem(prefix .. "paused")
  end
  w.sbTimerWindow = id
end

function timer.windowId() return w.sbTimerWindow end

function timer.running() return load(w.localStorage, "running") end
function timer.setRunning(state) save(w.localStorage, "running", state) end

function timer.paused() return load(w.sessionStorage, "paused") or {} end
function timer.setPaused(page, state)
  local paused = timer.paused()
  paused[page] = state
  save(w.sessionStorage, "paused", paused)
end

function timer.pending() return load(w.localStorage, "pending") or {} end
function timer.setPending(entries) save(w.localStorage, "pending", entries) end
```

Writing the log. Entries wait on the device until their page is written:

```space-lua
-- priority: 15
timer = timer or {}

local flushing, flushAgain = false, false

function timer.readLog(page)
  local text = editor.getCurrentPage() == page and editor.getText() or space.readPage(page)
  return index.extractFrontmatter(text).frontmatter.timeLog
end

local function write(entry)
  local log = timer.mergeEntry(timer.readLog(entry.page), { start = entry.start, ["end"] = entry["end"] })
  object.update({ page = entry.page, ref = entry.page, tag = "page", name = entry.page }, { timeLog = log })
end

local function forget(done)
  local left = {}
  for _, entry in ipairs(timer.pending()) do
    if entry.page ~= done.page or entry.start ~= done.start or entry["end"] ~= done["end"] then
      table.insert(left, entry)
    end
  end
  timer.setPending(left)
end

function timer.flush()
  if flushing then
    flushAgain = true
    return
  end
  flushing = true
  repeat
    flushAgain = false
    for _, entry in ipairs(timer.pending()) do
      local ok, err = pcall(write, entry)
      local deleted = not ok and tostring(err):lower():find("not found", 1, true) ~= nil
      if ok or deleted then forget(entry) end
      if deleted then
        editor.flashNotification("The page " .. entry.page .. " is gone, so its time wasn't logged", "warning")
      elseif not ok then
        editor.flashNotification("Couldn't log time on " .. entry.page .. ": " .. tostring(err), "error", {
          timeout = 0,
          actions = { { name = "Retry", run = function() timer.flush() end } },
        })
      end
    end
  until not flushAgain
  flushing = false
  if timer.showTotals then timer.showTotals() end
end

function timer.record(page, from, to)
  local entries = timer.pending()
  table.insert(entries, { page = page, start = timer.stamp(from), ["end"] = timer.stamp(to) })
  timer.setPending(entries)
  timer.flush()
end
```

Sound:

```space-lua
-- priority: 15
timer = timer or {}

local w = js.window
local volume = 0.2
local ringSeconds = 60
local ringWanted = false

-- Lua would wait for resume(), which never finishes while the browser blocks sound
local resume = w.eval("(context) => { context.resume() }")

function timer.unlockSound()
  if not w.sbTimerAudio then w.sbTimerAudio = js.new(w.AudioContext) end
  resume(w.sbTimerAudio)
end

local function whenAudible(play)
  timer.unlockSound()
  w.setTimeout(function()
    if w.sbTimerAudio.state == "running" then play(w.sbTimerAudio) end
  end, 300)
end

local function tone(context, frequency, seconds)
  local oscillator, level = context.createOscillator(), context.createGain()
  oscillator.frequency.value = frequency
  oscillator.connect(level)
  level.connect(context.destination)
  level.gain.setValueAtTime(0, context.currentTime)
  oscillator.start(context.currentTime)
  oscillator.stop(context.currentTime + seconds)
  return oscillator, level.gain
end

function timer.chime()
  whenAudible(function(context)
    local at = context.currentTime
    local _, gain = tone(context, 660, 1.2)
    gain.setValueAtTime(volume, at + 0.01)
    gain.exponentialRampToValueAtTime(0.001, at + 1.2)
  end)
end

function timer.silence()
  ringWanted = false
  if w.sbTimerRing then w.sbTimerRing.stop() end
  w.sbTimerRing = nil
end

-- The whole ring is scheduled at once, as a background tab's timers run late
function timer.ring()
  timer.silence()
  ringWanted = true
  whenAudible(function(context)
    if not ringWanted then return end
    local at = context.currentTime
    local oscillator, gain = tone(context, 880, ringSeconds)
    w.sbTimerRing = oscillator
    for second = 0, ringSeconds - 1 do
      for _, beep in ipairs { 0, 0.3 } do
        gain.setValueAtTime(volume, at + second + beep)
        gain.setValueAtTime(0, at + second + beep + 0.15)
      end
    end
  end)
end
```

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
    timer.setPaused(state.page, {
      kind = state.kind,
      duration = state.duration,
      before = timer.elapsed(state, now),
    })
  end
end

local function recordUntil(state, now)
  timer.record(state.page, state.start, timer.endTime(state, now, owns(state)))
end

function timer.start(page, kind, duration)
  local now, previous = os.time(), timer.running()
  if previous and previous.page == page then return end
  local resumed = timer.paused()[page] or { kind = kind, duration = duration, before = 0 }
  if previous then keepPlace(previous, now) end
  timer.setPaused(page, nil)
  timer.setRunning {
    page = page,
    kind = resumed.kind,
    duration = resumed.duration,
    before = resumed.before,
    start = now,
    lastSeen = now,
    window = timer.windowId(),
    chimed = resumed.before // resumed.duration,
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

function timer.stop(page)
  local now, state = os.time(), timer.running()
  timer.setPaused(page, nil)
  local running = state and state.page == page
  if running then timer.setRunning(nil) end
  timer.updateDisplay()
  if running then recordUntil(state, now) end
end

local function finish(state, now)
  timer.setRunning(nil)
  timer.ring()
  editor.flashNotification("Time's up: " .. state.page, "info", {
    timeout = 0,
    actions = { { name = "Dismiss", run = function() timer.silence() end } },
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

What shows. Widgets are found in the page and updated in place, so the page doesn't render again every second:

```space-lua
-- priority: 12
timer = timer or {}

local w = js.window

-- Editor: Toggle Read Only Mode leaves system.getMode() at "rw"
local function isReadOnly()
  return system.getMode() == "ro" or editor.getUiOption("forcedROMode") == true
end

local function showState(node, state, isRunning, now, readOnly)
  local main = node.querySelector(".sb-timer-main")
  local stop = node.querySelector(".sb-timer-stop")
  local total = node.querySelector(".sb-timer-total")
  node.querySelector(".sb-timer-time").textContent = state
    and timer.formatTime(timer.shownTime(state, now))
    or node.getAttribute("data-idle")
  main.textContent = isRunning and "Pause" or state and "Resume" or "Start"
  main.disabled = readOnly
  stop.disabled = readOnly
  stop.hidden = state == nil
  total.hidden = state ~= nil or total.textContent == ""
end

function timer.updateDisplay()
  local page, readOnly = editor.getCurrentPage(), isReadOnly()
  local now, running = os.time(), timer.running()
  local isRunning = running ~= nil and running.page == page
  local state = isRunning and running or timer.paused()[page]
  local nodes = w.document.querySelectorAll(".sb-timer")
  for i = 0, nodes.length - 1 do
    showState(nodes.item(i), state, isRunning, now, readOnly)
  end
  local pill = w.sbTimerPill
  if pill then
    pill.hidden = running == nil or isRunning
    if running then
      pill.textContent = timer.formatTime(timer.shownTime(running, now))
      pill.title = "Timer on " .. running.page
    end
  end
end

local function totalText(page)
  local ok, log = pcall(timer.readLog, page)
  local total = ok and timer.totalLogged(log) or 0
  return total > 0 and "Total " .. timer.formatTime(total) or ""
end

function timer.showTotals()
  local text = totalText(editor.getCurrentPage())
  local nodes = w.document.querySelectorAll(".sb-timer-total")
  for i = 0, nodes.length - 1 do nodes.item(i).textContent = text end
  timer.updateDisplay()
end

local function build(kind, text)
  local duration = timer.parseDuration(text)
  if not duration then
    return widget.html(dom.span {
      class = "sb-timer-error",
      dom.text("Timer: use a duration like 25m or 1h30m, not " .. tostring(text)),
    })
  end
  local page = editor.getCurrentPage()
  local idle = (kind == "endless" and "every " or "") .. timer.formatTime(duration)
  local node = dom.span {
    class = "sb-timer",
    ["data-idle"] = idle,
    dom.span { class = "sb-timer-time", dom.text(idle) },
    dom.button {
      class = "sb-timer-main",
      onclick = function()
        -- First: browsers only allow sound soon after a click
        timer.unlockSound()
        if isReadOnly() then return end
        local here, running = editor.getCurrentPage(), timer.running()
        if running and running.page == here then
          timer.pause()
        else
          timer.start(here, kind, duration)
        end
      end,
      dom.text("Start"),
    },
    dom.button {
      class = "sb-timer-stop",
      onclick = function()
        if not isReadOnly() then timer.stop(editor.getCurrentPage()) end
      end,
      dom.text("Stop"),
    },
    dom.span { class = "sb-timer-total", dom.text(totalText(page)) },
  }
  local now, running = os.time(), timer.running()
  local isRunning = running ~= nil and running.page == page
  showState(node, isRunning and running or timer.paused()[page], isRunning, now, isReadOnly())
  return widget.html(node)
end

--- A timer that counts down, then rings.
--- @param duration string
function timer.countdown(duration) return build("countdown", duration) end

--- A timer that runs until stopped, chiming each time the duration passes.
--- @param duration string
function timer.endless(duration) return build("endless", duration) end

slashCommand.define {
  name = "timer",
  description = "Insert a countdown timer",
  run = function() editor.insertAtCursor('${timer.countdown("25m|^|")}', false, true) end,
}

slashCommand.define {
  name = "endless-timer",
  description = "Insert a timer that chimes until stopped",
  run = function() editor.insertAtCursor('${timer.endless("15m|^|")}', false, true) end,
}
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
  local paused = timer.paused()[from]
  if paused then
    timer.setPaused(from, nil)
    timer.setPaused(to, paused)
  end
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

if w.sbTimerPill then w.sbTimerPill.remove() end
w.sbTimerPill = dom.button {
  class = "sb-timer-pill",
  hidden = "hidden",
  onclick = function()
    local running = timer.running()
    if running then editor.navigate(running.page) end
  end,
}
w.document.body.appendChild(w.sbTimerPill)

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

```space-style
.sb-timer {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.sb-timer [hidden],
.sb-timer-pill[hidden] {
  display: none;
}
.sb-timer,
.sb-timer-pill {
  font-family: var(--ui-font);
  font-variant-numeric: tabular-nums;
}
#sb-main .cm-editor .sb-timer button {
  margin: 0;
  padding: 1px 10px;
  border: 1px solid var(--ui-accent-color);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.85em;
  cursor: pointer;
}
#sb-main .cm-editor .sb-timer button:disabled {
  opacity: 0.5;
  cursor: default;
}
.sb-timer-time {
  font-weight: 600;
}
.sb-timer-total {
  color: var(--subtle-color);
  font-size: 0.9em;
}
.sb-timer-error {
  color: var(--tone-danger);
}
.sb-timer-pill {
  position: fixed;
  right: 16px;
  bottom: calc(40px + env(safe-area-inset-bottom));
  z-index: 50;
  padding: 6px 14px;
  border: 1px solid var(--ui-accent-color);
  border-radius: 999px;
  background: var(--root-background-color);
  color: var(--root-color);
  font-size: 1rem;
  cursor: pointer;
}
```
