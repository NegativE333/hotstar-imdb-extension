// Popup script for managing API key

document.addEventListener('DOMContentLoaded', async () => {
  const apiKeyInput = document.getElementById('apiKey');
  const saveBtn = document.getElementById('saveBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const statusMessage = document.getElementById('statusMessage');
  const statusMessageText = statusMessage.querySelector('.status-message-text');
  const statusMessageIcon = statusMessage.querySelector('.status-message-icon');

  // Load saved API key
  try {
    const result = await chrome.storage.local.get(['omdb_api_key']);
    if (result.omdb_api_key) {
      apiKeyInput.value = result.omdb_api_key;
    }
  } catch (error) {
    console.error('Error loading data:', error);
  }

  // Save API key
  saveBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    
    if (!apiKey) {
      showStatusMessage('Please enter an API key', 'error', '⚠');
      apiKeyInput.focus();
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await chrome.storage.local.set({ omdb_api_key: apiKey });
      showStatusMessage('API key saved successfully', 'success', '✓');
      
      try {
        if (chrome.tabs && chrome.tabs.query) {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            try {
              if (tabs && Array.isArray(tabs) && tabs.length > 0 && tabs[0] && tabs[0].url && typeof tabs[0].url === 'string' && tabs[0].url.includes('hotstar.com')) {
                chrome.tabs.reload(tabs[0].id);
              }
            } catch (err) {
              console.debug('Could not reload tab:', err);
            }
          });
        }
      } catch (err) {
        console.debug('Could not query tabs:', err);
      }
    } catch (error) {
      showStatusMessage('Error saving API key', 'error', '⚠');
      console.error('Error saving API key:', error);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Activate Ratings';
    }
  });

  // Clear cache
  clearCacheBtn.addEventListener('click', async () => {
    clearCacheBtn.disabled = true;
    clearCacheBtn.textContent = 'Clearing...';

    try {
      await chrome.storage.local.remove(['hotstar_ratings_cache']);
      showStatusMessage('Cache cleared successfully', 'success', '✓');
      
      try {
        if (chrome.tabs && chrome.tabs.query) {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            try {
              if (tabs && Array.isArray(tabs) && tabs.length > 0 && tabs[0] && tabs[0].url && typeof tabs[0].url === 'string' && tabs[0].url.includes('hotstar.com')) {
                chrome.tabs.reload(tabs[0].id);
              }
            } catch (err) {
              console.debug('Could not reload tab:', err);
            }
          });
        }
      } catch (err) {
        console.debug('Could not query tabs:', err);
      }
    } catch (error) {
      showStatusMessage('Error clearing cache', 'error', '⚠');
      console.error('Error clearing cache:', error);
    } finally {
      clearCacheBtn.disabled = false;
      clearCacheBtn.textContent = 'Clear Cache';
    }
  });

  // Enter key to save
  apiKeyInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      saveBtn.click();
    }
  });

  function showStatusMessage(message, type, icon = '') {
    statusMessageText.textContent = message;
    statusMessageIcon.textContent = icon;
    statusMessage.className = `status-message ${type} show`;
    
    setTimeout(() => {
      statusMessage.classList.remove('show');
    }, 3000);
  }
});
