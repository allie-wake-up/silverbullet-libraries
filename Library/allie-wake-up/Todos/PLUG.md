---
name: Library/allie-wake-up/Todos/PLUG
tags: meta/library
description: Todos as pages, with due dates, priorities and repeats. Turn any task into a todo, link to it with a live title, and browse, complete and archive todos.
files:
  - todos.plug.js
---

**Todos** keeps each todo on its own page, so it has room for notes and can be linked to from anywhere. Use plain tasks for small things, and turn one into a todo when it needs a due date, a repeat or notes.

# Using it

| Command                      | Does                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `Todo: New`                  | Asks for a title, then creates and opens the todo                               |
| `Todo: From Task`            | Turns the task under the cursor into a todo and puts a link in its place        |
| `Todo: Insert Link`          | Picks a todo and inserts a link to it                                           |
| `Todo: Complete`             | Completes the open todo                                                         |
| `Todo: Undo Completion`      | Takes back the last completion made on this device                              |
| `Todo: Rename Page to Title` | Renames the page after a change of title, updating links                        |
| `Todos: Browse`              | Lists todos by title, in a modal, a sidebar or the bottom panel                 |
| `Todos: Archive Completed`   | Moves todos completed more than 10 days ago to `Todos/Completed/`, after asking |

A todo is a page tagged `todo`, and its text is the notes:

```yaml
tags: todo
title: Water the plants
completed: false
due: 2026-12-20T09:00
priority: high
repeat: every week
```

Only `title` and `completed` are required. `due` is a date, or a date and a time. `priority` is `high`, `medium` or `low`. The page shows these as a header; pick **Edit source** in its menu for the YAML.

Every page tagged `todo` becomes a todo, including ones you already have. Todos stay out of the page picker, the space tree and link completion, so they don't crowd your pages. Find them with **Todos: Browse**, or in the page picker's All segment.

**Repeating.** Completing a repeating todo moves `due` to the next date after both today and the current one, and logs the time in `completions`. These phrases work:

- `every day`, `every 2 weeks`, `every month`, `every year`
- `every week on Mon, Thu`
- `every month on the 15th`, `every month on the last Fri`
- any of them with an end: `every week until 2027-03-01`, `every day for 10 times`

**Links.** A link inserted by these commands shows a checkbox with the todo's current title and due date, struck through once it's completed. Ticking it updates it right away; changes made elsewhere show when you reopen the note. Renaming or moving the page keeps the link working.

# Queries

`templates.todoItem` shows a todo with a working checkbox, and the tasks on its page as subtasks you can tick. Use it with `template.each` so the todos make one list.

Open todos, soonest first, and by priority within each day (high, medium, none, low):

```markdown
${template.each(query[[
  from t = index.pages("todo")
  where not t.completed and not t.deleted
  order by todos.sortKey(t), t.title
]], templates.todoItem)}
```

For another list, change the `where` line:

| Todos       | `where`                                                                            |
| ----------- | ---------------------------------------------------------------------------------- |
| Overdue     | `not t.completed and not t.deleted and t.due and t.due:sub(1, 10) < date.today()`  |
| Due today   | `not t.completed and not t.deleted and t.due and t.due:sub(1, 10) == date.today()` |
| In one list | `not t.completed and not t.deleted and t.list == "Personal"`                       |

`repeat` is a reserved word in Lua: write `t["repeat"]` in a query.

# Settings

In Configuration → **Todos**, or in [[Library/Config]]:

```lua
config.set("todos.archiveAfterDays", 30)
config.set("todos.timeZone", "Europe/Amsterdam")
```

The time zone is used when completing and archiving; without one, they use the device's. `date.today()` in a query always uses the device's.

# Implementation

Todos is a plug, `todos.plug.js`, built from the TypeScript next to this page: `src/names.ts` names pages, `src/repeat.ts` reads repeat phrases and finds the next date, `src/todo.ts` decides what completing, undoing and archiving change, and `src/todos.ts` does it through SilverBullet's syscalls. Build it from the repository root with `npm install` and `npm run build`; `npm test` runs the tests.

