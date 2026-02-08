# Hotstar Movie Ratings Extension

A browser extension that displays IMDb ratings directly on Hotstar movie and TV show posters, making it easier to decide what to watch.

## Features

- ⭐ Displays IMDb ratings on movie and TV show posters
- 🎬 Shows ratings on search results and detail pages
- 🔍 IMDb search links for content not found in the database
- 🚀 Automatically detects and processes new content as you browse
- 💾 Caches ratings for 7 days to minimize API calls
- 🎨 Beautiful, non-intrusive rating badges
- 🔄 Automatic API key rotation with fallback
- 📱 Responsive design that works on all screen sizes
- 🧠 Smart filtering (skips clips, sports, live content, and category cards)

## Installation

### For Chrome/Edge/Brave/Arc:

1. Download or clone this repository
2. Open your browser and navigate to:
   - **Chrome**: `chrome://extensions/`
   - **Edge**: `edge://extensions/`
   - **Brave**: `brave://extensions/`
   - **Arc**: `arc://extensions/` (or go to Settings → Extensions)
3. Enable "Developer mode" (toggle in the top right)
4. Click "Load unpacked" (or "Load Extension" in some browsers)
5. Navigate to and select the `hotstar-ratings` folder
6. The extension is now installed!

### For Firefox:

1. Open `about:debugging`
2. Click "This Firefox"
3. Click "Load Temporary Add-on"
4. Select the `manifest.json` file from the `hotstar-ratings` folder

## Setup

1. Get a free OMDB API key:
   - Visit [http://www.omdbapi.com/apikey.aspx](http://www.omdbapi.com/apikey.aspx)
   - Sign up for a free account if you don't have one
   - Request an API key (free tier available)
   - Copy your API key

2. Add your API key to the extension:
   - Click the extension icon in your browser toolbar
   - Paste your API key in the input field
   - Click "Activate Ratings"

3. Visit [Hotstar](https://www.hotstar.com) and browse movies/shows - ratings will appear automatically!

## How It Works

- The extension scans Hotstar pages for movie and TV show posters
- Extracts titles from the HTML structure (aria-labels, image alt text, etc.)
- Fetches IMDb ratings from the OMDB API (supports both movies and TV shows)
- Displays ratings as badges on posters, search results, and detail pages
- Shows IMDb search links when ratings aren't found
- Caches ratings for 7 days to reduce API calls
- Automatically rotates through default API keys with fallback to your key

## Features in Detail

### Rating Display Locations
- **Movie Posters**: Ratings appear in the top-right corner of posters
- **Search Results**: Ratings shown before the "Watch Now" button
- **Detail Pages**: Ratings displayed in the metadata section

### Smart Filtering
The extension automatically skips:
- Short clips and trailers
- Sports highlights and live content
- Category/browse cards (Sparks, News, Sports categories, etc.)
- Content marked as "live" or containing sports indicators

### IMDb Search Links
When a rating isn't found, the extension displays a clickable IMDb search link that opens in a new tab, allowing you to manually search for the content.

## Files Structure

```
hotstar-ratings/
├── manifest.json      # Extension configuration
├── content.js         # Main script that runs on Hotstar pages
├── styles.css         # Styles for the rating badges
├── popup.html         # Extension popup UI
├── popup.js           # Popup script for API key management
└── README.md          # This file
```

## Notes

- OMDB API provides IMDb ratings (free tier available)
- Ratings are cached for 7 days to minimize API usage
- The extension works automatically - no need to refresh pages manually
- Supports both movies and TV shows
- API key rotation helps manage rate limits
- You can clear the cache from the extension popup if needed

## Troubleshooting

**Ratings not showing?**
- Make sure you've added your OMDB API key in the extension popup
- Check the browser console (F12) for any error messages
- Verify your API key is valid by visiting the OMDB API key page
- Try clearing the cache from the extension popup

**Extension not working?**
- Make sure you're on a Hotstar page (hotstar.com)
- Try reloading the page
- Check if the extension is enabled in your browser's extension settings
- Reload the extension if you see "Extension context invalidated" errors

**Badges appearing on wrong content?**
- The extension automatically filters out category cards, clips, and sports content
- If you see badges on content that shouldn't have them, try clearing the cache

## License

This extension is provided as-is for personal use.

© NegativE3
