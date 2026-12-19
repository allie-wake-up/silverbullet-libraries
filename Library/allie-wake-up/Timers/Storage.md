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
