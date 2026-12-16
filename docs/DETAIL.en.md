# Find in page

Adds a browser-style Ctrl+F find bar to the DeepSeek Harness desktop app, whose Electron shell has no browser find bar at all.

## Usage

| Action | Result |
|---|---|
| `Ctrl+F` / `⌘F` | Opens the bar and focuses the input; pressing again refocuses and selects |
| Typing | Highlights every match on the page and shows `current/total` |
| `Enter` | Next match |
| `Shift+Enter` | Previous match |
| `Esc` | Closes and clears the highlight (while focus is in the bar) |
| `↑` / `↓` / `✕` | Previous / next / close |

Selected text (up to 120 characters) prefills the query, as a browser does. Searches start only after an IME composition ends.

## Scope

- Searches the visible text of the whole page: the conversation, sidebar session titles, settings, previews.
- Text split by inline formatting inside one block is joined before matching, so a phrase broken by bold or code still hits; adjacent paragraphs are never joined into a false match.
- Only matches that actually paint are counted, so hidden or collapsed regions do not inflate the total.

## Known limitations

- Collapsed reasoning and tool-call details are not expanded automatically; expand them first.
- History that has not been loaded into the paged transcript cannot be found, same as a browser find.
- At most 800 matches are collected; beyond that the count reads `800+`.
- Ctrl+F is ignored while a `role="dialog"` modal is open.
- A fullscreen right panel covers the bar: the search still runs behind it.
- Ctrl+F is not registered in Settings → Shortcuts, so it is not listed or rebindable there.

## Installation

- Add this repository in **Settings → Plugins**, or run: `dsh plugin --profile desktop add github:mingxiaren/dsh-find-bar`
- Uninstall by removing "Find in page" in **Settings → Plugins**, or run: `dsh plugin --profile desktop remove @mingxiaren/dsh-find-bar`
