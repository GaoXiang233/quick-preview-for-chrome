const MENU_ID = "quick-preview";

function createContextMenu() {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "快速预览代码(&Q)",
    contexts: ["page", "selection"]
  });
}

chrome.runtime.onInstalled.addListener(function(details) {
  createContextMenu();
});

chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (info.menuItemId === MENU_ID) {
    const sourceCode = info.selectionText || "";
    
    chrome.storage.local.set({ 
      quickPreviewCode: sourceCode,
      hasSelection: !!info.selectionText 
    }, function() {
      chrome.windows.create({
        url: chrome.runtime.getURL("preview.html"),
        type: "popup",
        width: 1200,
        height: 800
      });
    });
  }
});

chrome.action.onClicked.addListener(function(tab) {
  chrome.storage.local.set({ 
    quickPreviewCode: "",
    hasSelection: false 
  }, function() {
    chrome.windows.create({
      url: chrome.runtime.getURL("preview.html"),
      type: "popup",
      width: 1200,
      height: 800
    });
  });
});
