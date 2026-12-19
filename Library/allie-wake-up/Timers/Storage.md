---
tags: meta
description: What the device remembers about timers.
---

Part of [[Library/allie-wake-up/Timers]].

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
    w.sessionStorage.removeItem(prefix .. "pausedTimers")
  end
  w.sbTimerWindow = id
end

function timer.windowId() return w.sbTimerWindow end

function timer.running() return load(w.localStorage, "running") end
function timer.setRunning(state) save(w.localStorage, "running", state) end

function timer.allPaused() return load(w.sessionStorage, "pausedTimers") or {} end
function timer.setAllPaused(states) save(w.sessionStorage, "pausedTimers", states) end

function timer.paused(which)
  for _, state in ipairs(timer.allPaused()) do
    if timer.isSame(state, which) then return state end
  end
end

function timer.setPaused(which, before)
  local states = {}
  for _, state in ipairs(timer.allPaused()) do
    if not timer.isSame(state, which) then table.insert(states, state) end
  end
  if before then
    table.insert(states, { page = which.page, kind = which.kind, duration = which.duration, before = before })
  end
  timer.setAllPaused(states)
end

function timer.pending() return load(w.localStorage, "pending") or {} end
function timer.setPending(entries) save(w.localStorage, "pending", entries) end
```
