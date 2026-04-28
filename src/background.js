chrome.runtime.onInstalled.addListener(function() {
  chrome.contextMenus.create({
    id: "quick-preview",
    title: "快速预览代码(&Q)",
    contexts: ["page", "selection"]
  });
});

chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (info.menuItemId === "quick-preview") {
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
