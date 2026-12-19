---
tags: meta
description: The ring and the chime.
---

Part of [[Library/allie-wake-up/Timers]].

```space-lua
-- priority: 15
timer = timer or {}

timer.ringSeconds = 60

local w = js.window
local volume = 0.2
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
    local oscillator, gain = tone(context, 880, timer.ringSeconds)
    w.sbTimerRing = oscillator
    for second = 0, timer.ringSeconds - 1 do
      for _, beep in ipairs { 0, 0.3 } do
        gain.setValueAtTime(volume, at + second + beep)
        gain.setValueAtTime(0, at + second + beep + 0.15)
      end
    end
  end)
end
```
