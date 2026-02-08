// Hotstar Movie Ratings Extension
// This script adds movie ratings to Hotstar movie posters

(function() {
  'use strict';

  // Configuration
  const OMDB_API_URL = 'https://www.omdbapi.com/';
  const RATING_CACHE_KEY = 'hotstar_ratings_cache';
  const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds

  // Cache for ratings to avoid repeated API calls
  let ratingsCache = {};
  let apiKey = null;

  // Load API key from storage
  async function loadApiKey() {
    try {
      const result = await chrome.storage.local.get(['omdb_api_key']);
      if (result.omdb_api_key) {
        apiKey = result.omdb_api_key;
      }
    } catch (error) {
      console.error('Error loading API key:', error);
    }
  }

  // Load cache from storage
  async function loadCache() {
    try {
      const result = await chrome.storage.local.get([RATING_CACHE_KEY]);
      if (result[RATING_CACHE_KEY]) {
        ratingsCache = result[RATING_CACHE_KEY];
        // Clean expired entries
        const now = Date.now();
        Object.keys(ratingsCache).forEach(key => {
          if (ratingsCache[key].timestamp + CACHE_DURATION < now) {
            delete ratingsCache[key];
          }
        });
      }
    } catch (error) {
      console.error('Error loading cache:', error);
    }
  }

  // Save cache to storage
  async function saveCache() {
    try {
      await chrome.storage.local.set({ [RATING_CACHE_KEY]: ratingsCache });
    } catch (error) {
      console.error('Error saving cache:', error);
    }
  }

  // Check if element is a clip (trailer, teaser, sports highlight, etc.) and should be skipped
  function isClip(element) {
    // Check aria-label for skip keywords
    const ariaLabel = element.closest('[aria-label]')?.getAttribute('aria-label');
    if (ariaLabel) {
      const lowerLabel = ariaLabel.toLowerCase();
      const skipKeywords = ['clip', 'channel', 'language', 'genre', 'tournament'];
      if (skipKeywords.some(keyword => lowerLabel.includes(keyword))) {
        return true;
      }
    }

    // Check all text content in the element
    const textContent = element.textContent?.toLowerCase() || '';
    
    // Check for "clip"
    if (textContent.includes('clip')) {
      return true;
    }

    // Check for very short durations (under 5 minutes) - indicates short clips/highlights
    const durationPattern = /(\d+)\s*(s|sec|second)/i;
    const durationMatch = textContent.match(durationPattern);
    if (durationMatch) {
      const seconds = parseInt(durationMatch[1]);
      // Skip if duration is less than 5 minutes (300 seconds)
      if (seconds < 300) {
        return true;
      }
    }
    
    // Check for short durations in minutes format (like "1m", "2m", "3m", "4m")
    const shortMinPattern = /([1-4])\s*m/i;
    if (shortMinPattern.test(textContent)) {
      return true;
    }

    // Check for sports highlights indicators
    const sportsIndicators = [
      'highlight', 'highlights', 'vs ', ' vs ', 'match', 'cricket', 
      'football', 'soccer', 'score', 'scores', 'innings', 'wicket',
      'goal', 'goals', 'tournament', 'league', 'cup', 'championship', 'live'
    ];
    for (const indicator of sportsIndicators) {
      if (textContent.includes(indicator)) {
        return true;
      }
    }

    // Check for score-like patterns (e.g., "6,6,4!", "10-5", etc.)
    const scorePattern = /(\d+[,\.]\d+[,\.]\d+!?|\d+-\d+)/;
    if (scorePattern.test(textContent)) {
      // Additional check: if title looks like scores, skip it
      const title = extractMovieTitle(element);
      if (title && scorePattern.test(title)) {
        return true;
      }
    }

    // Check for "live" in text content
    if (textContent.includes('live') && !textContent.includes('alive')) {
      return true;
    }

    // Check all images for live indicators
    const allImages = element.querySelectorAll('img');
    for (const img of allImages) {
      // Check alt text for "live"
      const altText = img.getAttribute('alt')?.toLowerCase() || '';
      if (altText.includes('live')) {
        return true;
      }

      // Check src for live badge
      const src = img.getAttribute('src')?.toLowerCase() || '';
      const srcset = img.getAttribute('srcset')?.toLowerCase() || '';
      if (src.includes('live_badge') || srcset.includes('live_badge') || 
          src.includes('live-badge') || srcset.includes('live-badge')) {
        return true;
      }
    }

    // Check image alt text for clips/highlights
    const img = element.querySelector('img[alt]');
    if (img) {
      const altText = img.getAttribute('alt')?.toLowerCase() || '';
      if (altText.includes('clip') || altText.includes('highlight')) {
        return true;
      }
    }

    return false;
  }

  // Extract movie title from the article element
  function extractMovieTitle(element) {
    // Try to get title from aria-label
    const ariaLabel = element.closest('[aria-label]')?.getAttribute('aria-label');
    if (ariaLabel) {
      // Skip category/browse cards (Sparks, News, Sports categories, etc.)
      // Note: "MOVIE" and "SHOW" are content types, not categories, so we keep those
      const categoryTypes = ['CREATORS', 'NEWS', 'SPORT', 'SPORTS', 'GAME'];
      const lowerLabel = ariaLabel.toLowerCase();
      for (const category of categoryTypes) {
        if (lowerLabel.endsWith(',' + category.toLowerCase())) {
          return null; // Skip category cards
        }
      }
      
      // Format: "Movie Title,Type" - extract just the title
      const match = ariaLabel.match(/^([^,]+),/);
      if (match) {
        return match[1].trim();
      }
    }

    // Try to get from alt text of image
    const img = element.querySelector('img[alt]');
    if (img) {
      return img.getAttribute('alt').trim();
    }

    // Try to get from data-testid="textTag" span
    const textTag = element.querySelector('[data-testid="textTag"]');
    if (textTag) {
      return textTag.textContent.trim();
    }

    return null;
  }

  // Fetch IMDb rating from OMDB API
  async function fetchRating(movieTitle) {
    // Load API key if not already loaded
    if (!apiKey) {
      await loadApiKey();
    }

    // Check cache first
    const cacheKey = movieTitle.toLowerCase();
    if (ratingsCache[cacheKey]) {
      const cached = ratingsCache[cacheKey];
      // Check if it's a valid rating (not a "not found" marker)
      if (cached.rating !== null && Date.now() - cached.timestamp < CACHE_DURATION) {
        return cached.rating;
      }
      // If cached as "not found" and still recent, return null
      if (cached.rating === null && Date.now() - cached.timestamp < CACHE_DURATION) {
        return null;
      }
    }

    // If no API key is set, return null
    if (!apiKey) {
      return null;
    }

    try {
      // First try exact title match
      let response = await fetch(
        `${OMDB_API_URL}?apikey=${apiKey}&t=${encodeURIComponent(movieTitle)}&type=movie`
      );
      
      // Check HTTP status code for errors
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 429) {
          return null;
        }
      }
      
      let data = await response.json();

      // Check for API errors in response
      if (data.Error) {
        const errorMsg = data.Error.toLowerCase();
        if (errorMsg.includes('invalid') || errorMsg.includes('unauthorized') || 
            errorMsg.includes('api key') || errorMsg.includes('401') ||
            errorMsg.includes('request limit') || errorMsg.includes('exceeded') || 
            errorMsg.includes('daily limit') || errorMsg.includes('too many')) {
          return null;
        }
      }

      // If exact match fails, try search endpoint for better matching
      if (data.Response === 'False' || !data.imdbRating || data.imdbRating === 'N/A') {
        // Try search endpoint which is more flexible
        response = await fetch(
          `${OMDB_API_URL}?apikey=${apiKey}&s=${encodeURIComponent(movieTitle)}&type=movie`
        );
        
        // Check HTTP status code for errors
        if (!response.ok) {
          if (response.status === 401 || response.status === 403 || response.status === 429) {
            return null;
          }
        }
        
        data = await response.json();
        
        // Check for API errors in search response
        if (data.Error) {
          const errorMsg = data.Error.toLowerCase();
          if (errorMsg.includes('invalid') || errorMsg.includes('unauthorized') || 
              errorMsg.includes('api key') || errorMsg.includes('401')) {
            return null;
          }
        }

        // If search returns results, try to get the first match
        if (data.Response === 'True' && data.Search && data.Search.length > 0) {
          const firstResult = data.Search[0];
          // Get full details of the first result
          response = await fetch(
            `${OMDB_API_URL}?apikey=${apiKey}&i=${firstResult.imdbID}`
          );
          
          // Check HTTP status code for errors
          if (!response.ok) {
            if (response.status === 401 || response.status === 403 || response.status === 429) {
              return null;
            }
          }
          
          data = await response.json();
          
          // Check for API errors in detail response
          if (data.Error) {
            const errorMsg = data.Error.toLowerCase();
            if (errorMsg.includes('invalid') || errorMsg.includes('unauthorized') || 
                errorMsg.includes('api key') || errorMsg.includes('401')) {
              return null;
            }
          }
        }
      }

      // Check if we got a valid rating
      if (data.Response === 'True' && data.imdbRating && data.imdbRating !== 'N/A') {
        const rating = parseFloat(data.imdbRating);
        
        // Cache the rating
        ratingsCache[cacheKey] = {
          rating: rating,
          timestamp: Date.now()
        };
        await saveCache();

        return rating;
      } else {
        // Cache "not found" to avoid repeated failed API calls
        ratingsCache[cacheKey] = {
          rating: null,
          timestamp: Date.now()
        };
        await saveCache();
      }
    } catch (error) {
      console.error(`Error fetching rating for ${movieTitle}:`, error);
    }

    return null;
  }

  // Create rating badge element
  function createRatingBadge(rating) {
    const badge = document.createElement('div');
    badge.className = 'hotstar-rating-badge';
    badge.innerHTML = `
      <span class="hotstar-rating-star">⭐</span>
      <span class="hotstar-rating-value">${rating.toFixed(1)}</span>
    `;
    return badge;
  }

  // Create IMDb search link badge for movies not found
  function createImdbSearchBadge(movieTitle) {
    const badge = document.createElement('a');
    badge.className = 'hotstar-rating-badge hotstar-imdb-link';
    badge.href = `https://www.imdb.com/find/?q=${encodeURIComponent(movieTitle)}`;
    badge.target = '_blank';
    badge.rel = 'noopener noreferrer';
    badge.title = `Search "${movieTitle}" on IMDb`;
    
    // Modern SVG search icon
    const searchIconSVG = `
      <svg class="hotstar-search-icon" width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="5" cy="5" r="3.5" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M8 8L10.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;
    
    badge.innerHTML = `
      <span class="hotstar-search-icon-wrapper">${searchIconSVG}</span>
      <span class="hotstar-rating-value">IMDb</span>
    `;
    
    // Stop event propagation to prevent parent click handlers
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
      // Force open in new tab
      window.open(badge.href, '_blank', 'noopener,noreferrer');
      e.preventDefault();
    });
    
    return badge;
  }

  // Create inline rating display for search hero section
  function createSearchHeroRating(rating, movieTitle) {
    const ratingContainer = document.createElement('div');
    ratingContainer.className = 'hotstar-search-rating';
    ratingContainer.innerHTML = `
      <span class="hotstar-search-rating-star">⭐</span>
      <span class="hotstar-search-rating-value">${rating.toFixed(1)}</span>
      <span class="hotstar-search-rating-label">IMDb</span>
    `;
    return ratingContainer;
  }

  // Create IMDb search link for search hero section
  function createSearchHeroImdbLink(movieTitle) {
    const linkContainer = document.createElement('a');
    linkContainer.className = 'hotstar-search-rating hotstar-search-imdb-link';
    linkContainer.href = `https://www.imdb.com/find/?q=${encodeURIComponent(movieTitle)}`;
    linkContainer.target = '_blank';
    linkContainer.rel = 'noopener noreferrer';
    linkContainer.title = `Search "${movieTitle}" on IMDb`;
    
    // Modern SVG search icon
    const searchIconSVG = `
      <svg class="hotstar-search-icon" width="14" height="14" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="5" cy="5" r="3.5" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M8 8L10.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;
    
    linkContainer.innerHTML = `
      <span class="hotstar-search-icon-wrapper">${searchIconSVG}</span>
      <span class="hotstar-search-rating-value">Search on IMDb</span>
    `;
    
    // Stop event propagation to prevent parent click handlers
    linkContainer.addEventListener('click', (e) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
      // Force open in new tab
      window.open(linkContainer.href, '_blank', 'noopener,noreferrer');
      e.preventDefault();
    });
    
    return linkContainer;
  }

  // Extract movie title from search hero section
  function extractSearchHeroTitle(searchHero) {
    // Try to get title from the paragraph element
    const titleElement = searchHero.querySelector('p[title]');
    if (titleElement) {
      const title = titleElement.textContent.trim();
      if (title) return title;
    }

    // Try to get from any paragraph in the search hero
    const paragraphs = searchHero.querySelectorAll('p');
    for (const p of paragraphs) {
      const text = p.textContent.trim();
      if (text && text.length > 0 && text.length < 100) {
        return text;
      }
    }

    return null;
  }

  // Add rating to search hero section
  async function addRatingToSearchHero(searchHero) {
    // Skip if already processed
    if (searchHero.dataset.ratingProcessed === 'true') {
      return;
    }

    // Skip if this is a clip (trailer, teaser, etc.)
    if (isClip(searchHero)) {
      return;
    }

    const movieTitle = extractSearchHeroTitle(searchHero);
    if (!movieTitle) {
      return;
    }

    // Mark as processed
    searchHero.dataset.ratingProcessed = 'true';

    // Find the Watch Now button container
    const watchNowContainer = searchHero.querySelector('[data-testid="search-hero-primarycta"]');
    if (!watchNowContainer) {
      return;
    }

    // Check if rating already exists
    if (searchHero.querySelector('.hotstar-search-rating')) {
      return;
    }

    // Fetch rating
    const rating = await fetchRating(movieTitle);

    // Create rating element
    let ratingElement;
    if (rating) {
      ratingElement = createSearchHeroRating(rating, movieTitle);
    } else {
      ratingElement = createSearchHeroImdbLink(movieTitle);
    }

    // Insert before the Watch Now button container
    watchNowContainer.parentNode.insertBefore(ratingElement, watchNowContainer);
  }

  // Process search hero sections
  async function processSearchHeroes() {
    await loadCache();
    await loadApiKey();

    // Find all search hero sections
    const searchHeroes = document.querySelectorAll('[data-testid="search-hero"]');
    
    searchHeroes.forEach(hero => {
      addRatingToSearchHero(hero);
    });
  }

  // Extract movie title from masthead section
  function extractMastheadTitle() {
    // Try to get title from image with data-testid="image-element" in masthead
    const mastheadImage = document.querySelector('[data-testid="masthead-title-cutout"] img[data-testid="image-element"]');
    if (mastheadImage) {
      const altText = mastheadImage.getAttribute('alt');
      if (altText && altText.trim()) {
        return altText.trim();
      }
    }

    // Try to get from any image in masthead area
    const mastheadSection = document.querySelector('[data-testid="masthead-title-cutout"]');
    if (mastheadSection) {
      const img = mastheadSection.querySelector('img[alt]');
      if (img) {
        const altText = img.getAttribute('alt');
        if (altText && altText.trim()) {
          return altText.trim();
        }
      }
    }

    // Try to get from image with data-testid="image-element" anywhere (for different page layouts)
    const titleImage = document.querySelector('img[data-testid="image-element"][alt]');
    if (titleImage) {
      const altText = titleImage.getAttribute('alt');
      if (altText && altText.trim() && altText.length < 100) {
        // Make sure it's not a generic image
        const lowerAlt = altText.toLowerCase();
        if (!lowerAlt.includes('logo') && !lowerAlt.includes('icon') && !lowerAlt.includes('badge')) {
          return altText.trim();
        }
      }
    }

    return null;
  }

  // Create masthead rating display
  function createMastheadRating(rating, movieTitle) {
    const ratingContainer = document.createElement('div');
    ratingContainer.className = 'hotstar-masthead-rating';
    ratingContainer.innerHTML = `
      <span class="hotstar-masthead-rating-star">⭐</span>
      <span class="hotstar-masthead-rating-value">${rating.toFixed(1)}</span>
      <span class="hotstar-masthead-rating-label">IMDb</span>
    `;
    return ratingContainer;
  }

  // Create masthead IMDb search link
  function createMastheadImdbLink(movieTitle) {
    const linkContainer = document.createElement('a');
    linkContainer.className = 'hotstar-masthead-rating hotstar-masthead-imdb-link';
    linkContainer.href = `https://www.imdb.com/find/?q=${encodeURIComponent(movieTitle)}`;
    linkContainer.target = '_blank';
    linkContainer.rel = 'noopener noreferrer';
    linkContainer.title = `Search "${movieTitle}" on IMDb`;
    
    // Modern SVG search icon
    const searchIconSVG = `
      <svg class="hotstar-search-icon" width="14" height="14" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="5" cy="5" r="3.5" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M8 8L10.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;
    
    linkContainer.innerHTML = `
      <span class="hotstar-search-icon-wrapper">${searchIconSVG}</span>
      <span class="hotstar-masthead-rating-value">Search on IMDb</span>
    `;
    
    // Stop event propagation
    linkContainer.addEventListener('click', (e) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
      window.open(linkContainer.href, '_blank', 'noopener,noreferrer');
      e.preventDefault();
    });
    
    return linkContainer;
  }

  // Add rating to masthead section
  async function addRatingToMasthead() {
    // Check if already processed
    if (document.body.dataset.mastheadRatingProcessed === 'true') {
      return;
    }

    // Check if rating already exists (Hotstar might show it or we already added it)
    if (document.querySelector('.hotstar-masthead-rating')) {
      return;
    }

    const movieTitle = extractMastheadTitle();
    if (!movieTitle) {
      return;
    }

    // Find the shimmer container
    const shimmerContainer = document.getElementById('shimmerContainer') || 
                            document.querySelector('#shimmerContainer') ||
                            document.querySelector('[id*="shimmer"]');
    
    // Check for live content in shimmer container
    if (shimmerContainer) {
      // Check for live indicators
      const hasLiveContainer = shimmerContainer.querySelector('[data-testid="live-concurrency-info-container"]');
      const hasLiveImage = shimmerContainer.querySelector('[data-testid="live-text-image"]');
      const hasLiveDot = shimmerContainer.querySelector('[data-testid="live-dot"]');
      const hasLiveText = shimmerContainer.querySelector('[data-testid="live-concurrency-text"]');
      
      if (hasLiveContainer || hasLiveImage || hasLiveDot || hasLiveText) {
        return; // Skip live content
      }
      
      // Also check for "LIVE" text in images
      const liveImages = shimmerContainer.querySelectorAll('img[alt*="LIVE"], img[alt*="live"]');
      if (liveImages.length > 0) {
        return; // Skip live content
      }
    }

    // Skip if this is a clip
    const titleImage = document.querySelector('img[data-testid="image-element"][alt]');
    const container = titleImage?.closest('article') || titleImage?.closest('div') || document.body;
    if (isClip(container)) {
      return;
    }

    // Mark as processed
    document.body.dataset.mastheadRatingProcessed = 'true';
    
    // Find the skeleton that contains metadata (year, rating, duration, language)
    const metadataSkeleton = Array.from(document.querySelectorAll('[data-testid="skeleton"]')).find(skeleton => {
      const textTags = skeleton.querySelectorAll('[data-testid="textTag"]');
      // Look for skeleton with multiple text tags (indicating metadata)
      return textTags.length >= 3;
    });
    
    // Find the description section
    const metadataSection = document.querySelector('[data-testid="masthead-description"]');
    const descriptionSkeleton = metadataSection?.closest('[data-testid="skeleton"]');
    
    // Fetch rating
    const rating = await fetchRating(movieTitle);

    // Create rating element
    let ratingElement;
    if (rating) {
      ratingElement = createMastheadRating(rating, movieTitle);
    } else {
      ratingElement = createMastheadImdbLink(movieTitle);
    }

    // Insert the rating element within the shimmer/skeleton structure
    // Priority: Insert in the skeleton that contains metadata (year, rating, duration, language)
    if (metadataSkeleton) {
      // Find the div containing the metadata tags
      const metadataContainer = metadataSkeleton.querySelector('div[class*="flex"]') || 
                               metadataSkeleton.querySelector('div');
      if (metadataContainer && metadataContainer.parentElement) {
        // Insert right after the metadata container
        metadataContainer.parentElement.insertBefore(ratingElement, metadataContainer.nextSibling);
      } else {
        // Insert at the end of the skeleton
        metadataSkeleton.appendChild(ratingElement);
      }
    } else if (descriptionSkeleton && descriptionSkeleton.parentElement) {
      // Insert within the skeleton that contains the description, before the description
      if (metadataSection && metadataSection.parentElement) {
        metadataSection.parentElement.insertBefore(ratingElement, metadataSection);
      } else {
        descriptionSkeleton.insertBefore(ratingElement, descriptionSkeleton.firstChild);
      }
    } else if (shimmerContainer) {
      // Insert within shimmer container, find skeleton with metadata
      const skeletonWithMetadata = Array.from(shimmerContainer.querySelectorAll('[data-testid="skeleton"]')).find(skeleton => {
        return skeleton.querySelectorAll('[data-testid="textTag"]').length >= 3;
      });
      if (skeletonWithMetadata) {
        const metadataContainer = skeletonWithMetadata.querySelector('div[class*="flex"]');
        if (metadataContainer && metadataContainer.parentElement) {
          metadataContainer.parentElement.insertBefore(ratingElement, metadataContainer.nextSibling);
        } else {
          skeletonWithMetadata.appendChild(ratingElement);
        }
      } else {
        // Fallback: insert in first skeleton
        const firstSkeleton = shimmerContainer.querySelector('[data-testid="skeleton"]');
        if (firstSkeleton) {
          firstSkeleton.appendChild(ratingElement);
        } else {
          shimmerContainer.appendChild(ratingElement);
        }
      }
    } else {
      // Fallback: find any skeleton with metadata and insert within it
      const anySkeleton = Array.from(document.querySelectorAll('[data-testid="skeleton"]')).find(skeleton => {
        return skeleton.querySelectorAll('[data-testid="textTag"]').length >= 2;
      });
      if (anySkeleton) {
        anySkeleton.appendChild(ratingElement);
      }
    }
  }

  // Process masthead sections
  async function processMasthead() {
    await loadCache();
    await loadApiKey();
    
    // Try to add rating, with retry if page is still loading
    addRatingToMasthead();
    
    // Retry after a delay in case page is still loading dynamically
    setTimeout(() => {
      if (!document.querySelector('.hotstar-masthead-rating')) {
        document.body.dataset.mastheadRatingProcessed = 'false';
        addRatingToMasthead();
      }
    }, 1000);
    
    // Another retry after longer delay
    setTimeout(() => {
      if (!document.querySelector('.hotstar-masthead-rating')) {
        document.body.dataset.mastheadRatingProcessed = 'false';
        addRatingToMasthead();
      }
    }, 3000);
  }

  // Add rating to a movie poster
  async function addRatingToPoster(articleElement) {
    // Skip if already processed
    if (articleElement.dataset.ratingProcessed === 'true') {
      return;
    }

    // Skip category/browse cards (Sparks, News, TV, Movies, Sports, Games, etc.)
    const link = articleElement.closest('a[href]');
    if (link) {
      const href = link.getAttribute('href') || '';
      // Skip category/browse pages - these are navigation cards, not content
      if (href === '/in/creators' || href === '/in/live_news' || 
          href === '/in/shows' || href === '/in/movies' || 
          href === '/in/sports' || href.startsWith('/in/creators') ||
          href.startsWith('/in/live_news') || href.startsWith('/in/sports/')) {
        return;
      }
    }

    // Also check aria-label for category types
    const ariaLabel = articleElement.closest('[aria-label]')?.getAttribute('aria-label');
    if (ariaLabel) {
      // Skip category/browse cards (Sparks, News, Sports categories, etc.)
      // Note: "MOVIE" and "SHOW" are content types, not categories, so we keep those
      const categoryTypes = ['CREATORS', 'NEWS', 'SPORT', 'SPORTS', 'GAME'];
      const lowerLabel = ariaLabel.toLowerCase();
      for (const category of categoryTypes) {
        if (lowerLabel.endsWith(',' + category.toLowerCase())) {
          return; // Skip category cards
        }
      }
    }

    // Skip if this is a clip (trailer, teaser, etc.)
    if (isClip(articleElement)) {
      return;
    }

    const movieTitle = extractMovieTitle(articleElement);
    if (!movieTitle) {
      return;
    }

    // Mark as processed to avoid duplicate processing
    articleElement.dataset.ratingProcessed = 'true';

    // Find the container with the image
    const imageContainer = articleElement.querySelector('[data-testid="hs-image"]');
    if (!imageContainer) {
      return;
    }

    // Check if any badge already exists
    if (articleElement.querySelector('.hotstar-rating-badge')) {
      return;
    }

    // Fetch rating
    const rating = await fetchRating(movieTitle);
    
    // Ensure article is positioned relatively
    articleElement.style.position = 'relative';
    
    // Also ensure image container is positioned relatively for proper badge placement
    if (imageContainer) {
      const computedStyle = window.getComputedStyle(imageContainer);
      if (computedStyle.position === 'static') {
        imageContainer.style.position = 'relative';
      }
    }
    
    if (rating) {
      // Show rating badge - append to image container if available, otherwise to article
      const badge = createRatingBadge(rating);
      if (imageContainer) {
        imageContainer.appendChild(badge);
      } else {
        articleElement.appendChild(badge);
      }
    } else {
      // Show IMDb search link when rating is not found
      // This helps users find the movie on IMDb manually
      const badge = createImdbSearchBadge(movieTitle);
      if (imageContainer) {
        imageContainer.appendChild(badge);
      } else {
        articleElement.appendChild(badge);
      }
    }
  }

  // Process all movie posters on the page
  async function processAllPosters() {
    await loadCache();
    await loadApiKey();

    // Find all article elements that contain movie posters
    const articles = document.querySelectorAll('article[role="presentation"]');
    
    articles.forEach(article => {
      // Check if it has the image container
      if (article.querySelector('[data-testid="hs-image"]')) {
        addRatingToPoster(article);
      }
    });

    // Also process search hero sections
    processSearchHeroes();
    
    // Also process masthead sections
    processMasthead();
  }

  // Use MutationObserver to handle dynamically loaded content
  function setupObserver() {
    const observer = new MutationObserver((mutations) => {
      let shouldProcess = false;
      
      mutations.forEach((mutation) => {
        if (mutation.addedNodes.length > 0) {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === 1) { // Element node
              if (node.tagName === 'ARTICLE' || 
                  node.querySelector('article') ||
                  node.getAttribute('data-testid') === 'search-hero' ||
                  node.querySelector('[data-testid="search-hero"]') ||
                  node.querySelector('img[data-testid="image-element"]') ||
                  node.getAttribute('data-testid') === 'skeleton') {
                shouldProcess = true;
              }
            }
          });
        }
      });

      if (shouldProcess) {
        // Debounce processing
        clearTimeout(window.hotstarRatingTimeout);
        window.hotstarRatingTimeout = setTimeout(() => {
          processAllPosters();
        }, 500);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Initialize when page loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      processAllPosters();
      setupObserver();
    });
  } else {
    processAllPosters();
    setupObserver();
  }

  // Also process when navigating (for SPAs)
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      setTimeout(() => {
        processAllPosters();
      }, 1000);
    }
  }).observe(document, { subtree: true, childList: true });

})();
