# DSA Problem Tracker

A Chrome browser extension that automatically tracks your LeetCode and GeeksforGeeks problems in a Google Sheet.

## Features

- ✅ **Auto-detect problems** from LeetCode and GeeksforGeeks
- ✅ **Track solved status** automatically
- ✅ **Star important problems** for quick reference
- ✅ **Revision suggestions** with smart priority system:
  - Priority 4: Starred + NeetCode 150
  - Priority 3: Starred problems
  - Priority 2: NeetCode 150 problems
  - Priority 1: Problems not revised in 30+ days
- ✅ **Organized by topic** in your Google Sheet
- ✅ **Works with Brave Browser** (with setup instructions)
- ✅ **Manual token option** for advanced users

## Setup Instructions

### Step 1: Create Your Google Sheet

1. Create a new Google Sheet
2. In the first row, add these headers:
   ```
   Topic | Problem Name | Difficulty | Status | Date Last Revised | Link | Is NeetCode 150 | Starred | Extra Notes
   ```
3. Copy the Sheet ID from the URL (the long string after `/d/` and before `/edit`)

### Step 2: Set Up Google Cloud OAuth

#### Option A: Chrome Extension OAuth (Recommended)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable **Google Sheets API**:
   - Go to "APIs & Services" → "Library"
   - Search for "Google Sheets API"
   - Click "Enable"
4. Create OAuth credentials:
   - Go to "APIs & Services" → "Credentials"
   - Click "Create Credentials" → "OAuth client ID"
   - Choose application type: **Chrome Extension**
   - Name: DSA Tracker
   - Extension ID: Get this from step 3 below (install extension first)
   - Click "Create"
   - Copy the Client ID

#### Option B: Web Application OAuth (For Auto-Refresh Tokens)

If you want automatic token refresh or have issues with Brave:

1. In Google Cloud Console, go to "APIs & Services" → "Credentials"
2. Click "Create Credentials" → "OAuth client ID"
3. Choose application type: **Web application**
4. Name: DSA Tracker Web
5. Under **Authorized redirect URIs**, add:
   ```
   https://developers.google.com/oauthplayground
   ```
6. Click "Create"
7. Copy both the Client ID and Client Secret

### Step 3: Install the Extension

1. Clone this repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/DSA-Tracker.git
   cd DSA-Tracker
   ```

2. Open `manifest.json` and replace the placeholder with your OAuth Client ID:
   ```json
   "oauth2": {
     "client_id": "YOUR_CLIENT_ID_HERE.apps.googleusercontent.com",
     ...
   }
   ```

3. Load the extension in Chrome/Brave:
   - Open `chrome://extensions/`
   - Enable "Developer mode" (top right)
   - Click "Load unpacked"
   - Select the `DSA-Tracker` folder
   - **Copy the Extension ID** shown

4. Go back to Google Cloud Console → OAuth credentials and add the Extension ID

### Step 4: Configure the Extension

1. Click the extension icon
2. Paste your Google Sheet ID
3. Click "Save Settings"
4. Click "Authorize Google Sheets"
5. Complete the OAuth flow

#### For Brave Browser Users:
If authorization fails:
1. Click the Brave Shield icon (lion) in the address bar
2. Turn OFF shields for `accounts.google.com`
3. Set cookies to "Allow all cookies" for Google domains
4. Try authorizing again

### Step 5: Start Tracking!

1. Navigate to any LeetCode or GeeksforGeeks problem
2. Click the extension icon
3. Click "Add to Sheet" to track the problem
4. Use "Star Problem" to mark important problems
5. Click "Problems to Revise" to see revision suggestions

## Auto-Refresh Token Setup (Advanced)

For automatic token renewal without manual intervention:

### Prerequisites:
- Create a **Web application** OAuth client (not Chrome Extension)
- Add `https://developers.google.com/oauthplayground` to redirect URIs

### Steps:
1. Visit [OAuth Playground](https://developers.google.com/oauthplayground)
2. Click settings (⚙️) → Check "Use your own OAuth credentials"
3. Enter your **Web application** Client ID and Client Secret
4. Select "Google Sheets API v4" → `https://www.googleapis.com/auth/spreadsheets`
5. Click "Authorize APIs" and complete authorization
6. Click "Exchange authorization code for tokens"
7. Copy the **Refresh Token** (not the access token!)
8. In the extension:
   - Paste Client ID
   - Paste Client Secret
   - Paste Refresh Token
   - Click "Setup Auto-Refresh"

**Benefits:** Tokens refresh automatically every hour. No more manual token entry!

## Troubleshooting

### "redirect_uri_mismatch" Error
- Make sure you added `https://developers.google.com/oauthplayground` to your **Web application** OAuth client's redirect URIs
- Wait 5-10 seconds after saving for changes to propagate

### "This app is blocked" Error
- Your OAuth consent screen needs to be published or add yourself as a test user
- Go to "APIs & Services" → "OAuth consent screen" → Add test users

## Usage Tips

- **Mark as Solved**: For GFG problems, use the "Mark as Solved" button since GFG doesn't show solved status on problem pages
- **Revision System**: The extension only shows the highest priority problems needing revision
- **Topics**: Problems are automatically organized by their primary topic/tag

## Troubleshooting

### "Authentication expired"
- Click "Authorize Google Sheets" again
- Or use the Manual Token option

### "Problem not found in sheet" when starring
- Make sure the problem was added to the sheet first
- Check that the Sheet ID is correct

### Extension not detecting problems
- Refresh the problem page
- Check browser console (F12) for error messages

### Brave Browser issues
- Disable Brave Shields for `accounts.google.com` and `googleapis.com`
- Or use the Manual Token option

## Sheet Structure

| Column | Description |
|--------|-------------|
| A | Topic (e.g., Array, Graph) |
| B | Problem Name |
| C | Difficulty (Easy/Medium/Hard) |
| D | Status (Solved/Unsolved) |
| E | Date Last Revised |
| F | Problem Link |
| G | Is NeetCode 150 (Yes/No) |
| H | Starred (Yes/No) |
| I | Extra Notes |

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - feel free to use and modify!

## Privacy

This extension:
- Only accesses LeetCode and GeeksforGeeks problem pages
- Only requests Google Sheets API access for your specified sheet
- Does not collect or store any personal data
- All data stays in your Google Sheet

## Support

If you encounter issues:
1. Check the browser console (F12) for error messages
2. Open an issue on GitHub with the error details
3. Include your browser version and extension version
