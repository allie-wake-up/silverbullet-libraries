---
tags: meta
description: The colors a page can choose for its timer and its bars in reports.
---

Part of [[Library/allie-wake-up/Timers]].

```space-lua
-- priority: 15
timer = timer or {}

timer.colors = { "orange", "blue", "green", "purple", "yellow", "aqua", "red" }

--- The color a page has chosen in its frontmatter, or nil.
--- @param page table a page or its frontmatter
function timer.chosenColor(page)
  local name = type(page.timerColor) == "string" and page.timerColor:lower()
  return name and table.includes(timer.colors, name) and name or nil
end

command.define {
  name = "Timer: Set Color",
  icon = "palette",
  requireMode = "rw",
  requireEditor = "page",
  opensInput = true,
  run = function()
    local options = { { name = "automatic", description = "The usual timer color, and the reports choose" } }
    for _, color in ipairs(timer.colors) do table.insert(options, { name = color }) end
    local picked = editor.filterBox("Color", options, "The color of this page's timer and its bars in time reports")
    if not picked then return end
    local name = editor.getCurrentPage()
    local page = { page = name, ref = name, tag = "page", name = name }
    if picked.name == "automatic" then
      object.update(page, {}, { remove = { "timerColor" } })
    else
      object.update(page, { timerColor = picked.name })
    end
    timer.refreshFromPage()
  end,
}
```

```space-style
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div) {
  --timer-chosen: var(--everforest-orange, var(--tone-warning));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="blue"] {
  --timer-chosen: var(--everforest-blue, var(--tone-info));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="green"] {
  --timer-chosen: var(--everforest-green, var(--tone-success));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="purple"] {
  --timer-chosen: var(--everforest-purple, color-mix(in srgb, var(--tone-info), var(--tone-danger)));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="yellow"] {
  --timer-chosen: var(--everforest-yellow, color-mix(in srgb, var(--tone-warning), var(--tone-success)));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="aqua"] {
  --timer-chosen: var(--everforest-aqua, color-mix(in srgb, var(--tone-info), var(--tone-success)));
}
:is(.sb-timer, .sb-timer-pill, .sb-timer-bar > div)[data-color="red"] {
  --timer-chosen: var(--everforest-red, var(--tone-danger));
}
```
