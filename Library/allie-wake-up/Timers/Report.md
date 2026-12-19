---
tags: meta
description: Time logged per day on a page, and per page on a day.
---

Part of [[Library/allie-wake-up/Timers]].

```space-lua
-- priority: 12
timer = timer or {}

local defaultDays = 14
local colors = { "orange", "blue", "green", "purple", "yellow", "aqua", "red" }

local function formatSpent(seconds)
  if seconds < 60 then return seconds .. " s" end
  local hours, minutes = seconds // 3600, seconds % 3600 // 60
  if hours == 0 then return minutes .. " min" end
  return string.format("%d h %02d min", hours, minutes)
end

local function startOfDay(day)
  local year, month, date = tostring(day):match("^(%d%d%d%d)-(%d%d)-(%d%d)$")
  if not year then return nil end
  return os.time { year = tonumber(year), month = tonumber(month), day = tonumber(date), hour = 0, min = 0, sec = 0 }
end

local function formatDay(day)
  if day == date.today() then return "Today" end
  if day == date.yesterday() then return "Yesterday" end
  local sameYear = day:sub(1, 4) == date.today():sub(1, 4)
  return os.date(sameYear and "%a, %b %d" or "%a, %b %d, %Y", startOfDay(day))
end

local function problem(text)
  return widget.html(dom.span { class = "sb-timer-error", dom.text(text) })
end

local function pageLink(page)
  local folder, name = page:match("^(.*/)([^/]+)$")
  return dom.a {
    role = "link",
    tabindex = "0",
    title = page,
    onclick = function(e)
      -- First: waiting before this would let the browser follow the click itself
      e.preventDefault()
      editor.navigate(page, false, e.ctrlKey or e.metaKey)
    end,
    onkeydown = function(e) if e.key == "Enter" then editor.navigate(page) end end,
    folder and dom.span { class = "sb-timer-folder", dom.text(folder) },
    dom.text(name or page),
  }
end

local function firstStart(log)
  local first
  for _, entry in ipairs(type(log) == "table" and log or {}) do
    local start = type(entry) == "table" and entry.start
    if type(start) == "string" and (not first or start < first) then first = start end
  end
  return first or ""
end

-- In the order pages were first timed, so a page keeps its color as others are added
local function pageNumbers()
  local pages = {}
  for _, page in ipairs(query[[from p = index.pages() where p.timeLog]]) do
    table.insert(pages, { name = page.name, first = firstStart(page.timeLog) })
  end
  table.sort(pages, function(a, b)
    if a.first == b.first then return a.name < b.name end
    return a.first < b.first
  end)
  local numbers = {}
  for i, page in ipairs(pages) do numbers[page.name] = i end
  return numbers
end

local function chosenColor(page)
  local name = type(page.timerColor) == "string" and page.timerColor:lower()
  return name and table.includes(colors, name) and name or nil
end

local function automaticColor(number)
  return colors[(number - 1) % #colors + 1]
end

-- Chosen colors come first. Automatic ones repeat after the seventh page: where two meet, the later page takes a free one
local function colorRows(rows)
  local automatic, taken, used = {}, {}, 0
  local function take(row, color)
    row.color = color
    if not taken[color] then used = used + 1 end
    taken[color] = true
  end
  for _, row in ipairs(rows) do
    if row.chosen then take(row, row.chosen) else table.insert(automatic, row) end
  end
  table.sort(automatic, function(a, b) return a.number < b.number end)
  for _, row in ipairs(automatic) do
    local number = row.number
    while used < #colors and taken[automaticColor(number)] do number = number + 1 end
    take(row, automaticColor(number))
  end
end

local function report(title, rows, empty, footnote)
  local total, most = 0, 1
  for _, row in ipairs(rows) do
    total = total + row.seconds
    most = math.max(most, row.seconds)
  end
  local lines = {}
  for _, row in ipairs(rows) do
    table.insert(lines, dom.div {
      class = "sb-timer-row",
      dom.div { class = "sb-timer-label", row.label },
      dom.div {
        class = "sb-timer-bar",
        dom.div { ["data-color"] = row.color, style = string.format("width: %.1f%%", row.seconds / most * 100) },
      },
      dom.div { class = "sb-timer-spent", dom.text(formatSpent(row.seconds)) },
    })
  end
  return widget.htmlBlock(dom.div {
    class = "sb-timer-report",
    dom.div {
      class = "sb-timer-report-title",
      dom.span { dom.text(title) },
      #rows > 0 and dom.span { dom.text(formatSpent(total)) },
    },
    lines,
    #rows == 0 and dom.div { class = "sb-timer-empty", dom.text(empty) },
    footnote and dom.div { class = "sb-timer-empty", dom.text(footnote) },
  })
end

--- Shows the time logged on a page for each day, latest first.
--- @param page? string defaults to the current page
--- @param days? number the most days to show, 14 by default
function timer.byDay(page, days)
  page, days = page or editor.getCurrentPage(), days or defaultDays
  local found = (query[[from p = index.pages() where p.name == page limit 1]])[1]
  if not found then return problem("Timers: there is no page named " .. tostring(page)) end
  local rows, color = {}, chosenColor(found) or automaticColor(pageNumbers()[page] or 1)
  for day, seconds in pairs(timer.secondsByDay(found.timeLog)) do
    table.insert(rows, { day = day, seconds = seconds, color = color, label = dom.text(formatDay(day)) })
  end
  table.sort(rows, function(a, b) return a.day > b.day end)
  local hidden = #rows - days
  while #rows > days do table.remove(rows) end
  return report(
    page == editor.getCurrentPage() and "Time per day" or "Time per day on " .. page,
    rows,
    "No time logged yet",
    hidden > 0 and "Not shown: " .. hidden .. " earlier day" .. (hidden == 1 and "" or "s")
  )
end

--- Shows the time logged on each page on one day, longest first.
--- @param day? string such as "2026-12-19", defaults to today
function timer.byPage(day)
  day = day or date.today()
  if not startOfDay(day) then return problem("Timers: use a day like 2026-12-19, not " .. tostring(day)) end
  local rows, numbers = {}, pageNumbers()
  for _, page in ipairs(query[[from p = index.pages() where p.timeLog]]) do
    local seconds = timer.secondsByDay(page.timeLog)[day]
    if seconds then
      table.insert(rows, { page = page.name, seconds = seconds, number = numbers[page.name] or 1, chosen = chosenColor(page), label = pageLink(page.name) })
    end
  end
  table.sort(rows, function(a, b)
    if a.seconds == b.seconds then return a.page < b.page end
    return a.seconds > b.seconds
  end)
  colorRows(rows)
  local title = "Time per page" .. (({ Today = " today", Yesterday = " yesterday" })[formatDay(day)] or ", " .. formatDay(day))
  return report(title, rows, "No time logged")
end

command.define {
  name = "Timer: Set Color",
  icon = "palette",
  requireMode = "rw",
  requireEditor = "page",
  opensInput = true,
  run = function()
    local options = { { name = "automatic", description = "Let the reports choose" } }
    for _, color in ipairs(colors) do table.insert(options, { name = color }) end
    local picked = editor.filterBox("Color", options, "The color of this page in time reports")
    if not picked then return end
    local name = editor.getCurrentPage()
    local page = { page = name, ref = name, tag = "page", name = name }
    if picked.name == "automatic" then
      object.update(page, {}, { remove = { "timerColor" } })
    else
      object.update(page, { timerColor = picked.name })
    end
  end,
}
```

