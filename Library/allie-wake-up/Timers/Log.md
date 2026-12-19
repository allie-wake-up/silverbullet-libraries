---
tags: meta
description: Merging entries into a page's timeLog and writing them.
---

Part of [[Library/allie-wake-up/Timers]].

Entries, as a page holds them:

```space-lua
-- priority: 20
timer = timer or {}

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

--- Adds up the seconds in a page's timeLog for each day, splitting entries at midnight.
--- @param log table
--- @return table seconds keyed by day, such as "2026-12-19"
function timer.secondsByDay(log)
  local days = {}
  if type(log) ~= "table" then return days end
  for _, entry in ipairs(log) do
    local from = type(entry) == "table" and readTime(entry.start)
    local to = type(entry) == "table" and readTime(entry["end"])
    while from and to and from < to do
      local date = os.date("*t", from)
      local midnight = os.time { year = date.year, month = date.month, day = date.day + 1, hour = 0, min = 0, sec = 0 }
      local day, stop = os.date("%Y-%m-%d", from), math.min(to, midnight)
      days[day] = (days[day] or 0) + stop - from
      from = stop
    end
  end
  return days
end
```

Writing the log. Entries wait on the device until their page is written:

```space-lua
-- priority: 15
timer = timer or {}

local flushing, flushAgain = false, false

function timer.readFrontmatter(page)
  local text = editor.getCurrentPage() == page and editor.getText() or space.readPage(page)
  return index.extractFrontmatter(text).frontmatter
end

function timer.readLog(page)
  return timer.readFrontmatter(page).timeLog
end

local function frontmatterEnd(text)
  local range = index.extractFrontmatter(text).frontmatter.range
  return range and range[2] or 0
end

-- A cursor left inside new frontmatter would open it as YAML
local function keepCursorOutOfFrontmatter(update)
  local text, cursor = editor.getText(), editor.getCursor()
  local wasOutside = cursor >= frontmatterEnd(text)
  update()
  local updated = editor.getText()
  if wasOutside and editor.getCursor() < frontmatterEnd(updated) then
    editor.moveCursor(cursor + #updated - #text)
  end
end

local function write(entry)
  local log = timer.mergeEntry(timer.readLog(entry.page), { start = entry.start, ["end"] = entry["end"] })
  local function update()
    object.update({ page = entry.page, ref = entry.page, tag = "page", name = entry.page }, { timeLog = log })
  end
  if editor.getCurrentPage() == entry.page then
    keepCursorOutOfFrontmatter(update)
  else
    update()
  end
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
  if timer.refreshFromPage then timer.refreshFromPage() end
end

function timer.record(page, from, to)
  local entries = timer.pending()
  table.insert(entries, { page = page, start = timer.stamp(from), ["end"] = timer.stamp(to) })
  timer.setPending(entries)
  timer.flush()
end
```
