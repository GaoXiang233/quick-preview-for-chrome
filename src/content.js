(function() {
  let selectionText = '';
  
  document.addEventListener('mouseup', (e) => {
    const selection = window.getSelection();
    selectionText = selection.toString().trim();
  });
  
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'getClipboard') {
      getClipboardContent()
        .then(content => {
          if (content && content.trim()) {
            chrome.runtime.sendMessage({
              action: 'previewCode',
              code: content
            });
          }
        })
        .catch(err => {
          console.error('Failed to read clipboard:', err);
          showNotification('无法读取剪贴板，请检查权限设置');
        });
    } else if (message.action === 'getSelection') {
      sendResponse({ text: selectionText });
    }
    return true;
  });
  
  async function getClipboardContent() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        return await navigator.clipboard.readText();
      } else {
        return readClipboardFallback();
      }
    } catch (e) {
      return readClipboardFallback();
    }
  }
  
  function readClipboardFallback() {
    const textarea = document.createElement('textarea');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    
    try {
      if (document.execCommand('paste')) {
        const content = textarea.value;
        document.body.removeChild(textarea);
        return content;
      }
    } catch (e) {
      console.error('execCommand paste failed:', e);
    }
    
    document.body.removeChild(textarea);
    return '';
  }
  
  function showNotification(message, type = 'warning') {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 999999;
      padding: 12px 20px;
      border-radius: 8px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      animation: slideIn 0.3s ease;
    `;
    
    if (type === 'warning') {
      notification.style.backgroundColor = '#fff3cd';
      notification.style.color = '#856404';
      notification.style.border = '1px solid #ffeaa7';
    } else if (type === 'success') {
      notification.style.backgroundColor = '#d4edda';
      notification.style.color = '#155724';
      notification.style.border = '1px solid #c3e6cb';
    } else {
      notification.style.backgroundColor = '#f8f9fa';
      notification.style.color = '#495057';
      notification.style.border = '1px solid #dee2e6';
    }
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }
  
  if (!document.querySelector('#qp-notification-styles')) {
    const style = document.createElement('style');
    style.id = 'qp-notification-styles';
    style.textContent = `
      @keyframes slideIn {
        from {
          opacity: 0;
          transform: translateX(100px);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }
      @keyframes slideOut {
        from {
          opacity: 1;
          transform: translateX(0);
        }
        to {
          opacity: 0;
          transform: translateX(100px);
        }
      }
    `;
    document.head.appendChild(style);
  }
})();