```space-style
#sb-main .cm-editor .sb-lua-directive-block:has(.sb-timer-report) {
  border-color: transparent;
}
.sb-timer-report {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(60px, 1fr) max-content;
  gap: 10px 16px;
  align-items: center;
  margin: 8px 0;
  padding: 18px 22px;
  border-radius: 20px;
  background: var(--modal-background-color);
  color: var(--root-color);
  font-family: var(--ui-font);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}
.sb-timer-row {
  display: contents;
}
.sb-timer-report-title,
.sb-timer-empty {
  grid-column: 1 / -1;
}
.sb-timer-report-title {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 4px;
  font-size: 17px;
  font-weight: 600;
}
.sb-timer-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-timer-label a {
  color: inherit;
  cursor: pointer;
  text-decoration: none;
}
.sb-timer-label a:hover {
  text-decoration: underline;
}
.sb-timer-folder,
.sb-timer-empty {
  color: var(--subtle-color);
}
.sb-timer-bar > div {
  min-width: 4px;
  height: 10px;
  border-radius: 0 4px 4px 0;
  background: var(--everforest-orange, var(--tone-warning));
}
.sb-timer-bar > [data-color="blue"] {
  background: var(--everforest-blue, var(--tone-info));
}
.sb-timer-bar > [data-color="green"] {
  background: var(--everforest-green, var(--tone-success));
}
.sb-timer-bar > [data-color="purple"] {
  background: var(--everforest-purple, color-mix(in srgb, var(--tone-info), var(--tone-danger)));
}
.sb-timer-bar > [data-color="yellow"] {
  background: var(--everforest-yellow, color-mix(in srgb, var(--tone-warning), var(--tone-success)));
}
.sb-timer-bar > [data-color="aqua"] {
  background: var(--everforest-aqua, color-mix(in srgb, var(--tone-info), var(--tone-success)));
}
.sb-timer-bar > [data-color="red"] {
  background: var(--everforest-red, var(--tone-danger));
}
.sb-timer-spent {
  text-align: right;
}
```