The compiled plug includes [ical.js](https://github.com/kewisch/ical.js) (MPL-2.0), which works out repeating dates.

The tag, the settings and everything shown are Space Lua.

```space-lua
-- boot: true
-- priority: 10
config.defineCategory {
  name = "Todos",
  description = "The Todos library.",
  priority = 0,
}

config.define("todos", {
  type = "object",
  properties = {
    archiveAfterDays = { type = "number", default = 10, ui = { category = "Todos", label = "Archive todos completed more than this many days ago" } },
    timeZone = { type = "string", default = "", ui = { category = "Todos", label = "Time zone, such as Europe/Amsterdam (empty: the device's)" } },
  },
})

tag.define {
  name = "todo",
  icon = "square-check",
  pageDecoration = { hide = true },
  schema = {
    type = "object",
    properties = {
      title = schema.string(),
      completed = schema.boolean(),
      due = { type = "string", pattern = "^\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2})?$" },
      priority = schema.enum { "high", "medium", "low" },
      list = schema.string(),
      ["repeat"] = schema.string(),
      completedAt = schema.string(),
      completions = schema.array("string"),
      uid = schema.string(),
    },
    required = { "title", "completed" },
  },
  transform = function(o)
    if type(o.title) == "string" and o.title ~= "" then
      o.displayName = o.title
    end
    o.pageDecoration = o.pageDecoration or {}
    o.pageDecoration.icon = o.pageDecoration.icon or (o.completed == true and "square-check" or "square")
    return o
  end,
  renderFrontmatter = function(page, ctx)
    return todos.header(page, ctx)
  end,
}
```

```space-lua
-- priority: 10
todos = todos or {}

local dueOf = function(t)
  return type(t.due) == "string" and (t.due:gsub("T", " ")) or nil
end

local priorities = { "high", "medium", "low" }
local priorityRanks = { high = 1, medium = 2, low = 4 }
local noPriorityRank = 3

--- Sorts todos by due day, then priority, then due time.
--- @param t todo
function todos.sortKey(t)
  local due = dueOf(t) or "9999"
  return due:sub(1, 10) .. " " .. (priorityRanks[t.priority] or noPriorityRank) .. " " .. due
end

function todos.shortId(uid)
  if type(uid) ~= "string" then return nil end
  local plain = uid:gsub("[^%w]", "")
  return plain:sub(1, 8):lower()
end

-- Editor: Toggle Read Only Mode leaves system.getMode() at "rw"
local function isReadOnly()
  return system.getMode() == "ro" or editor.getUiOption("forcedROMode") == true
end

local function checkboxNode(page, completed, readOnly, onToggled)
  return dom.input {
    type = "checkbox",
    class = "sb-todo-checkbox",
    ["aria-label"] = "Completed",
    checked = completed and "checked" or nil,
    disabled = readOnly and "disabled" or nil,
    -- Inside a link, either of these would open the page
    onclick = function(e) e.stopPropagation() end,
    ontouchend = function(e) e.stopPropagation() end,
    onchange = function(e)
      -- The page decides what shows: a refused or repeating completion leaves it open
      e.target.checked = completed
      e.target.blur()
      if isReadOnly() then return end
      system.invokeFunction("todos.toggleCompleted", page)
      if onToggled then onToggled() end
    end,
  }
end

-- In 3.0.1 a checkbox keeps clicks near it from SilverBullet, so a link beside one opens its page itself
local function opener(page)
  return function(e)
    -- First: anything that waits before this is too late to stop the browser reloading the app
    e.preventDefault()
    if not e.altKey then
      editor.navigate(page, false, e.ctrlKey or e.metaKey)
    end
  end
end

local function labelNode(t)
  local due = not t.completed and dueOf(t)
  local node
  node = dom.span {
    class = "sb-todo-label",
    onclick = opener(t.name),
    checkboxNode(t.name, t.completed == true, isReadOnly(), function()
      -- Not from the index, which may not have the change yet
      local fresh = index.extractFrontmatter(space.readPage(t.name)).frontmatter
      fresh.name = t.name
      node.replaceWith(labelNode(fresh))
    end),
    dom.span { class = t.completed and "sb-todo-completed" or nil, dom.text(t.title or t.name) },
    due and dom.span { class = "sb-todo-meta", dom.text(" · " .. due) },
  }
  return node
end

--- The live text of a link to a todo, found by the start of its uid.
--- @param id string
function todos.label(id)
  local t = (query[[
    from t = index.pages("todo")
    where todos.shortId(t.uid) == id
    limit 1
  ]])[1]
  if not t then
    return widget.html(dom.span { class = "sb-todo-missing", dom.text("Missing todo " .. id) })
  end
  return widget.html(labelNode(t))
end

local function priorityChip(t)
  if not t.priority then return nil end
  return dom.span { class = "sb-todo-priority", ["data-priority"] = t.priority, dom.text(t.priority) }
end

-- No href: a click SilverBullet misses would reload the app
local function rowLink(t)
  local open = opener(t.name)
  return dom.a {
    class = "sb-wiki-link sb-todo-link",
    role = "link",
    tabindex = "0",
    title = t.name,
    onclick = open,
    onkeydown = function(e) if e.key == "Enter" then open(e) end end,
    dom.text(tostring(t.title or t.name)),
  }
end

--- Renders a todo as a list item with a working checkbox.
--- @param t todo
-- In 3.0.1 a list with a todo checkbox keeps SilverBullet from opening the links in it, so the browser reloads the app
js.window.sbTodosOpen = function(ref) editor.navigate(ref) end
js.window.eval([==[
  if (!window.sbTodosLinks) {
    window.sbTodosLinks = true;
    window.addEventListener("click", (e) => {
      if (e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = e.target instanceof Element ? e.target.closest("a[data-ref]") : null;
      const slot = link && link.closest(".sb-slot");
      if (!slot || !slot.querySelector(".sb-todo-checkbox")) return;
      e.preventDefault();
      e.stopPropagation();
      window.sbTodosOpen(link.dataset.ref);
    }, true);
  }
]==])

-- As link text: no nested links, and no ${ to run
local function plainText(s)
  return (s:gsub("%[%[[^%]|]*|([^%]]*)%]%]", "%1")
    :gsub("%[%[([^%]]*)%]%]", "%1")
    :gsub("%[", "(")
    :gsub("%]", ")")
    :gsub("|", "/")
    :gsub("%$%{", "$ {"))
end

-- The link to each task is what lets SilverBullet toggle it from here
local function subtaskLines(page)
  local tasks = query[[from k = index.tasks() where k.page == page order by k.pos]]
  local depth = {}
  local lines = {}
  for _, k in ipairs(tasks) do
    depth[k.ref] = k.parent and (depth[k.parent] or 0) + 1 or 1
    local name = k.name ~= "" and plainText(k.name) or "…"
    table.insert(lines, string.rep("    ", depth[k.ref]) .. "* [" .. k.state .. "] [[" .. k.ref .. "|" .. name .. "]]\n")
  end
  return table.concat(lines)
end

function templates.todoItem(t)
  local line = "* "
    .. widget.html(checkboxNode(t.name, t.completed, isReadOnly()))
    .. " " .. widget.html(rowLink(t))
  local chip = priorityChip(t)
  if chip then line = line .. " " .. widget.html(chip) end
  local meta = {}
  if dueOf(t) then table.insert(meta, dueOf(t)) end
  if t.list then table.insert(meta, t.list) end
  if #meta > 0 then
    line = line .. " " .. widget.html(dom.span { class = "sb-todo-meta", dom.text(table.concat(meta, " · ")) })
  end
  return line .. "\n" .. subtaskLines(t.name)
end

local function field(label, key, input)
  return dom.label {
    class = "sb-todo-field",
    ["data-key"] = key,
    dom.span { class = "sb-todo-field-label", dom.text(label) },
    input,
  }
end

local function setter(ctx, key, clean)
  return function(value)
    if type(value) == "string" then
      value = string.trim(value)
      if clean then value = clean(value) end
    end
    local ok, err = pcall(function()
      if value == nil or value == "" then
        ctx.remove(key)
      else
        ctx.set(key, value)
      end
    end)
    if not ok then editor.flashNotification(tostring(err), "error") end
  end
end

local function dueInput(ctx)
  local due = type(ctx.values.due) == "string" and ctx.values.due or ""
  local date, time = due:sub(1, 10), due:sub(12, 16)
  local set = setter(ctx, "due")
  -- Kept up to date here, as the header may not render again between the two inputs
  local function save()
    set(date ~= "" and (time ~= "" and date .. "T" .. time or date) or nil)
  end
  return dom.span {
    class = "sb-todo-due",
    widgets.dateInput {
      value = date,
      placeholder = "YYYY-MM-DD",
      readOnly = ctx.readOnly,
      onChange = function(picked)
        date = picked or ""
        if date == "" then time = "" end
        save()
      end,
    },
    (date ~= "" and not ctx.readOnly or time ~= "") and dom.input {
      type = "time",
      class = "sb-todo-time",
      ["aria-label"] = "Due time",
      value = time,
      disabled = ctx.readOnly and "disabled" or nil,
      onchange = function(e)
        if date == "" then return end
        time = e.target.value:sub(1, 5)
        save()
      end,
    },
  }
end

function todos.header(page, ctx)
  local v = ctx.values
  local ok, info = pcall(system.invokeFunction, "todos.headerInfo", page.name, v)
  if not ok then info = { warnings = {}, nameMatches = true } end

  local warnings = {}
  for _, warning in ipairs(info.warnings) do
    table.insert(warnings, dom.div { class = "sb-todo-warning", dom.text(warning) })
  end

  return widget.htmlBlock(dom.div {
    class = "sb-todo-header",
    dom.div {
      class = "sb-todo-title",
      ["data-key"] = "title",
      checkboxNode(page.name, v.completed == true, ctx.readOnly),
      widgets.textInput {
        value = v.title,
        placeholder = "Title",
        links = false,
        readOnly = ctx.readOnly,
        onChange = setter(ctx, "title"),
      },
    },
    dom.div {
      class = "sb-todo-fields",
      field("Due", "due", dueInput(ctx)),
      field("Priority", "priority", widgets.selectInput {
        value = v.priority,
        options = priorities,
        readOnly = ctx.readOnly,
        onChange = setter(ctx, "priority"),
      }),
      field("Repeat", "repeat", widgets.textInput {
        value = v["repeat"],
        placeholder = "every week",
        links = false,
        readOnly = ctx.readOnly,
        onChange = setter(ctx, "repeat"),
      }),
      v.list and field("List", "list", dom.span { dom.text(v.list) }),
    },
    warnings,
    not info.nameMatches and not ctx.readOnly and dom.button {
      class = "sb-todo-rename",
      onclick = function() editor.invokeCommand("Todo: Rename Page to Title") end,
      dom.text("Rename page to match"),
    },
  })
end

local function allTodos()
  return query[[
    from t = index.pages("todo")
    where not t.deleted
    order by todos.sortKey(t), t.title
  ]]
end

local row = {
  primary = function(t) return t.title or t.name end,
  decorations = function(t)
    local chips = {}
    if t.priority then table.insert(chips, { text = t.priority, position = "right" }) end
    if t.list then table.insert(chips, { text = t.list, position = "right" }) end
    if dueOf(t) then table.insert(chips, { text = dueOf(t), position = "right" }) end
    return chips
  end,
  icon = function(t) return t.completed and "square-check" or "square" end,
  cssClass = function(t) return t.completed and "sb-todo-completed" or "" end,
}

view.define {
  name = "todos.browse",
  title = "Todos",
  command = "Todos: Browse",
  dock = "modal",
  supportedDocks = { "modal", "lhs", "rhs", "bhs" },
  placeholder = "Todo",
  refreshOn = { "index" },
  source = allTodos,
  filter = { fields = { title = 1 } },
  presentation = { mode = "list", row = row },
  segments = {
    { label = "Open", default = true, where = function(t) return not t.completed end },
    { label = "Completed", where = function(t) return t.completed == true end },
    { label = "All" },
  },
  actions = {
    {
      icon = "square-check",
      label = "Complete or reopen",
      requireMode = "rw",
      run = function(t) system.invokeFunction("todos.toggleCompleted", t.name) end,
    },
  },
  onSelect = function(t) editor.navigate(t.name) end,
}

command.define {
  name = "Todo: Insert Link",
  icon = "link",
  requireMode = "rw",
  opensInput = true,
  run = function()
    local picked = view.pick {
      title = "Link to a todo",
      source = allTodos,
      filter = { fields = { title = 1 } },
      presentation = { row = row },
      onSelect = function() end,
    }
    if picked then
      editor.insertAtCursor(system.invokeFunction("todos.linkTo", picked.name))
    end
  end,
}

command.define {
  name = "Todos: Archive Completed",
  icon = "archive",
  requireMode = "rw",
  run = function()
    system.invokeFunction("todos.archiveCompleted", query[[
      from t = index.pages("todo")
      where t.completed and not t.deleted
      select { name = t.name, title = t.title, uid = t.uid, completed = t.completed, completedAt = t.completedAt }
    ]])
  end,
}
```

```space-style
.sb-todo-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sb-todo-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 1.3em;
  font-weight: 600;
}
.sb-todo-title > :last-child {
  flex: 1;
  min-width: 0;
}
.sb-todo-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
}
.sb-todo-field {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}
.sb-todo-field-label {
  flex-shrink: 0;
  white-space: nowrap;
}
.sb-todo-field-label,
.sb-todo-meta {
  color: var(--subtle-color);
  font-size: 0.9em;
}
.sb-todo-completed {
  color: var(--subtle-color);
  text-decoration: line-through;
}
.sb-todo-warning,
.sb-todo-missing {
  color: #d97706;
}
.sb-wiki-link:has(.sb-todo-label) > .sb-page-decoration-icon {
  display: none;
}
/* A real checkbox, drawn as the page icons square and square-check */
input.sb-todo-checkbox[type="checkbox"] {
  appearance: none;
  border: none;
  border-radius: 50%;
  background: var(--ui-accent-color);
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect width='18' height='18' x='3' y='3' rx='2'/%3E%3C/svg%3E") center / contain no-repeat;
  cursor: pointer;
}
input.sb-todo-checkbox[type="checkbox"]:checked {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect width='18' height='18' x='3' y='3' rx='2'/%3E%3Cpath d='m9 12 2 2 4-4'/%3E%3C/svg%3E");
}
input.sb-todo-checkbox[type="checkbox"]::after {
  content: none;
}
/* The mask hides the usual focus ring */
input.sb-todo-checkbox[type="checkbox"]:focus-visible {
  transform: scale(1.3);
}
input.sb-todo-checkbox[type="checkbox"]:disabled {
  cursor: default;
}
input.sb-todo-checkbox[type="checkbox"],
#sb-main .cm-editor input.sb-todo-checkbox[type="checkbox"] {
  width: 1.1em;
  height: 1.1em;
  margin: 0;
  vertical-align: -0.18em;
}
#sb-main .cm-editor .sb-todo-label > input.sb-todo-checkbox[type="checkbox"] {
  margin-right: 0.25em;
}
.sb-todo-link {
  cursor: pointer;
}
.sb-todo-due {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.sb-todo-time {
  font: inherit;
  color: inherit;
  background: transparent;
  border: none;
}
.sb-todo-priority {
  font-size: 0.8em;
  padding: 0 6px;
  border: 1px solid currentColor;
  border-radius: 8px;
}
.sb-todo-priority[data-priority="high"] {
  color: #d97706;
}
.sb-todo-priority[data-priority="medium"] {
  color: #3b82f6;
}
.sb-todo-priority[data-priority="low"] {
  color: var(--subtle-color);
}
.sb-todo-rename {
  align-self: flex-start;
}
```
