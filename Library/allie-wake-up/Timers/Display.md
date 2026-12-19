---
tags: meta
description: The timer on a page, the button on other pages, and the slash commands.
---

Part of [[Library/allie-wake-up/Timers]].

What shows. The setting picks between two sizes:

```space-lua
-- boot: true
-- priority: 20
config.defineCategory {
  name = "Timers",
  description = "The Timers library.",
  priority = 0,
}

config.define("timers", {
  type = "object",
  properties = {
    size = { type = "string", enum = { "full", "mini" }, default = "full", ui = { category = "Timers", label = "Size of timers on a page: full, or mini to fit between paragraphs" } },
  },
})
```

Widgets are found in the page and updated in place, so the page doesn't render again every second:

```space-lua
-- priority: 12
timer = timer or {}

local w = js.window

-- Editor: Toggle Read Only Mode leaves system.getMode() at "rw"
local function isReadOnly()
  return system.getMode() == "ro" or editor.getUiOption("forcedROMode") == true
end

local icons = icon.resolve { "play", "pause", "square", "bell-off", "alarm-clock", "rotate-cw-clock" }

local kindIcon = { countdown = icons["alarm-clock"], endless = icons["rotate-cw-clock"] }

local mainButton = {
  idle = { icon = icons.play, label = "Start" },
  running = { icon = icons.pause, label = "Pause" },
  paused = { icon = icons.play, label = "Resume" },
  ringing = { icon = icons["bell-off"], label = "Dismiss the alarm" },
}

-- This radius makes the circumference 100, so a dash is a percentage
local ring = '<svg viewBox="1 1 34 34" aria-hidden="true">'
  .. '<circle class="sb-timer-track" cx="18" cy="18" r="15.9155"/>'
  .. '<circle class="sb-timer-progress" cx="18" cy="18" r="15.9155"/></svg>'

local function showRing(node, fraction)
  local progress = node.querySelector(".sb-timer-progress")
  progress.setAttribute("stroke-dasharray", string.format("%.2f 100", fraction * 100))
  -- Round ends would leave a dot
  progress.style.opacity = fraction > 0 and "1" or "0"
end

local function phaseOf(which, running, now)
  if running and timer.isSame(running, which) then return "running", running end
  local paused = timer.paused(which)
  if paused then return "paused", paused end
  return timer.isRinging(which, now) and "ringing" or "idle", which
end

local function timerOn(node, page)
  return {
    page = page,
    kind = node.getAttribute("data-kind"),
    duration = tonumber(node.getAttribute("data-duration")),
    before = 0,
  }
end

local function describe(state)
  local text = timer.describeDuration(state.duration)
  return state.kind == "endless" and "Every " .. text:gsub("^1 (%a+)$", "%1") or text
end

local function show(node, phase, state, now, readOnly)
  local time = timer.formatTime(phase == "ringing" and 0 or timer.shownTime(state, now))
  local idleEndless = phase == "idle" and state.kind == "endless"
  showRing(node, phase == "ringing" and 1 or idleEndless and 0 or timer.ringFraction(state, now))

  local timeNode = node.querySelector(".sb-timer-time")
  timeNode.textContent = time
  timeNode.classList.toggle("sb-timer-long", #time > 5)

  local status = phase == "paused" and "Paused" or phase == "ringing" and "Time's up" or describe(state)
  local chimes = phase == "running" and state.kind == "endless"
    and "Chimes in " .. timer.formatTime(timer.nextChime(state, now))
  local heading, note = node.querySelector(".sb-timer-heading"), node.querySelector(".sb-timer-note")
  if heading then
    heading.textContent = status
    heading.setAttribute("data-widest", describe(state))
    note.textContent = chimes or node.getAttribute("data-total")
  else
    note.textContent = chimes or phase == "running" and "of " .. status or status
  end

  local main, stopButton = node.querySelector(".sb-timer-main"), node.querySelector(".sb-timer-stop")
  -- Replacing the icon every second could swallow a click
  if node.getAttribute("data-phase") ~= phase then
    node.setAttribute("data-phase", phase)
    main.innerHTML = mainButton[phase].icon
    main.title = mainButton[phase].label
    main.setAttribute("aria-label", mainButton[phase].label)
  end
  main.disabled = readOnly and phase ~= "ringing"
  stopButton.disabled = readOnly
  stopButton.hidden = phase == "idle" or phase == "ringing"
end

-- Cards scrolled out of view aren't in the document, so look for one in the text
local function findCard(which)
  local text = editor.getText()
  for at, kind, duration in text:gmatch([=[()timer%.(%a+)%s*%(?%s*["']([^"']+)["']]=]) do
    if kind == which.kind and timer.parseDuration(duration) == which.duration then return at end
  end
end

--- Goes to the running timer's card, or pauses the timer when its card was edited or removed.
function timer.showRunning()
  local running = timer.running()
  if not running then return end
  if running.page ~= editor.getCurrentPage() then
    editor.navigate(running.page)
    return
  end
  local at = findCard(running)
  if not at then
    timer.pause()
    return
  end
  -- The line above, as the cursor would turn the card into its source
  local before = editor.getText():sub(1, at - 1)
  local lineStart = #(before:match("^(.*\n)") or "")
  editor.moveCursor(math.max(0, lineStart - 1), true)
end

local function showPill(running, page, now, hasCard)
  local pill = w.sbTimerPill
  if not pill then return end
  pill.hidden = running == nil or hasCard
  if not running then return end
  if not pill.querySelector(".sb-timer-progress") then
    pill.innerHTML = ring .. "<span></span>"
  end
  showRing(pill, timer.ringFraction(running, now))
  pill.querySelector("span").textContent = timer.formatTime(timer.shownTime(running, now))
  pill.setAttribute("data-kind", running.kind)
  pill.setAttribute("data-color", running.color or "")
  pill.title = running.page ~= page and "Timer on " .. running.page
    or findCard(running) and "Go to the timer"
    or "Pause the timer, as its card was changed"
end

function timer.updateDisplay()
  local page, readOnly = editor.getCurrentPage(), isReadOnly()
  local now, running = os.time(), timer.running()
  local nodes, hasCard = w.document.querySelectorAll(".sb-timer"), false
  for i = 0, nodes.length - 1 do
    local node = nodes.item(i)
    local phase, state = phaseOf(timerOn(node, page), running, now)
    show(node, phase, state, now, readOnly)
    hasCard = hasCard or phase == "running"
  end
  showPill(running, page, now, hasCard)
end

local function readPage(page)
  local ok, frontmatter = pcall(timer.readFrontmatter, page)
  if not ok then return "", "" end
  local total = timer.totalLogged(frontmatter.timeLog)
  return total > 0 and "Total " .. timer.formatTime(total) or "", timer.chosenColor(frontmatter) or ""
end

--- Shows the page's total and color again, after its frontmatter has changed.
function timer.refreshFromPage()
  local page = editor.getCurrentPage()
  local total, color = readPage(page)
  local nodes = w.document.querySelectorAll(".sb-timer")
  for i = 0, nodes.length - 1 do
    nodes.item(i).setAttribute("data-total", total)
    nodes.item(i).setAttribute("data-color", color)
  end
  -- Other pages show the running timer without reading its page
  local running = timer.running()
  if running and running.page == page and running.color ~= color then
    running.color = color
    timer.setRunning(running)
  end
  timer.updateDisplay()
end

event.listen {
  name = "page:saved",
  run = function()
    if w.document.querySelector(".sb-timer") then timer.refreshFromPage() end
  end,
}

local function pressMain(which)
  -- First: browsers only allow sound soon after a click
  timer.unlockSound()
  local phase = phaseOf(which, timer.running(), os.time())
  if phase == "ringing" then
    timer.dismiss()
  elseif isReadOnly() then
    return
  elseif phase == "running" then
    timer.pause()
  else
    timer.start(which, select(2, readPage(which.page)))
  end
end

local function build(kind, text)
  local duration = timer.parseDuration(text)
  if not duration then
    return widget.html(dom.span {
      class = "sb-timer-error",
      dom.text("Timer: use a duration like 25m or 1h30m, not " .. tostring(text)),
    })
  end
  local page, mini = editor.getCurrentPage(), config.get("timers.size", "full") == "mini"
  local total, color = readPage(page)
  local node
  node = dom.div {
    class = mini and "sb-timer sb-timer-mini" or "sb-timer",
    ["data-kind"] = kind,
    ["data-duration"] = tostring(duration),
    ["data-total"] = total,
    ["data-color"] = color,
    dom.div { class = "sb-timer-ring" },
    dom.div {
      class = "sb-timer-details",
      dom.div {
        class = "sb-timer-text",
        dom.div { class = mini and "sb-timer-time" or "sb-timer-heading" },
        dom.div { class = "sb-timer-note" },
      },
      dom.div {
        class = "sb-timer-buttons",
        dom.button { class = "sb-timer-main", onclick = function() pressMain(timerOn(node, editor.getCurrentPage())) end },
        dom.button {
          class = "sb-timer-stop",
          title = "Stop",
          ["aria-label"] = "Stop",
          onclick = function()
            if not isReadOnly() then timer.stop(timerOn(node, editor.getCurrentPage())) end
          end,
        },
      },
    },
  }
  node.querySelector(".sb-timer-ring").innerHTML = ring
    .. (mini and '<span class="sb-timer-kind">' .. kindIcon[kind] .. "</span>" or '<span class="sb-timer-time"></span>')
  node.querySelector(".sb-timer-stop").innerHTML = icons.square
  local now = os.time()
  local phase, state = phaseOf(timerOn(node, page), timer.running(), now)
  if phase == "running" and w.sbTimerPill then w.sbTimerPill.hidden = true end
  show(node, phase, state, now, isReadOnly())
  return widget.htmlBlock(node)
end

--- A timer that counts down, then rings.
--- @param duration string
function timer.countdown(duration) return build("countdown", duration) end

--- A timer that runs until stopped, chiming each time the duration passes.
--- @param duration string
function timer.endless(duration) return build("endless", duration) end

slashCommand.define {
  name = "timer",
  icon = "alarm-clock",
  description = "Insert a countdown timer",
  run = function() editor.insertAtCursor('${timer.countdown("25m|^|")}', false, true) end,
}

slashCommand.define {
  name = "endless-timer",
  icon = "rotate-cw-clock",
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
  onclick = function() timer.showRunning() end,
}
w.document.body.appendChild(w.sbTimerPill)
```

