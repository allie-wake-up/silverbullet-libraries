---
tags: meta
description: The timer on a page, the button on other pages, and the slash commands.
---

Part of [[Library/allie-wake-up/Timers]].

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
