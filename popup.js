// Popup script
document.addEventListener('DOMContentLoaded', async () => {
  const problemDetails = document.getElementById('problem-details');
  const addButton = document.getElementById('add-problem');
  const markSolvedButton = document.getElementById('mark-solved');
  const starButton = document.getElementById('star-problem');
  const refreshButton = document.getElementById('refresh-data');
  const showRevisionsButton = document.getElementById('show-revisions');
  const closeRevisionsButton = document.getElementById('close-revisions');
  const revisionSection = document.getElementById('revision-section');
  const revisionList = document.getElementById('revision-list');
  const sheetIdInput = document.getElementById('sheet-id');
  const saveSettingsButton = document.getElementById('save-settings');
  const authButton = document.getElementById('auth-button');
  const clientIdInput = document.getElementById('client-id');
  const clientSecretInput = document.getElementById('client-secret');
  const refreshTokenInput = document.getElementById('refresh-token');
  const useRefreshTokenButton = document.getElementById('use-refresh-token');
  const authStatus = document.getElementById('auth-status');
  const statusMessage = document.getElementById('status-message');

  let currentProblemData = null;
  let isStarred = false;

  // Helper function to get auth token (manual or chrome.identity)
  function getAuthToken(callback) {
    chrome.storage.local.get(['manualToken', 'refreshToken', 'clientId', 'clientSecret', 'tokenExpiry'], async (storage) => {
      // Check if we have refresh token setup
      if (storage.refreshToken && storage.clientId && storage.clientSecret) {
        // Check if current token is expired or about to expire
        const now = Date.now();
        const expiry = storage.tokenExpiry || 0;
        
        if (!storage.manualToken || now >= expiry - 60000) { // Refresh if expired or within 1 minute
          // Get new access token using refresh token
          try {
            const response = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: storage.clientId,
                client_secret: storage.clientSecret,
                refresh_token: storage.refreshToken,
                grant_type: 'refresh_token'
              })
            });
            
            if (response.ok) {
              const data = await response.json();
              const newToken = data.access_token;
              const expiresIn = data.expires_in || 3600; // Default 1 hour
              const newExpiry = Date.now() + (expiresIn * 1000);
              
              // Store new token
              chrome.storage.local.set({ 
                manualToken: newToken,
                tokenExpiry: newExpiry
              }, () => {
                callback(newToken, null);
              });
            } else {
              callback(null, new Error('Failed to refresh token'));
            }
          } catch (error) {
            callback(null, error);
          }
        } else {
          // Use existing valid token
          callback(storage.manualToken, null);
        }
      } else if (storage.manualToken) {
        // Use manual token without refresh
        callback(storage.manualToken, null);
      } else {
        // Use chrome.identity
        chrome.identity.getAuthToken({ interactive: false }, (token) => {
          if (chrome.runtime.lastError || !token) {
            callback(null, chrome.runtime.lastError || new Error('No token'));
          } else {
            callback(token, null);
          }
        });
      }
    });
  }

  // Detect Brave and show notice
  (async () => {
    if (navigator.brave) {
      try {
        const isBrave = await navigator.brave.isBrave();
        if (isBrave) {
          const braveNotice = document.getElementById('brave-notice');
          if (braveNotice) braveNotice.style.display = 'block';
        }
      } catch (e) {
        // Ignore errors
      }
    }
  })();

  // Load saved settings
  chrome.storage.local.get(['sheetId', 'isAuthenticated'], (result) => {
    if (result.sheetId) {
      sheetIdInput.value = result.sheetId;
    }
    if (result.isAuthenticated) {
      authStatus.textContent = '✓ Authorized';
      authStatus.style.color = '#28a745';
    }
  });

  // Load current problem data
  async function loadProblemData() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab) {
      showProblemInfo('No active tab found');
      return;
    }

    const url = tab.url;
    
    // Check if we're on a supported site
    if (!url.includes('leetcode.com/problems/') && 
        !url.includes('geeksforgeeks.org/problems/') && 
        !url.includes('practice.geeksforgeeks.org/problems/')) {
      showProblemInfo('Please navigate to a LeetCode or GeeksforGeeks problem page');
      addButton.disabled = true;
      return;
    }

    try {
      // Get data from storage (set by content script)
      chrome.storage.local.get(['currentProblem', 'sheetId'], (result) => {
        if (result.currentProblem) {
          currentProblemData = result.currentProblem;
          displayProblemInfo(currentProblemData);
          addButton.disabled = false;
          starButton.disabled = false;
          
          // Check if problem is already starred
          if (result.sheetId) {
            checkIfStarred(currentProblemData.url, result.sheetId);
          }
          
          // Show "Mark as Solved" button only for GFG problems that aren't solved
          if (currentProblemData.platform === 'GeeksforGeeks' && !currentProblemData.solved) {
            markSolvedButton.classList.remove('hidden');
          } else {
            markSolvedButton.classList.add('hidden');
          }
        } else {
          showProblemInfo('Unable to extract problem data. Please refresh the page.');
          addButton.disabled = true;
          starButton.disabled = true;
          markSolvedButton.classList.add('hidden');
        }
      });
    } catch (error) {
      console.error('Error loading problem data:', error);
      showProblemInfo('Error loading problem data');
      addButton.disabled = true;
    }
  }

  // Check if current problem is starred in the sheet
  async function checkIfStarred(url, sheetId) {
    chrome.storage.local.get(['isAuthenticated'], async (result) => {
      if (!result.isAuthenticated) return;

      getAuthToken(async (token, error) => {
        if (error || !token) return;

        try {
          const response = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/A:H`,
            {
              headers: { 'Authorization': `Bearer ${token}` }
            }
          );

          if (!response.ok) return;

          const data = await response.json();
          if (!data.values) return;

          let normalizedUrl = url.split('?')[0].split('#')[0].replace(/\/description\/?$/, '').replace(/\/$/, '');
          // Normalize GFG URLs
          normalizedUrl = normalizedUrl.replace('practice.geeksforgeeks.org', 'www.geeksforgeeks.org');
          if (normalizedUrl.includes('geeksforgeeks.org/problems/')) {
            normalizedUrl = normalizedUrl.replace(/\/[01]$/, '');
          }
          normalizedUrl = normalizedUrl.toLowerCase();
          
          // Find the problem in the sheet
          for (let i = 1; i < data.values.length; i++) {
            const row = data.values[i];
            let rowUrl = row[5] ? row[5].split('?')[0].split('#')[0].replace(/\/description\/?$/, '').replace(/\/$/, '') : '';
            // Normalize GFG URLs
            rowUrl = rowUrl.replace('practice.geeksforgeeks.org', 'www.geeksforgeeks.org');
            if (rowUrl.includes('geeksforgeeks.org/problems/')) {
              rowUrl = rowUrl.replace(/\/[01]$/, '');
            }
            rowUrl = rowUrl.toLowerCase();
            
            const rowTitle = row[1] ? row[1].replace(/^\d+\.\s*/, '').trim().toLowerCase() : '';
            const currentTitle = currentProblemData.title.replace(/^\d+\.\s*/, '').trim().toLowerCase();
            
            if (rowUrl === normalizedUrl || rowTitle === currentTitle) {
              const starred = row[7] ? row[7].toLowerCase().trim() : '';
              isStarred = starred === 'yes';
              starButton.textContent = isStarred ? 'Starred' : 'Star Problem';
              break;
            }
          }
        } catch (error) {
          console.warn('Could not check starred status:', error);
        }
      });
    });
  }

  function showProblemInfo(message) {
    problemDetails.innerHTML = `<p class="loading">${message}</p>`;
  }

  function displayProblemInfo(data) {
    if (!data || !data.title) {
      showProblemInfo('No problem data available');
      return;
    }

    let gfgNote = '';
    if (data.platform === 'GeeksforGeeks' && !data.solved) {
      gfgNote = `<div class="detail-row" style="margin-top: 8px; padding: 8px; background: #fff4d1; border-radius: 4px;">
        <span style="font-size: 11px; color: #d97706;">
          Note: GFG doesn't show solved status on problem pages. The problem will be marked as "Not Solved" initially. 
          Click "Add to Sheet" again after solving to update the status.
        </span>
      </div>`;
    }

    problemDetails.innerHTML = `
      <div class="detail-row">
        <span class="label">Title:</span>
        <span class="value">${escapeHtml(data.title)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Platform:</span>
        <span class="value">${escapeHtml(data.platform)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Difficulty:</span>
        <span class="value"><span class="difficulty ${data.difficulty}">${data.difficulty}</span></span>
      </div>
      <div class="detail-row">
        <span class="label">Topic:</span>
        <span class="value">${escapeHtml(data.topic)}</span>
      </div>
      <div class="detail-row">
        <span class="label">Status:</span>
        <span class="value">${data.solved ? '✓ Solved' : '○ Not Solved'}</span>
      </div>
      <div class="detail-row">
        <span class="label">URL:</span>
        <span class="value" style="font-size: 11px; word-break: break-all;">${escapeHtml(data.url)}</span>
      </div>
      ${gfgNote}
    `;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function showStatus(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.className = isError ? 'error' : 'success';
    statusMessage.classList.remove('hidden');
    
    setTimeout(() => {
      statusMessage.classList.add('hidden');
    }, 5000);
  }

  // Save settings
  saveSettingsButton.addEventListener('click', () => {
    const sheetId = sheetIdInput.value.trim();
    if (!sheetId) {
      showStatus('Please enter a valid Sheet ID', true);
      return;
    }
    
    chrome.storage.local.set({ sheetId }, () => {
      showStatus('Settings saved successfully!');
    });
  });

  // Authorize Google Sheets
  authButton.addEventListener('click', async () => {
    try {
      // Detect if running on Brave
      const isBrave = navigator.brave && await navigator.brave.isBrave();
      
      if (isBrave) {
        const proceed = confirm(
          'Brave Browser Detected!\n\n' +
          'If authorization fails:\n' +
          '1. Click the Brave Shield icon\n' +
          '2. Turn OFF shields for accounts.google.com\n' +
          '3. Set cookies to "Allow all cookies"\n' +
          '4. Try authorizing again\n\n' +
          'Click OK to proceed with authorization.'
        );
        if (!proceed) return;
      }
      
      const token = await new Promise((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive: true }, (token) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve(token);
          }
        });
      });

      if (token) {
        chrome.storage.local.set({ 
          isAuthenticated: true
        }, () => {
          authStatus.textContent = '✓ Authorized';
          authStatus.style.color = '#28a745';
          showStatus('Successfully authorized!');
        });
      }
    } catch (error) {
      console.error('Authorization error:', error);
      const isBrave = navigator.brave && await navigator.brave.isBrave();
      const braveMsg = isBrave ? '\n\nBrave users: Disable Brave Shields for accounts.google.com and try again.' : '';
      showStatus('Authorization failed. Please try again.' + braveMsg, true);
    }
  });

  // Refresh token setup (auto-renewing tokens)
  useRefreshTokenButton.addEventListener('click', async () => {
    const clientId = clientIdInput.value.trim();
    const clientSecret = clientSecretInput.value.trim();
    const refreshToken = refreshTokenInput.value.trim();
    
    if (!clientId || !clientSecret || !refreshToken) {
      showStatus('Please fill in all fields', true);
      return;
    }

    // Test the refresh token by getting an access token
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token'
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        const accessToken = data.access_token;
        const expiresIn = data.expires_in || 3600;
        const expiry = Date.now() + (expiresIn * 1000);
        
        // Store everything
        chrome.storage.local.set({ 
          isAuthenticated: true,
          clientId: clientId,
          clientSecret: clientSecret,
          refreshToken: refreshToken,
          manualToken: accessToken,
          tokenExpiry: expiry
        }, () => {
          authStatus.textContent = '✓ Authorized (Auto-Refresh)';
          authStatus.style.color = '#28a745';
          showStatus('Auto-refresh token setup successful! Tokens will renew automatically.');
          
          // Clear inputs for security
          clientIdInput.value = '';
          clientSecretInput.value = '';
          refreshTokenInput.value = '';
        });
      } else {
        const errorData = await response.json();
        showStatus(`Failed to validate: ${errorData.error_description || 'Invalid credentials'}`, true);
      }
    } catch (error) {
      console.error('Refresh token setup error:', error);
      showStatus('Failed to setup auto-refresh token', true);
    }
  });

  // Add problem to sheet
  addButton.addEventListener('click', async () => {
    if (!currentProblemData) {
      showStatus('No problem data available', true);
      return;
    }

    const sheetId = sheetIdInput.value.trim();
    if (!sheetId) {
      showStatus('Please enter and save your Sheet ID first', true);
      return;
    }

    chrome.storage.local.get(['isAuthenticated'], async (result) => {
      if (!result.isAuthenticated) {
        showStatus('Please authorize Google Sheets first', true);
        return;
      }

      addButton.disabled = true;
      addButton.textContent = 'Adding...';

      // Check for manual token first, then try chrome.identity
      chrome.storage.local.get(['manualToken'], (storage) => {
        if (storage.manualToken) {
          // Use manual token
          processAddProblem(storage.manualToken);
        } else {
          // Get a fresh token from chrome.identity
          chrome.identity.getAuthToken({ interactive: false }, (token) => {
            if (chrome.runtime.lastError || !token) {
              showStatus('Authentication expired. Please authorize again.', true);
              chrome.storage.local.set({ isAuthenticated: false });
              authStatus.textContent = '✗ Not Authorized';
              authStatus.style.color = '#dc3545';
              addButton.disabled = false;
              addButton.textContent = 'Add to Sheet';
              return;
            }
            processAddProblem(token);
          });
        }
      });
      
      function processAddProblem(token) {
        // Send message to background script to add problem
        chrome.runtime.sendMessage({
          action: 'addProblem',
          data: {
            ...currentProblemData,
            dateSolved: currentProblemData.solved ? new Date().toISOString().split('T')[0] : '',
            dateLastRevised: '',
            notes: ''
          },
          sheetId: sheetId,
          token: token
        }, (response) => {
          if (response && response.success) {
            showStatus(response.message || 'Problem added successfully!');
          } else {
            showStatus(response?.error || 'Failed to add problem', true);
          }
          
          addButton.disabled = false;
          addButton.textContent = 'Add to Sheet';
        });
      }
    });
  });

  // Mark GFG problem as solved manually
  markSolvedButton.addEventListener('click', () => {
    if (!currentProblemData || currentProblemData.platform !== 'GeeksforGeeks') {
      return;
    }

    // Update the problem data to mark as solved
    currentProblemData.solved = true;
    
    // Store in chrome.storage.local for persistence across contexts
    const storageKey = `gfg_solved_${currentProblemData.title.toLowerCase().replace(/\s+/g, '_')}`;
    const solvedData = {};
    solvedData[storageKey] = 'true';
    chrome.storage.local.set(solvedData);
    
    // Also inject a script to set localStorage in the page context
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          func: (key) => { localStorage.setItem(key, 'true'); },
          args: [storageKey]
        });
      }
    });
    
    // Update the display
    displayProblemInfo(currentProblemData);
    markSolvedButton.classList.add('hidden');
    
    // Update chrome storage for current problem
    chrome.storage.local.set({ currentProblem: currentProblemData });
    
    showStatus('Problem marked as solved. Click "Add to Sheet" to save.');
  });

  // Star/Unstar problem
  starButton.addEventListener('click', async () => {
    if (!currentProblemData) return;
    
    const sheetId = sheetIdInput.value.trim();
    if (!sheetId) {
      showStatus('Please enter and save your Sheet ID first', true);
      return;
    }

    chrome.storage.local.get(['isAuthenticated'], async (result) => {
      if (!result.isAuthenticated) {
        showStatus('Please authorize Google Sheets first', true);
        return;
      }

      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        if (chrome.runtime.lastError || !token) {
          showStatus('Authentication expired. Please authorize again.', true);
          return;
        }

        starButton.disabled = true;
        const newStarState = !isStarred;

        chrome.runtime.sendMessage({
          action: 'starProblem',
          url: currentProblemData.url,
          starred: newStarState,
          sheetId: sheetId,
          token: token
        }, (response) => {
          if (response && response.success) {
            isStarred = newStarState;
            starButton.textContent = isStarred ? 'Starred' : 'Star Problem';
            showStatus(response.message);
          } else {
            showStatus(response?.error || 'Failed to star problem', true);
          }
          starButton.disabled = false;
        });
      });
    });
  });

  // Show revision suggestions
  showRevisionsButton.addEventListener('click', async () => {
    const sheetId = sheetIdInput.value.trim();
    if (!sheetId) {
      showStatus('Please enter and save your Sheet ID first', true);
      return;
    }

    chrome.storage.local.get(['isAuthenticated'], async (result) => {
      if (!result.isAuthenticated) {
        showStatus('Please authorize Google Sheets first', true);
        return;
      }

      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        if (chrome.runtime.lastError || !token) {
          showStatus('Authentication expired. Please authorize again.', true);
          return;
        }

        revisionList.innerHTML = '<p class="loading">Loading...</p>';
        revisionSection.classList.remove('hidden');

        chrome.runtime.sendMessage({
          action: 'getRevisionSuggestions',
          sheetId: sheetId,
          token: token
        }, (response) => {
          if (response && response.success) {
            displayRevisionSuggestions(response.problems);
          } else {
            revisionList.innerHTML = `<p class="error">${response?.error || 'Failed to load suggestions'}</p>`;
          }
        });
      });
    });
  });

  // Close revision section
  closeRevisionsButton.addEventListener('click', () => {
    revisionSection.classList.add('hidden');
  });

  function displayRevisionSuggestions(problems) {
    if (problems.length === 0) {
      revisionList.innerHTML = '<p>No problems to revise! All caught up!</p>';
      return;
    }

    const priorityLabels = {
      4: 'Starred + NeetCode',
      3: 'Starred',
      2: 'NeetCode',
      1: 'Old Problem'
    };

    let html = `<div class="revision-count">Found ${problems.length} problem(s) to revise</div>`;
    
    let currentTopic = '';
    problems.forEach(problem => {
      // Add topic header if changed
      if (problem.topic !== currentTopic) {
        currentTopic = problem.topic;
        html += `<div class="topic-header">${currentTopic}</div>`;
      }
      
      const priorityLabel = priorityLabels[problem.priority] || '';
      html += `
        <div class="revision-item priority-${problem.priority}">
          <div class="revision-header">
            <span class="priority-badge">${priorityLabel}</span>
            <span class="difficulty-badge ${problem.difficulty.toLowerCase()}">${problem.difficulty}</span>
          </div>
          <div class="problem-title">${problem.title}</div>
          <div class="revision-meta">
            Last revised: ${problem.lastRevised || 'Never'}
          </div>
          <a href="${problem.link}" target="_blank" class="revision-link">Open Problem →</a>
        </div>
      `;
    });

    revisionList.innerHTML = html;
  }

  // Refresh button
  refreshButton.addEventListener('click', () => {
    loadProblemData();
    showStatus('Problem data refreshed');
  });

  // Initial load
  loadProblemData();
});
