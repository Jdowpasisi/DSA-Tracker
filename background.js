// Background service worker

// Helper function to format date as M/D/YYYY
function formatDate(date) {
  const month = date.getMonth() + 1; // Months are 0-indexed
  const day = date.getDate();
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

// Helper function to normalize URLs for comparison
function normalizeUrl(url) {
  if (!url) return '';
  // Remove query parameters (? and everything after)
  let normalized = url.split('?')[0];
  // Remove hash fragments (# and everything after)
  normalized = normalized.split('#')[0];
  // Remove trailing slash and /description
  normalized = normalized.replace(/\/description\/?$/, '').replace(/\/$/, '');
  
  // Normalize GFG URLs: handle both www.geeksforgeeks.org and practice.geeksforgeeks.org
  normalized = normalized.replace('practice.geeksforgeeks.org', 'www.geeksforgeeks.org');
  
  // Remove trailing /0 or /1 from GFG problem URLs (e.g., /problems/name/0 -> /problems/name)
  if (normalized.includes('geeksforgeeks.org/problems/')) {
    normalized = normalized.replace(/\/[01]$/, '');
  }
  
  return normalized.toLowerCase();
}

// Helper function to remove problem number from title
function cleanTitle(title) {
  if (!title) return '';
  // Remove leading numbers followed by a dot and space (e.g., "2. " from "2. Add Two Numbers")
  return title.replace(/^\d+\.\s*/, '').trim();
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'addProblem') {
    handleAddProblem(request.data, request.sheetId, request.token)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep the message channel open for async response
  } else if (request.action === 'starProblem') {
    handleStarProblem(request.url, request.starred, request.sheetId, request.token)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  } else if (request.action === 'getRevisionSuggestions') {
    getRevisionSuggestions(request.sheetId, request.token)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

async function handleAddProblem(problemData, sheetId, token) {
  try {
    // First, check if the problem already exists in the sheet
    const existingData = await getSheetData(sheetId, token);
    const existingProblem = findExistingProblem(existingData, problemData);

    if (existingProblem) {
      // Problem exists - update or skip based on status
      const rowIndex = existingProblem.rowIndex;
      const existingRow = existingProblem.row;
      const updateResult = await updateExistingProblem(sheetId, token, rowIndex, existingRow, problemData);
      return {
        success: true,
        message: updateResult.message
      };
    } else {
      // Problem doesn't exist - add it
      const addResult = await addNewProblem(sheetId, token, problemData);
      return {
        success: true,
        message: 'Problem added to sheet successfully!'
      };
    }
  } catch (error) {
    console.error('Error in handleAddProblem:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

async function getSheetData(sheetId, token) {
  // Get the topic/sheet name based on the problem's topic
  // For simplicity, we'll use the first sheet for now
  const range = 'A:I'; // Columns: Topic, Problem Name, Difficulty, Status, Date Last Revised, Link, Is NeetCode 150, Starred, Extra Notes
  
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch sheet data: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return data.values || [];
}

function findExistingProblem(sheetData, problemData) {
  // Skip header row (index 0)
  const searchUrl = normalizeUrl(problemData.url);
  
  for (let i = 1; i < sheetData.length; i++) {
    const row = sheetData[i];
    // Check if problem name matches (column B, index 1)
    if (row[1] && row[1].toLowerCase().includes(problemData.title.toLowerCase())) {
      console.log('Found by title match:', row[1]);
      return {
        rowIndex: i + 1, // +1 because sheet rows are 1-indexed
        row: row
      };
    }
    // Also check by URL (column F, index 5 - Link column) with normalization
    if (row[5] && normalizeUrl(row[5]) === searchUrl) {
      console.log('Found by URL match:', row[5]);
      return {
        rowIndex: i + 1,
        row: row
      };
    }
  }
  console.log('Problem not found in sheet');
  return null;
}

async function updateExistingProblem(sheetId, token, rowIndex, existingRow, problemData) {
  const today = formatDate(new Date());
  
  // Check current status (column D, index 3)
  const currentStatus = existingRow[3] || '';
  const newStatus = problemData.solved ? 'Solved' : 'Unsolved';
  
  console.log(`Current status: ${currentStatus}, New status: ${newStatus}, Row: ${rowIndex}`);
  
  // Case 1: Unsolved problem in sheet, trying to add as unsolved → no changes
  if (currentStatus.toLowerCase() === 'unsolved' && newStatus === 'Unsolved') {
    return { message: 'Problem already exists as Unsolved. No changes made.' };
  }
  
  // Case 2: Unsolved problem in sheet, trying to add as solved → update to solved + add date
  if (currentStatus.toLowerCase() === 'unsolved' && newStatus === 'Solved') {
    const range = `D${rowIndex}:E${rowIndex}`;
    const values = [
      ['Solved', today]
    ];

    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          values: values
        })
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to update problem: ${response.status} ${response.statusText}`);
    }

    await response.json();
    return { message: 'Problem status updated from Unsolved to Solved!' };
  }
  
  // Case 3: Solved problem in sheet, trying to add as solved → update date only
  if (currentStatus.toLowerCase() === 'solved' && newStatus === 'Solved') {
    const range = `E${rowIndex}`;
    const values = [
      [today]
    ];

    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          values: values
        })
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to update problem: ${response.status} ${response.statusText}`);
    }

    await response.json();
    return { message: 'Date Last Revised updated to today!' };
  }
  
  // Case 4: Solved problem in sheet, trying to add as unsolved → no changes (shouldn't happen)
  return { message: 'Problem already exists. No changes made.' };
}

async function addNewProblem(sheetId, token, problemData) {
  const today = formatDate(new Date());
  
  // Clean the title (remove problem number) and normalize URL
  const cleanedTitle = cleanTitle(problemData.title);
  const normalizedUrl = normalizeUrl(problemData.url);
  
  // Prepare row data: Topic, Problem Name, Difficulty, Status, Date Last Revised, Link, Is NeetCode 150, Starred, Extra Notes
  const rowData = [
    problemData.topic || 'General', // A: Topic
    cleanedTitle, // B: Problem Name (without number)
    problemData.difficulty || 'Medium', // C: Difficulty
    problemData.solved ? 'Solved' : 'Unsolved', // D: Status
    problemData.solved ? today : '', // E: Date Last Revised (only if solved)
    problemData.url, // F: Link (use original URL, not normalized)
    problemData.isNeetCode ? 'Yes' : 'No', // G: Is NeetCode 150
    'No', // H: Starred (default to No)
    '' // I: Extra Notes
  ];

  // First, try to find the appropriate sheet based on topic
  const sheetName = await findOrCreateTopicSheet(sheetId, token, problemData.topic);
  
  const range = `${sheetName}!A:I`;
  
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values: [rowData]
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to add problem: ${response.status} ${response.statusText}`);
  }

  return await response.json();
}

async function findOrCreateTopicSheet(sheetId, token, topic) {
  // Get list of sheets in the spreadsheet
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    // If we can't get the sheets, just use the first sheet
    return 'Sheet1';
  }

  const data = await response.json();
  const sheets = data.sheets || [];
  
  // Try to find a sheet matching the topic
  const topicLower = topic.toLowerCase();
  for (const sheet of sheets) {
    const sheetTitle = sheet.properties.title.toLowerCase();
    if (sheetTitle.includes(topicLower) || topicLower.includes(sheetTitle)) {
      return sheet.properties.title;
    }
  }

  // If no matching sheet found, use the first sheet
  return sheets.length > 0 ? sheets[0].properties.title : 'Sheet1';
}

// Handle starring/unstarring a problem
async function handleStarProblem(url, starred, sheetId, token) {
  try {
    const existingData = await getSheetData(sheetId, token);
    const normalizedUrl = normalizeUrl(url);
    
    // Find the problem by URL or title
    for (let i = 1; i < existingData.length; i++) {
      const row = existingData[i];
      const rowUrl = row[5] ? normalizeUrl(row[5]) : '';
      
      if (rowUrl && rowUrl === normalizedUrl) {
        
        // Update column H (Starred, index 7)
        const range = `H${rowIndex}`;
        const values = [[starred ? 'Yes' : 'No']];
        
        const response = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
          {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ values })
          }
        );
        
        if (!response.ok) {
          throw new Error(`Failed to star problem: ${response.status}`);
        }
        
        return {
          success: true,
          message: starred ? 'Problem starred!' : 'Star removed!'
        };
      }
    }
    
    return {
      success: false,
      error: 'Problem not found in sheet'
    };
  } catch (error) {
    console.error('Error starring problem:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// Get revision suggestions based on priority
async function getRevisionSuggestions(sheetId, token) {
  try {
    const sheetData = await getSheetData(sheetId, token);
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    
    const problems = [];
    
    // Skip header row
    for (let i = 1; i < sheetData.length; i++) {
      const row = sheetData[i];
      const topic = row[0] || 'General';
      const status = row[3] || '';
      const dateLastRevised = row[4] || '';
      const link = row[5] || '';
      const isNeetCode = row[6] || 'No';
      const starred = row[7] || 'No';
      
      // Only include solved problems
      if (status.toLowerCase() !== 'solved') continue;
      
      // Parse the date (M/D/YYYY format)
      let lastRevisedDate = null;
      if (dateLastRevised) {
        const parts = dateLastRevised.split('/');
        if (parts.length === 3) {
          lastRevisedDate = new Date(parts[2], parts[0] - 1, parts[1]);
        }
      }
      
      // Skip if solved within last 30 days
      if (lastRevisedDate && lastRevisedDate > thirtyDaysAgo) continue;
      
      // Calculate priority
      let priority = 0;
      const isStarred = starred.toLowerCase().trim() === 'yes';
      const isNC = isNeetCode.toLowerCase().trim() === 'yes';
      
      if (isStarred && isNC) priority = 4; // Highest
      else if (isStarred) priority = 3;
      else if (isNC) priority = 2;
      else priority = 1; // Last solved > 30 days ago
      
      console.log(`Problem: ${row[1]}, Starred: ${starred}, NeetCode: ${isNeetCode}, Priority: ${priority}`);
      
      problems.push({
        topic: topic,
        title: row[1] || 'Unknown',
        difficulty: row[2] || 'Medium',
        link: link,
        lastRevised: dateLastRevised,
        priority: priority,
        starred: isStarred,
        neetCode: isNC
      });
    }
    
    // Sort by priority (highest first), then by topic, then by date (oldest first)
    problems.sort((a, b) => {
      if (a.priority !== b.priority) {
        return b.priority - a.priority; // Higher priority first
      }
      // If same priority, sort by topic alphabetically
      if (a.topic !== b.topic) {
        return a.topic.localeCompare(b.topic);
      }
      // If same priority and topic, older problems first
      if (!a.lastRevised) return -1;
      if (!b.lastRevised) return 1;
      const dateA = new Date(a.lastRevised.split('/').reverse().join('-'));
      const dateB = new Date(b.lastRevised.split('/').reverse().join('-'));
      return dateA - dateB;
    });
    
    // Filter to show only highest priority problems
    if (problems.length > 0) {
      const highestPriority = problems[0].priority;
      const filteredProblems = problems.filter(p => p.priority === highestPriority);
      
      return {
        success: true,
        problems: filteredProblems
      };
    }
    
    return {
      success: true,
      problems: problems
    };
  } catch (error) {
    console.error('Error getting revision suggestions:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// Listen for installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('DSA Problem Tracker installed');
});
