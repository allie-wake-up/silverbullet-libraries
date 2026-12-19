---
name: Library/allie-wake-up/Stars
tags: meta/library
description: Star pages with a tag, jump to a starred page, and list your starred pages as links.
---

**Stars** marks pages with the tag `star`, so you can find them again quickly. Starred pages get a star icon, unless they set their own.

- **Stars: Toggle** adds the tag to the current page, or removes it.
- **Stars: Find** opens the page picker on your starred pages.

To list your starred pages as links on any page:

```
${stars.list()}
```

# Implementation

```space-lua
-- boot: true
tag.define {
  name = "star",
  icon = "star",
}
```

```space-lua
-- priority: 10
stars = stars or {}

function stars.list()
  return query[[from p = index.pages("star") order by p.name select templates.pageItem(p)]]
end

command.define {
  name = "Stars: Toggle",
  icon = "star",
  requireMode = "rw",
  requireEditor = "page",
  run = function()
    local page = editor.getCurrentPageMeta()
    if table.includes(page.tags, "star") then
      object.update(page, { tags = query[[from t = page.tags where t ~= "star"]] })
      editor.flashNotification("Unstarred")
    else
      table.insert(page.tags, "star")
      object.update(page, { tags = page.tags })
      editor.flashNotification("Starred")
    end
  end
}

command.define {
  name = "Stars: Find",
  icon = "star",
  opensInput = true,
  run = function()
    editor.openNavigator("std.pages", { phrase = "#star " })
  end
}
```