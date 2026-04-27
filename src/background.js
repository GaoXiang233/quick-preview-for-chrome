let storedSourceCode = '';
let detectedLanguage = '';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'quick-preview-selection',
    title: '快速预览选中代码(&Q)',
    contexts: ['selection']
  });
  
  chrome.contextMenus.create({
    id: 'quick-preview-clipboard',
    title: '从剪贴板预览代码(&C)',
    contexts: ['page']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'quick-preview-selection' && info.selectionText) {
    openPreviewWithCode(info.selectionText, tab);
  } else if (info.menuItemId === 'quick-preview-clipboard') {
    sendMessageToContent(tab, { action: 'getClipboard' });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'previewCode') {
    openPreviewWithCode(message.code, sender.tab);
  } else if (message.action === 'getStoredCode') {
    sendResponse({ 
      code: storedSourceCode, 
      language: detectedLanguage 
    });
  } else if (message.action === 'storeCode') {
    storedSourceCode = message.code;
    detectedLanguage = message.language;
    sendResponse({ success: true });
  }
  return true;
});

function openPreviewWithCode(code, tab) {
  const language = detectLanguage(code);
  storedSourceCode = code;
  detectedLanguage = language;
  
  chrome.tabs.create({
    url: chrome.runtime.getURL('preview.html'),
    active: true
  });
}

function detectLanguage(code) {
  const trimmedCode = code.trim();
  
  if (trimmedCode.startsWith('{') || trimmedCode.startsWith('[')) {
    try {
      JSON.parse(trimmedCode);
      return 'json';
    } catch (e) {}
  }
  
  if (trimmedCode.startsWith('<')) {
    if (trimmedCode.includes('<?xml') || 
        trimmedCode.includes('<xml') ||
        (trimmedCode.startsWith('<') && !trimmedCode.toLowerCase().includes('html') && 
         !trimmedCode.includes('<script') && !trimmedCode.includes('<style'))) {
      return 'xml';
    }
    return 'html';
  }
  
  if (trimmedCode.includes('<!DOCTYPE') || 
      trimmedCode.includes('<html') || 
      trimmedCode.includes('<head') || 
      trimmedCode.includes('<body') ||
      trimmedCode.includes('<div') ||
      trimmedCode.includes('<span')) {
    return 'html';
  }
  
  if (trimmedCode.includes(':root') || 
      trimmedCode.includes('@media') || 
      trimmedCode.includes('@keyframes') ||
      (trimmedCode.includes('{') && trimmedCode.includes('}') && 
       !trimmedCode.includes('function') && !trimmedCode.includes('var') &&
       !trimmedCode.includes('const') && !trimmedCode.includes('let'))) {
    return 'css';
  }
  
  if (trimmedCode.includes('function') || 
      trimmedCode.includes('var ') || 
      trimmedCode.includes('const ') || 
      trimmedCode.includes('let ') ||
      trimmedCode.includes('=>') ||
      trimmedCode.includes('class ') ||
      trimmedCode.includes('import ') ||
      trimmedCode.includes('export ')) {
    return 'javascript';
  }
  
  if (trimmedCode.includes('//') || trimmedCode.includes('/*')) {
    return 'javascript';
  }
  
  return 'javascript';
}

function sendMessageToContent(tab, message) {
  if (tab && tab.id) {
    chrome.tabs.sendMessage(tab.id, message, (response) => {
      if (chrome.runtime.lastError) {
        console.log('Content script not ready, injecting...');
        injectContentScript(tab.id, message);
      }
    });
  }
}

function injectContentScript(tabId, message) {
  chrome.scripting.executeScript(
    {
      target: { tabId: tabId },
      files: ['content.js']
    },
    () => {
      if (chrome.runtime.lastError) {
        console.log('Failed to inject content script:', chrome.runtime.lastError);
      } else {
        setTimeout(() => {
          chrome.tabs.sendMessage(tabId, message);
        }, 100);
      }
    }
  );
}
