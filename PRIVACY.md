# Privacy Policy — Tab Grouper by Domain & Path

Last updated: December 17, 2026

## Overview
**Tab Grouper by Domain & Path** is a Chrome extension designed to search, count, group, tag, close, and organize open browser tabs across one or all windows. It operates **100% locally** in your browser and does **not** use external backend servers, analytics trackers, or third-party data collection.

## Data Collection and Sharing
- **No personal or browsing data collected:** Tab Grouper does not collect, log, transmit, or sell personal information, browsing history, credentials, financial data, location data, or user activity to external servers or third parties.
- **No third-party transfers:** Data is never shared with or sold to third parties.

## Local Storage (`chrome.storage.local`)
- When you assign manual tags to a URL (via the extension popup, the right-click menu, or the tag dialog), those tags are stored **exclusively on your local device** using `chrome.storage.local`, keyed by normalized URL (excluding `#` fragments).
- Tags remain available across browser restarts and are removed if you clear them, clear extension storage, or uninstall the extension.

## Permissions Used
- **`tabs`**: Reads titles, URLs, and favicons of open tabs so you can search, group, activate, move between windows, merge into one window, or close duplicate tabs locally.
- **`tabGroups`**: Creates, names, colors, and ungroups native Chrome tab groups when organizing tabs.
- **`storage`**: Persists user-created manual URL tags locally in `chrome.storage.local` across sessions.
- **`contextMenus`**: Adds the right-click *"Apply tag to this tab"* option on the extension icon and web pages.

## Optional Voluntary Support
Tab Grouper is free to use. Any support link (such as PayPal) is strictly optional and opens an external site only when you explicitly click it.

## Contact and Support
If you have questions or need support regarding this extension or its privacy practices, please open an issue at:
https://github.com/admejia2/tab-grouper-store/issues
