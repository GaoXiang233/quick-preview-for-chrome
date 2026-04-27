(function() {
  const codeInput = document.getElementById('code-input');
  const btnPreview = document.getElementById('btn-preview');
  const btnPaste = document.getElementById('btn-paste');
  const notification = document.getElementById('notification');

  function showNotification(message, type = 'info') {
    notification.textContent = message;
    notification.className = `notification ${type}`;
    
    setTimeout(() => notification.classList.add('show'), 10);
    
    clearTimeout(notification.timeout);
    notification.timeout = setTimeout(() => {
      notification.classList.remove('show');
    }, 2500);
  }

  async function openPreviewWithCode(code) {
    const language = detectLanguage(code);
    
    try {
      await chrome.runtime.sendMessage({
        action: 'storeCode',
        code: code,
        language: language
      });
      
      chrome.tabs.create({
        url: chrome.runtime.getURL('preview.html'),
        active: true
      });
      
      window.close();
    } catch (e) {
      console.error('Failed to open preview:', e);
      showNotification('打开预览失败: ' + e.message, 'error');
    }
  }

  function detectLanguage(code) {
    const trimmed = code.trim();
    
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        return 'json';
      } catch (e) {}
    }
    
    if (trimmed.startsWith('<')) {
      if (trimmed.includes('<?xml') || 
          trimmed.startsWith('<xml') ||
          (trimmed.startsWith('<') && 
           !trimmed.toLowerCase().includes('html') && 
           !trimmed.includes('<script') && 
           !trimmed.includes('<style'))) {
        return 'xml';
      }
      return 'html';
    }
    
    if (trimmed.includes('<!DOCTYPE') || 
        trimmed.includes('<html') || 
        trimmed.includes('<head') || 
        trimmed.includes('<body')) {
      return 'html';
    }
    
    const cssIndicators = [':root', '@media', '@keyframes', 'transition:', 'display:', 'background:', 'color:'];
    let cssScore = 0;
    for (const indicator of cssIndicators) {
      if (trimmed.includes(indicator)) {
        cssScore += 1;
      }
    }
    if (cssScore >= 2) {
      return 'css';
    }
    
    const jsKeywords = ['function', 'class', 'const ', 'let ', 'var ', '=>', 'async ', 'await ', 'return'];
    let jsScore = 0;
    for (const keyword of jsKeywords) {
      if (trimmed.includes(keyword)) {
        jsScore += 1;
      }
    }
    if (trimmed.includes('//') || trimmed.includes('/*')) {
      jsScore += 0.5;
    }
    if (jsScore >= 1.5) {
      return 'javascript';
    }
    
    return 'text';
  }

  async function pasteFromClipboard() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          codeInput.value = text;
          showNotification('已从剪贴板粘贴', 'success');
        } else {
          showNotification('剪贴板为空', 'info');
        }
      } else {
        codeInput.value = '';
        codeInput.focus();
        if (document.execCommand('paste')) {
          const text = codeInput.value;
          if (text && text.trim()) {
            showNotification('已从剪贴板粘贴', 'success');
          } else {
            showNotification('剪贴板为空', 'info');
          }
        } else {
          showNotification('无法读取剪贴板，请手动粘贴', 'error');
        }
      }
    } catch (e) {
      console.error('Paste failed:', e);
      showNotification('粘贴失败: ' + e.message, 'error');
    }
  }

  btnPreview.addEventListener('click', () => {
    const code = codeInput.value.trim();
    if (!code) {
      showNotification('请先输入代码', 'error');
      codeInput.focus();
      return;
    }
    openPreviewWithCode(code);
  });

  btnPaste.addEventListener('click', pasteFromClipboard);

  codeInput.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        const code = codeInput.value.trim();
        if (code) {
          openPreviewWithCode(code);
        }
      } else if (e.key === 'v') {
        setTimeout(() => {
          if (codeInput.value.trim()) {
            showNotification('已粘贴代码', 'success');
          }
        }, 100);
      }
    }
  });

  codeInput.focus();
})();
