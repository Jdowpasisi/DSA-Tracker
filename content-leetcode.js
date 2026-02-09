// Content script for LeetCode
(function() {
  'use strict';

  function extractProblemData() {
    try {
      // Extract problem title
      const titleElement = document.querySelector('a[href^="/problems/"] span.text-title-large, div[class*="text-title-large"]');
      const title = titleElement ? titleElement.textContent.trim() : '';
      console.log('LeetCode: Extracted title:', title);

      // Extract difficulty
      const difficultyElement = document.querySelector('div[class*="text-difficulty"]');
      const difficulty = difficultyElement ? difficultyElement.textContent.trim() : '';

      // Extract problem URL
      const url = window.location.href;

      // Extract topic tags
      const topicElements = document.querySelectorAll('a[href^="/tag/"]');
      const topics = Array.from(topicElements).map(el => el.textContent.trim());
      const primaryTopic = topics.length > 0 ? topics[0] : 'General';

      // Check if problem is from NeetCode
      // This would need to be cross-referenced with a list of NeetCode problems
      // For now, we'll set it to false and let the user update it manually
      const isNeetCode = false;

      // Check if problem is solved
      // Be very conservative - only mark as solved if we find clear evidence
      let isSolved = false;
      
      // Look for acceptance rate or submission status that indicates a solved problem
      // Check in the problem description area for "Accepted" status
      const submissionStatus = document.querySelector('div[class*="submission-list"]');
      if (submissionStatus) {
        const acceptedStatus = submissionStatus.textContent.includes('Accepted');
        if (acceptedStatus) {
          console.log('LeetCode: Found Accepted in submission list');
          isSolved = true;
        }
      }
      
      // Check for green checkmark specifically in the title area (not elsewhere)
      if (!isSolved) {
        const titleArea = document.querySelector('div[class*="title"]');
        if (titleArea) {
          const greenCheck = titleArea.querySelector('svg[class*="text-green"], span[class*="text-green"]');
          if (greenCheck) {
            console.log('LeetCode: Found green checkmark in title area');
            isSolved = true;
          }
        }
      }
      
      console.log('LeetCode: Solved status:', isSolved);

      return {
        title: title,
        difficulty: difficulty,
        url: url,
        topic: primaryTopic,
        topics: topics,
        isNeetCode: isNeetCode,
        solved: isSolved,
        platform: 'LeetCode'
      };
    } catch (error) {
      console.error('Error extracting LeetCode problem data:', error);
      return null;
    }
  }

  // Listen for messages from the popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractData') {
      const data = extractProblemData();
      sendResponse({ success: true, data: data });
    }
    return true; // Keep the message channel open for async response
  });

  // Declare observer variable here so it's accessible in updateStoredData
  let observer;
  let isContextValid = true;

  // Store the data in Chrome storage for the popup to access
  function updateStoredData() {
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
      const data = extractProblemData();
      if (data) {
        chrome.storage.local.set({ currentProblem: data }, () => {
          if (chrome.runtime.lastError) {
            console.warn("LeetCode: Error setting storage:", chrome.runtime.lastError.message);
            isContextValid = false;
          }
        });
      }
    } catch (error) {
      console.warn("LeetCode: Error in updateStoredData:", error);
      isContextValid = false;
    }
  }

  // Initialize only if extension context is valid
  function initialize() {
    // Check if extension context is valid before initializing
    if (!chrome.runtime || !chrome.runtime.id) {
      console.warn('LeetCode: Extension context not available. Content script will not initialize.');
      return;
    }

    console.log('LeetCode: Initializing content script...');

    // Update data when page loads
    updateStoredData();
    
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
      
      if (isContextValid) {
        updateStoredData();
      }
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
