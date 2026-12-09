# <img src='Workflow/icon.png' width='45' align='center' alt='icon'> Crack Browser Companion — An Alfred Workflow

Search for tabs, folders and Spaces in the [Crack Browser](https://github.com/April-June-August/Crack-Browser) and switch to them from Alfred.

[➡️ Download the latest release](../../releases/latest)

This workflow is the Crack edition of [Arc Browser Companion](https://github.com/April-June-August/Arc-Browser-Companion). It reads everything through Crack's AppleScript dictionary, so it stays fast even with thousands of tabs open.

## Features

- Search across multiple Crack windows and Spaces

- Support for different tab types (Favorites, Pinned, Unpinned) and folders, nested folders included

- Space navigation support

- Close tabs, copy their URL or title without leaving Alfred

- Result caching for faster searches

- Configurable search scope

- Different match mode for different languages

- Customizable keyboard shortcuts

- Show open tab counts as a quit confirmation

## Requirements

- [Alfred 5](https://www.alfredapp.com) with the [Powerpack](https://www.alfredapp.com/powerpack/)
- Crack installed at `/Applications/Crack.app`

The first search asks for permission to let Alfred control Crack. Click **Allow**. If you clicked Don't Allow, turn Alfred on again for Crack in System Settings › Privacy & Security › Automation.

## Configuration

**Search Settings**

| Option | Description | Default |
|--------|-------------|---------|
| `Search Keyword` | Activation keyword for search | `cracktabs` |
| `Include Favorites` | Include Favorites (top tabs shared by every Space) | Enabled |
| `Include Pinned Tabs` | Include Pinned Tabs | Enabled |
| `Include Unpinned Tabs` | Include Unpinned Tabs | Enabled |
| `Include Spaces` | Show Spaces in the result | Enabled |
| `Include Folders` | Show folders in the result | Enabled |
| `Match Mode` | Tokenized Mode or Substring Mode | Tokenized Mode |

Under Tokenized Mode, ‘My Family Photos’ matches the queries ‘My Family Photos’, ‘Photos Family’ and ‘Ph Fa’. Substring Mode handles Chinese and Japanese better: ‘東京大学’ matches ‘公式ページ東京大学’ but not ‘東京理科大学’.

**Cache Settings**

| Option | Description | Default |
|--------|-------------|---------|
| `Use Cache` | Whether to cache results | Disabled |
| `Delete Cache After (min)` | Lifespan of the cache | 10 |

## Usage

Type the configured `Search Keyword` or use a configurable hotkey to search. Without a query, the workflow lists your Spaces. Type a query to search tab titles, URLs, Space names and folder names.

Results are grouped as Spaces, then Favorites, folders, pinned tabs and unpinned tabs. Items in the current Space are listed first and marked with ⭕️.

* <kbd>↩</kbd> Switch to the tab, Space or folder. Opening a folder switches to its Space, expands the folders around it and scrolls the sidebar to it.
* <kbd>⌥</kbd><kbd>↩</kbd> Close the tab.
* <kbd>⌃</kbd><kbd>↩</kbd> Copy the tab's URL.
* <kbd>⇧</kbd><kbd>↩</kbd> Copy the tab's title.
* <kbd>⌘</kbd><kbd>↩</kbd> Flush the cache and search again (when `Use Cache` is enabled).

Use the configurable hotkey to show a count of open windows and tabs as a quit confirmation.

## Privacy

This workflow reads your tabs' titles and URLs directly from Crack with AppleScript (JavaScript for Automation). When `Use Cache` is enabled, the results are stored in the workflow's cache folder on your Mac. No data is collected. Your data stays on your computer.

## License

MIT License - See included LICENSE file
