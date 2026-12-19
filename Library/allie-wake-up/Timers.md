---
name: Library/allie-wake-up/Timers
tags: meta/library
description: A timer on any page that keeps running while you visit other pages, sounds an alarm, and logs when it ran in the page's frontmatter.
files:
- Timers/Clock.md
- Timers/Storage.md
- Timers/Log.md
- Timers/Sound.md
- Timers/Runner.md
- Timers/Display.md
---

**Timers** puts a timer on a page. It keeps running while you visit other pages, and the page's frontmatter logs when it ran.

# Using it

| Slash command    | Inserts                     | Does                                              |
| ---------------- | --------------------------- | ------------------------------------------------- |
| `/timer`         | `${timer.countdown("25m")}` | Counts down, then rings for up to a minute         |
| `/endless-timer` | `${timer.endless("15m")}`   | Runs until you stop it, chiming every 15 minutes   |

Change the duration in the text: `90s`, `25m` and `1h30m` all work.

**Pause** keeps your place and **Stop** resets the timer. A page has one timer, and only one timer runs at a time: starting another pauses the first. On other pages, a button in the corner shows the running timer and takes you back to it.

Closing SilverBullet stops the timer. Its log entry appears about 15 seconds after you next open SilverBullet. Reloading doesn't stop it.

# The log

Each stretch between starting and pausing or stopping is logged in local time:

```yaml
timeLog:
  - start: '2026-12-19T09:00:00'
    end: '2026-12-19T09:25:00'
```

Time logged on each page:

```markdown
${query[[
  from p = index.pages()
  where p.timeLog
  select { Page = "[[" .. p.name .. "]]", Time = timer.formatTime(timer.totalLogged(p.timeLog)) }
]]}
```

# Implementation

- [[Library/allie-wake-up/Timers/Clock|Clock]]: durations and time calculations
- [[Library/allie-wake-up/Timers/Storage|Storage]]: what the device remembers
- [[Library/allie-wake-up/Timers/Log|Log]]: merging and writing `timeLog`
- [[Library/allie-wake-up/Timers/Sound|Sound]]: the ring and the chime
- [[Library/allie-wake-up/Timers/Runner|Runner]]: start, pause, stop, the one-second tick, closing and renames
- [[Library/allie-wake-up/Timers/Display|Display]]: the timer on a page, the button on other pages, slash commands and styles
