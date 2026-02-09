// Content script for GeeksforGeeks
(function() {
  'use strict';

  // Clean title by removing problem numbers and extra whitespace
  function cleanTitle(title) {
    if (!title) return '';
    // Remove patterns like "1. ", "123. ", etc.
    return title.replace(/^\d+\.\s*/, '').trim();
  }

  // Check if problem is solved by querying the GFG API or checking user submissions
  async function checkSolvedStatus(problemName) {
    try {
      // Try to check if there's a solved indicator in the problem stats
      // GFG shows solved count but not individual user status on description page
      
      // Check for any success/completed indicators
      const successIndicators = [
        '.problems_solved',
        '.user_solved',
        'div[class*="solved"]',
        'span[class*="completed"]',
        '.success-badge',
        'svg.text-green-500',
        'path[fill="#00C853"]',
        'span.text-success',
        '.header-content--solved',
        '[class*="Solved"]'
      ];
      
      for (const selector of successIndicators) {
        const elements = document.querySelectorAll(selector);
        for (const element of elements) {
          if (element && element.textContent && element.textContent.toLowerCase().includes('solved')) {
            return true;
          }
        }
      }

      // Check localStorage for user submission data
      const storageKey = `gfg_solved_${problemName.toLowerCase().replace(/\s+/g, '_')}`;
      const solved = localStorage.getItem(storageKey);
      if (solved === 'true') {
        return true;
      }
      
      // Also check chrome.storage.local (set from popup)
      try {
        const result = await new Promise((resolve) => {
          chrome.storage.local.get([storageKey], (result) => {
            resolve(result[storageKey]);
          });
        });
        if (result === 'true') {
          return true;
        }
      } catch (e) {
        console.warn('Could not access chrome.storage:', e);
      }

      // Check if we're on a problem page with submission status
      const submissionSuccess = document.querySelector('.submission-success, .verdict-success');
      if (submissionSuccess) {
        // Store this in localStorage for future reference
        localStorage.setItem(storageKey, 'true');
        return true;
      }
      
      // Check for "Accepted" text in submission results
      const allSpans = document.querySelectorAll('span');
      for (const span of allSpans) {
        if (span.textContent.trim() === 'Accepted' || span.textContent.includes('All testcases passed')) {
          localStorage.setItem(storageKey, 'true');
          return true;
        }
      }

      // Default to false since GFG doesn't clearly show solved status on description page
      return false;
    } catch (error) {
      console.warn('Error checking solved status:', error);
      return false;
    }
  }

  async function extractProblemData() {
    try {
      console.log('GFG: Starting problem data extraction...');
      console.log('GFG: Current URL:', window.location.href);
      
      // Extract problem title - GFG has different layouts
      let titleElement = document.querySelector('.problems_header_content__title__text') ||
                        document.querySelector('.problem_name') ||
                        document.querySelector('div.problems_problem_content__title__wrapper h2') ||
                        document.querySelector('div[class*="problem_content"] h2') ||
                        document.querySelector('div[class*="header_content"] h2') ||
                        document.querySelector('.problem-title') ||
                        document.querySelector('h1') || 
                        document.querySelector('.problems_header_content h3') ||
                        document.querySelector('.problem-statement h2') ||
                        document.querySelector('[class*="problemTitle"]') ||
                        document.querySelector('.pageTitle') ||
                        document.querySelector('div[class*="header"] h1');
      
      let title = titleElement ? titleElement.textContent.trim() : '';
      console.log('GFG: Raw title:', title);
      console.log('GFG: Title element found:', titleElement ? 'yes' : 'no');
      
      // If no title found, try to extract from URL
      if (!title) {
        const urlMatch = window.location.pathname.match(/\/problems\/([^\/]+)/);
        if (urlMatch && urlMatch[1]) {
          title = urlMatch[1]
            .replace(/-/g, ' ')
            .replace(/\b\w/g, l => l.toUpperCase());
          console.log('GFG: Title extracted from URL:', title);
        }
      }
      
      title = cleanTitle(title);
      console.log('GFG: Cleaned title:', title);

      if (!title) {
        console.warn('GFG: Could not extract title');
        console.log('GFG: Available h1 elements:', document.querySelectorAll('h1').length);
        console.log('GFG: Available h2 elements:', document.querySelectorAll('h2').length);
        // Log first few elements to help debug
        document.querySelectorAll('h1, h2').forEach((el, i) => {
          if (i < 5) console.log(`GFG: h${el.tagName === 'H1' ? '1' : '2'} #${i}:`, el.textContent.trim().substring(0, 100));
        });
        return null;
      }

      // Extract difficulty - GFG shows difficulty in various places
      let difficulty = 'Medium'; // Default
      const difficultySelectors = [
        '.problems_header_content span',
        '.difficulty',
        '[class*="difficulty"]',
        '.problemDifficulty',
        'span.difficulty-level',
        'div.problem-difficulty'
      ];

      for (const selector of difficultySelectors) {
        const elements = document.querySelectorAll(selector);
        for (const diffElement of elements) {
          if (diffElement) {
            const diffText = diffElement.textContent.toLowerCase().trim();
            if (diffText.includes('easy') || diffText === 'easy') {
              difficulty = 'Easy';
              break;
            } else if (diffText.includes('medium') || diffText === 'medium') {
              difficulty = 'Medium';
              break;
            } else if (diffText.includes('hard') || diffText === 'hard') {
              difficulty = 'Hard';
              break;
            }
          }
        }
        if (difficulty !== 'Medium' || difficulty === 'Medium') break;
      }

      // Extract problem URL
      const url = window.location.href.split('?')[0]; // Remove query parameters

      // Extract topics - GFG shows tags/categories
      const topicSelectors = [
        '.topic-tags a',
        '.problems_header_content a',
        '[class*="tag"] a',
        '.category-tag',
        'a[href*="/tag/"]',
        'a[href*="/category/"]'
      ];

      let topics = [];
      for (const selector of topicSelectors) {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0) {
          topics = Array.from(elements).map(el => el.textContent.trim()).filter(t => t && t.length < 50);
          if (topics.length > 0) break;
        }
      }

      // If no topics found, try to extract from problem content
      if (topics.length === 0) {
        const contentText = document.body.textContent.toLowerCase();
        const commonTopics = ['Array', 'String', 'Linked List', 'Stack', 'Queue', 'Tree', 'Graph', 
                              'Dynamic Programming', 'Greedy', 'Backtracking', 'Binary Search', 
                              'Sorting', 'Hashing', 'Heap', 'Recursion', 'Math'];
        
        for (const topic of commonTopics) {
          if (contentText.includes(topic.toLowerCase())) {
            topics.push(topic);
            break;
          }
        }
      }

      const primaryTopic = topics.length > 0 ? topics[0] : 'General';

      // GeeksforGeeks problems are typically not from NeetCode
      const isNeetCode = false;

      // Check if problem is solved
      const isSolved = await checkSolvedStatus(title);
      
      console.log('GFG Problem Data:', {
        title,
        difficulty,
        url,
        topic: primaryTopic,
        solved: isSolved
      });

      return {
        title: title,
        difficulty: difficulty,
        url: url,
        topic: primaryTopic,
        topics: topics,
        isNeetCode: isNeetCode,
        solved: isSolved,
        platform: 'GeeksforGeeks'
      };
    } catch (error) {
      console.error('Error extracting GeeksforGeeks problem data:', error);
      return null;
    }
  }

  // Listen for messages from the popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractData') {
      extractProblemData().then(data => {
        sendResponse({ success: true, data: data });
      }).catch(error => {
        console.error('Error in message handler:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // Keep message channel open for async response
    }
  });

  // Declare observer variable here so it's accessible in updateStoredData
  let observer;
  let isContextValid = true;

  // Store the data in Chrome storage for the popup to access
  async function updateStoredData() {
    // Check if the extension context is still valid
    if (!isContextValid || !chrome.runtime || !chrome.runtime.id) {
      isContextValid = false;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      return;
    }
    
    try {
      const data = await extractProblemData();
      if (data) {
        chrome.storage.local.set({ currentProblem: data }, () => {
          if (chrome.runtime.lastError) {
            console.warn("GFG: Error setting storage:", chrome.runtime.lastError.message);
            isContextValid = false;
          } else {
            console.log("GFG: Problem data stored successfully");
          }
        });
      }
    } catch (error) {
      console.warn("GFG: Error in updateStoredData:", error);
      isContextValid = false;
    }
  }

  // Initialize only if extension context is valid
  function initialize() {
    // Check if extension context is valid before initializing
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('GFG: Extension context not available. Content script will not initialize.');
      return;
    }

    console.log('GFG: Initializing content script...');

    // Wait for page to be fully loaded before extracting data
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(updateStoredData, 1000); // Wait 1 second for dynamic content
      });
    } else {
      setTimeout(updateStoredData, 1000);
    }
    
    // Observer for dynamic content changes
    observer = new MutationObserver(() => {
      // Check context validity before processing
      if (!isContextValid || !chrome.runtime || !chrome.runtime.id) {
        isContextValid = false;
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        return;
      }
      
      // Debounce: only update after changes stop for 500ms
      if (observer.timeout) {
        clearTimeout(observer.timeout);
      }
      observer.timeout = setTimeout(() => {
        if (isContextValid) {
          updateStoredData();
        }
      }, 500);
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  }

  // Start initialization
  initialize();
})();