```space-style
.sb-timer,
.sb-timer-pill {
  --timer-color: var(--timer-chosen);
  --timer-panel: var(--modal-background-color);
  --timer-quiet: color-mix(in srgb, var(--root-color) 14%, var(--timer-panel));
  font-family: var(--ui-font);
  font-variant-numeric: tabular-nums;
  color: var(--root-color);
}
.sb-timer[data-kind="endless"][data-color=""],
.sb-timer-pill[data-kind="endless"][data-color=""] {
  --timer-color: var(--tone-success);
}
.sb-timer[data-phase="paused"] {
  --timer-color: var(--subtle-color);
}
.sb-timer[data-phase="ringing"] {
  --timer-color: var(--tone-danger);
}
.sb-timer [hidden],
.sb-timer-pill[hidden] {
  display: none;
}
.sb-timer {
  --timer-ring: 152px;
  --timer-button: 48px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 22px;
  width: fit-content;
  max-width: 100%;
  margin: 8px auto;
  padding: 18px 26px 18px 18px;
  border-radius: 24px;
  background: var(--timer-panel);
  line-height: 1.3;
}
#sb-main .cm-editor .sb-lua-directive-block:has(.sb-timer) {
  border-color: transparent;
}
.sb-timer-ring {
  position: relative;
  flex: none;
  width: var(--timer-ring);
  height: var(--timer-ring);
}
.sb-timer-ring svg {
  display: block;
  width: 100%;
  height: 100%;
}
/* Thick rings reach past the edge of the drawing */
.sb-timer-ring svg,
.sb-timer-pill svg {
  overflow: visible;
}
.sb-timer-track,
.sb-timer-progress {
  fill: none;
  stroke: var(--timer-quiet);
  stroke-width: 1.7;
}
.sb-timer-progress {
  stroke: var(--timer-color);
  stroke-linecap: round;
  transform: rotate(-90deg);
  transform-origin: 18px 18px;
}
.sb-timer-time {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: calc(var(--timer-ring) * 0.245);
  font-weight: 300;
  letter-spacing: -0.02em;
}
.sb-timer-time.sb-timer-long {
  font-size: calc(var(--timer-ring) * 0.175);
}
.sb-timer-heading {
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
}
/* Keeps the card the same width when the heading changes to Paused */
.sb-timer-heading::after {
  content: attr(data-widest);
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
}
.sb-timer-note {
  min-height: 1.3em;
  color: var(--subtle-color);
  font-size: 14px;
  white-space: nowrap;
}
.sb-timer-buttons {
  display: flex;
  gap: 10px;
  min-width: calc(var(--timer-button) * 2 + 10px);
  margin-top: 12px;
}
#sb-main .cm-editor .sb-timer button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--timer-button);
  height: var(--timer-button);
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--timer-quiet);
  color: var(--root-color);
  cursor: pointer;
}
#sb-main .cm-editor .sb-timer button[hidden] {
  display: none;
}
#sb-main .cm-editor .sb-timer .sb-timer-main {
  --button-color: var(--tone-success);
}
#sb-main .cm-editor .sb-timer .sb-timer-stop {
  --button-color: var(--tone-danger);
}
#sb-main .cm-editor .sb-timer :is(.sb-timer-main, .sb-timer-stop) {
  background: color-mix(in srgb, var(--button-color) 22%, var(--timer-panel));
  color: var(--button-color);
}
#sb-main .cm-editor .sb-timer[data-phase="running"] .sb-timer-main {
  --button-color: var(--tone-warning);
}
#sb-main .cm-editor .sb-timer[data-phase="ringing"] .sb-timer-main {
  --button-color: var(--tone-danger);
}
#sb-main .cm-editor .sb-timer button:hover:not(:disabled) {
  filter: brightness(1.1);
}
#sb-main .cm-editor .sb-timer button:focus-visible {
  outline: 2px solid var(--root-color);
  outline-offset: 3px;
}
#sb-main .cm-editor .sb-timer button:disabled {
  opacity: 0.5;
  cursor: default;
}
.sb-timer button svg {
  width: 43%;
  height: 43%;
}
.sb-timer button :is(.lucide-play, .lucide-pause, .lucide-square) {
  fill: currentColor;
}
.sb-timer button .lucide-pause {
  stroke: none;
}
.sb-timer .sb-timer-stop svg {
  width: 32%;
  height: 32%;
}
.sb-timer.sb-timer-mini {
  --timer-ring: 52px;
  --timer-button: 44px;
  gap: 16px;
  padding: 12px 16px;
  border-radius: 20px;
}
.sb-timer-mini .sb-timer-track,
.sb-timer-mini .sb-timer-progress {
  stroke-width: 3;
}
.sb-timer-mini .sb-timer-kind {
  position: absolute;
  inset: 30%;
  color: var(--timer-color);
}
.sb-timer-mini .sb-timer-details {
  display: flex;
  align-items: center;
  gap: 28px;
}
/* Wide enough for an hour or "Chimes in 14:59", so the buttons stay put */
.sb-timer-mini .sb-timer-text {
  min-width: 112px;
}
.sb-timer-mini .sb-timer-time,
.sb-timer-mini .sb-timer-time.sb-timer-long {
  position: static;
  display: block;
  font-size: 30px;
  line-height: 1.1;
}
.sb-timer-mini .sb-timer-note {
  font-size: 13px;
}
.sb-timer-mini .sb-timer-buttons {
  margin-top: 0;
}
.sb-timer-error {
  color: var(--tone-danger);
}
.sb-timer-pill {
  position: fixed;
  right: 16px;
  bottom: calc(40px + env(safe-area-inset-bottom));
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 18px 0 12px;
  border: none;
  border-radius: 22px;
  background: var(--timer-panel);
  box-shadow: 0 2px 10px rgb(0 0 0 / 25%);
  font-size: 17px;
  font-weight: 500;
  cursor: pointer;
}
.sb-timer-pill svg {
  width: 24px;
  height: 24px;
}
.sb-timer-pill .sb-timer-track,
.sb-timer-pill .sb-timer-progress {
  stroke-width: 4;
}
@media (max-width: 480px) {
  .sb-timer {
    --timer-ring: 128px;
    --timer-button: 44px;
    gap: 16px;
    padding: 14px 18px 14px 14px;
  }
}
```
