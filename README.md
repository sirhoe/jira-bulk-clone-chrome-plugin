# Jira Bulk Clone

A Chrome extension that lets you bulk clone multiple Jira issues with a single click. Select issues from the Jira search page, click clone, and watch as each issue is automatically cloned in the background.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)

## Why Use This Extension?

### The Problem with Manual Cloning

Cloning issues in Jira is tedious:
1. Open each issue individually
2. Click the "..." menu
3. Select "Clone"
4. Wait for the clone form to load
5. Click "Create"
6. Repeat for every single issue

If you need to clone 10+ issues, this process can take 15-30 minutes of repetitive clicking.

### The Solution

With Jira Bulk Clone:
1. Select multiple issues using checkboxes on the Jira search page
2. Click the extension icon
3. Click "Clone X Issues"
4. Done! All issues are cloned automatically in the background

**Clone 10 issues in under 2 minutes instead of 15+ minutes.**

## Features

- **Bulk Selection**: Select multiple issues from Jira's issue search page
- **One-Click Cloning**: Clone all selected issues with a single button click
- **Real-Time Progress**: Watch the cloning progress with detailed logs
- **Clone Summary**: See which issues were successfully cloned with direct links
- **Bulk Move Integration**: After cloning, easily open Jira's bulk move page with all cloned issues pre-selected
- **Error Handling**: Clear error messages when something goes wrong

## Tech Stack

- **React 18** - UI framework
- **TypeScript 5.6** - Type-safe JavaScript
- **Vite** - Build tool and dev server
- **Chrome Extension Manifest V3** - Latest Chrome extension standard
- **Chrome APIs** - Tabs, Storage, Scripting, Runtime messaging

## Installation

### From Source (Developer Mode)

1. **Clone the repository**
   ```bash
   git clone https://github.com/sirhoe/jira-bulk-clone-chrome-plugin.git
   cd jira-bulk-clone-chrome-plugin
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the extension**
   ```bash
   npm run build
   ```

4. **Load in Chrome**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `dist` folder from the project

5. **Pin the extension** (optional)
   - Click the puzzle piece icon in Chrome's toolbar
   - Find "Jira Bulk Clone" and click the pin icon

## Usage

1. **Navigate to Jira Issues**
   - Go to your Jira instance's issue search page (e.g., `https://yourcompany.atlassian.net/issues/`)

2. **Select Issues**
   - Use the checkboxes to select the issues you want to clone

3. **Open the Extension**
   - Click the Jira Bulk Clone extension icon in your Chrome toolbar

4. **Clone Issues**
   - Review the selected issues
   - Click "Clone X Issues"
   - Watch the progress as each issue is cloned

5. **View Results**
   - See the summary of successful and failed clones
   - Click on cloned issue links to view them
   - Optionally click "Open Bulk Move Page" to move cloned issues to another project

## Development

```bash
# Install dependencies
npm install

# Start development server with hot reload
npm run dev

# Build for production
npm run build

# Type checking
npm run typecheck
```

## Project Structure

```
├── public/
│   ├── manifest.json       # Chrome extension manifest
│   └── icons/              # Extension icons
├── src/
│   ├── background/
│   │   └── service-worker.ts   # Background service worker
│   ├── content/
│   │   ├── content-script.ts   # Issue detection script
│   │   └── clone-automation.ts # Clone form automation
│   ├── popup/
│   │   ├── Popup.tsx           # Main popup component
│   │   ├── popup.css           # Popup styles
│   │   └── components/         # React components
│   └── shared/
│       ├── types.ts            # TypeScript types
│       ├── messages.ts         # Message type definitions
│       └── constants.ts        # Shared constants
├── vite.config.ts          # Vite configuration
└── tsconfig.json           # TypeScript configuration
```

## Permissions

This extension requires the following permissions:

- **activeTab**: Access the current tab to detect selected issues
- **storage**: Store clone job state and user preferences
- **scripting**: Execute scripts to detect selected issues and automate cloning
- **tabs**: Create and manage tabs for the clone process
- **Host permission** (`*.atlassian.net`): Access Jira pages to perform cloning

## Known Limitations

- Only works with Jira Cloud (*.atlassian.net)
- Requires issues to be selected via checkboxes on the search page
- Clone automation uses Jira's web UI, so it depends on Jira's current page structure

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is open source and available under the [MIT License](LICENSE).

## Disclaimer

This extension is not affiliated with, endorsed by, or officially connected with Atlassian or Jira. Jira is a trademark of Atlassian.
