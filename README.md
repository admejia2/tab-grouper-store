# Tab Grouper by Domain & Path (v1.8.1)

Chrome extension (Manifest V3) to search, count, group, tag, close, and organize open tabs across one or all windows — 100% locally with no external servers.

## Features

- **Real-time search & jump:** Filter tabs by title, domain, URL, or tag. Press `Enter` to jump directly to the first matching tab, or click any tab row to bring its window and tab to the front.
- **3 grouping modes:**
  - **Domain only** (e.g. `github.com`)
  - **Domain + `/path`** (first path segment, e.g. `github.com/org`)
  - **By tag (manual, multiple)** — group tabs by custom comma-separated words (no `#` needed)
- **Persistent local multi-tags:** Stored in `chrome.storage.local` keyed by normalized URL (without `#hash`), shared across duplicate tabs and preserved across browser restarts.
- **Right-click quick tagging:** Right-click the **extension icon** or **any web page** → **Apply tag to this tab** to open a compact dialog (`tag-dialog.html`) with clickable chips for existing tags.
- **Window management:**
  - Group a single bucket or all buckets in the current window
  - Move a group (or all groups) into separate windows
  - **Merge into 1 window** to consolidate all open tabs from every window
  - **Ungroup all** tabs at once
- **Duplicate cleanup:** **Keep 1** (prioritizes the active tab) and **Close all** per domain, `/path`, or tag, plus individual `×` close buttons.
- **Built-in quick guide:** Click **? Guide** in the header for an in-app manual and examples.
- **12 languages (`_locales/`):** `en`, `es`, `zh_CN`, `hi`, `ar` (RTL), `pt_BR`, `fr`, `ru`, `ja`, `de`, `ko`, `it`.

## Permissions Used

| Permission | Purpose |
| --- | --- |
| `tabs` | Read open tab titles, URLs, and favicons; activate, move, or close tabs. |
| `tabGroups` | Create, name, color, and ungroup native Chrome tab groups. |
| `storage` | Save manual URL tags locally across browser sessions (`chrome.storage.local`). |
| `contextMenus` | Add the "Apply tag to this tab" right-click option on the extension icon and pages. |

No data is collected, tracked, or transmitted externally.

## Installation / Reloading

1. Unzip the package so `manifest.json` is at the root of your extension folder.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder (or click the reload icon `↻` if updating).
