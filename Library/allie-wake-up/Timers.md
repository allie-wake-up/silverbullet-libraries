---
name: Library/allie-wake-up/Timers
tags: meta/library
description: A timer on any page that keeps running while you visit other pages, sounds an alarm, and logs when it ran in the page's frontmatter.
files:
- Timers/Clock.md
- Timers/Storage.md
- Timers/Log.md
- Timers/Color.md
- Timers/Sound.md
- Timers/Runner.md
- Timers/Display.md
- Timers/Report.md
---

**Timers** puts a timer on a page. It keeps running while you visit other pages, and the page's frontmatter logs when it ran.

# Using it

| Slash command    | Inserts                     | Does                                              |
| ---------------- | --------------------------- | ------------------------------------------------- |
| `/timer`         | `${timer.countdown("25m")}` | Counts down, then rings for up to a minute         |
| `/endless-timer` | `${timer.endless("15m")}`   | Runs until you stop it, chiming every 15 minutes   |

Change the duration in the text: `90s`, `25m` and `1h30m` all work.

**Pause** keeps your place and **Stop** resets the timer. Only one timer runs at a time: starting another pauses the first. When the running timer is out of view, a button in the corner shows it and takes you back to it.

A page can have several timers, as long as they differ in kind or length: two alike run as one. If you change a timer's length while it runs, it keeps running in the corner, and clicking it there pauses it.

Closing SilverBullet stops the timer. Its log entry appears about 15 seconds after you next open SilverBullet. Reloading doesn't stop it.

# The log

Each stretch between starting and pausing or stopping is logged in local time:

```yaml
timeLog:
  - start: '2026-12-19T09:00:00'
    end: '2026-12-19T09:25:00'
```

Two reports show it. Type `/timer-days` or `/timer-pages` to insert one, or write it yourself:

| Expression                         | Shows                                                          |
| ---------------------------------- | -------------------------------------------------------------- |
| `${timer.byDay()}`                 | Time spent on this page each day, for the latest 14 days logged |
| `${timer.byDay("Project brief")}`  | The same for another page; a number after the name sets the days |
| `${timer.byPage()}`                | Time spent on each page today                                  |
| `${timer.byPage("2026-12-18")}`    | The same for another day                                       |

They update a few seconds after a timer is paused or stopped. Time past midnight counts toward the next day.

Each page gets its own color from your theme, repeating after seven pages. To choose one yourself, run **Timer: Set Color** on the page, or add it to the frontmatter: `orange`, `blue`, `green`, `purple`, `yellow`, `aqua` or `red`.

```yaml
timerColor: blue
```

Timers on the page use it too. Without one, countdowns are orange and endless timers green.

For a query of your own, `timer.totalLogged(p.timeLog)` is a page's total in seconds and `timer.secondsByDay(p.timeLog)["2026-12-18"]` its time on one day:

```markdown
${query[[
  from p = index.pages()
  where p.timeLog
  select { Page = "[[" .. p.name .. "]]", Time = timer.formatTime(timer.totalLogged(p.timeLog)) }
]]}
```

# Settings

In Configuration → **Timers**, or in [[Library/Config]], `mini` shows timers as a small card that fits between paragraphs:

```lua
config.set("timers.size", "mini")
```

# Implementation

- [[Library/allie-wake-up/Timers/Clock|Clock]]: durations and time calculations
- [[Library/allie-wake-up/Timers/Storage|Storage]]: what the device remembers
- [[Library/allie-wake-up/Timers/Log|Log]]: merging and writing `timeLog`
- [[Library/allie-wake-up/Timers/Color|Color]]: the colors a page can choose
- [[Library/allie-wake-up/Timers/Sound|Sound]]: the ring and the chime
- [[Library/allie-wake-up/Timers/Runner|Runner]]: start, pause, stop, the one-second tick, closing and renames
- [[Library/allie-wake-up/Timers/Display|Display]]: the timer on a page, the button on other pages, slash commands and styles
- [[Library/allie-wake-up/Timers/Report|Report]]: time per day and per page
