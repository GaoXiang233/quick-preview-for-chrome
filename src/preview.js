(function() {
  let currentCode = '';
  let currentLanguage = 'auto';
  let detectedLanguage = '';
  let history = [];
  let historyIndex = -1;
  let isDarkTheme = false;

  const elements = {
    codeContent: document.getElementById('code-content'),
    previewIframe: document.getElementById('preview-iframe'),
    languageBadge: document.getElementById('language-badge'),
    languageSelect: document.getElementById('language-select'),
    codeStats: document.getElementById('code-stats'),
    contentArea: document.getElementById('content-area'),
    notification: document.getElementById('notification'),
    themeToggle: document.getElementById('theme-toggle'),
    themeIcon: document.getElementById('theme-icon'),
    closeBtn: document.getElementById('close-btn'),
    btnCopy: document.getElementById('btn-copy'),
    btnFormat: document.getElementById('btn-format'),
    btnMinify: document.getElementById('btn-minify'),
    btnRemoveComments: document.getElementById('btn-remove-comments'),
    btnEscape: document.getElementById('btn-escape'),
    btnUndo: document.getElementById('btn-undo')
  };

  async function init() {
    loadTheme();
    await loadCode();
    bindEvents();
  }

  async function loadCode() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getStoredCode' });
      
      if (response && response.code) {
        currentCode = response.code;
        detectedLanguage = response.language || CodeUtils.detectLanguage(currentCode);
        
        if (currentLanguage === 'auto') {
          currentLanguage = detectedLanguage;
        }
        
        updateLanguageBadge();
        updateLanguageSelect();
        renderCode();
        updateStats();
        addToHistory(currentCode);
      } else {
        showNotification('未找到代码内容', 'error');
      }
    } catch (e) {
      console.error('Failed to load code:', e);
      showNotification('加载代码失败: ' + e.message, 'error');
    }
  }

  function bindEvents() {
    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        switchView(view);
        
        document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    elements.themeToggle.addEventListener('click', toggleTheme);
    elements.closeBtn.addEventListener('click', () => window.close());

    elements.btnCopy.addEventListener('click', copyCode);
    elements.btnFormat.addEventListener('click', formatCode);
    elements.btnMinify.addEventListener('click', minifyCode);
    elements.btnRemoveComments.addEventListener('click', removeComments);
    elements.btnEscape.addEventListener('click', toggleEscape);
    elements.btnUndo.addEventListener('click', undo);

    elements.languageSelect.addEventListener('change', (e) => {
      currentLanguage = e.target.value;
      if (currentLanguage === 'auto') {
        currentLanguage = CodeUtils.detectLanguage(currentCode);
      }
      updateLanguageBadge();
      renderCode();
    });

    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'c':
            if (!window.getSelection().toString()) {
              e.preventDefault();
              copyCode();
            }
            break;
          case 's':
            e.preventDefault();
            formatCode();
            break;
          case 'z':
            e.preventDefault();
            undo();
            break;
          case 'd':
            e.preventDefault();
            toggleTheme();
            break;
        }
      }
      
      if (e.key === 'Escape') {
        window.close();
      }
    });
  }

  function switchView(view) {
    const contentArea = elements.contentArea;
    
    contentArea.classList.remove('code-view', 'preview-view', 'split-view');
    
    switch (view) {
      case 'code':
        contentArea.classList.add('code-view');
        break;
      case 'preview':
        contentArea.classList.add('preview-view');
        updatePreview();
        break;
      case 'split':
        contentArea.classList.add('split-view');
        updatePreview();
        break;
    }
  }

  function renderCode() {
    const highlighted = CodeUtils.highlightCode(currentCode, currentLanguage);
    elements.codeContent.innerHTML = highlighted;
    updatePreview();
  }

  function updatePreview() {
    const iframe = elements.previewIframe;
    let content = '';
    
    if (currentLanguage === 'html') {
      content = currentCode;
    } else if (currentLanguage === 'css') {
      content = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>${currentCode}</style>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; }
            .preview-info { color: #666; font-size: 12px; margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <div class="preview-info">CSS 样式已应用。请添加 HTML 元素来预览效果。</div>
        </body>
        </html>
      `;
    } else if (currentLanguage === 'javascript') {
      content = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; }
            .output { background: #f5f5f5; padding: 15px; border-radius: 4px; margin-top: 10px; }
            .preview-info { color: #666; font-size: 12px; margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <div class="preview-info">JavaScript 将在沙盒环境中执行。控制台输出将显示在此处。</div>
          <div id="output" class="output"></div>
          <script>
            const originalLog = console.log;
            const originalError = console.error;
            const outputDiv = document.getElementById('output');
            
            function appendOutput(type, args) {
              const div = document.createElement('div');
              div.style.margin = '4px 0';
              div.style.color = type === 'error' ? '#dc3545' : '#212529';
              div.textContent = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');
              outputDiv.appendChild(div);
            }
            
            console.log = function(...args) { appendOutput('log', args); originalLog.apply(console, args); };
            console.error = function(...args) { appendOutput('error', args); originalError.apply(console, args); };
            
            try {
              ${currentCode}
            } catch(e) {
              appendOutput('error', [e.message]);
            }
          <\/script>
        </body>
        </html>
      `;
    } else if (currentLanguage === 'json') {
      content = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; }
            pre { background: #f5f5f5; padding: 15px; border-radius: 4px; overflow: auto; }
          </style>
        </head>
        <body>
          <pre>${CodeUtils.escapeHTML(currentCode)}</pre>
        </body>
        </html>
      `;
    } else {
      content = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; }
            pre { background: #f5f5f5; padding: 15px; border-radius: 4px; overflow: auto; }
          </style>
        </head>
        <body>
          <pre>${CodeUtils.escapeHTML(currentCode)}</pre>
        </body>
        </html>
      `;
    }
    
    iframe.srcdoc = content;
  }

  function updateStats() {
    const lines = currentCode.split('\n').length;
    const chars = currentCode.length;
    elements.codeStats.textContent = `${lines} 行 | ${chars} 字符`;
  }

  function updateLanguageBadge() {
    const name = CodeUtils.getLanguageName(currentLanguage);
    elements.languageBadge.textContent = name;
  }

  function updateLanguageSelect() {
    const select = elements.languageSelect;
    if (detectedLanguage) {
      for (let option of select.options) {
        if (option.value === detectedLanguage) {
          option.textContent = CodeUtils.getLanguageName(detectedLanguage) + ' (检测)';
        }
      }
    }
  }

  function addToHistory(code) {
    history = history.slice(0, historyIndex + 1);
    history.push(code);
    historyIndex = history.length - 1;
    
    if (history.length > 50) {
      history.shift();
      historyIndex--;
    }
    
    updateUndoButton();
  }

  function updateUndoButton() {
    elements.btnUndo.disabled = historyIndex <= 0;
  }

  function undo() {
    if (historyIndex > 0) {
      historyIndex--;
      currentCode = history[historyIndex];
      renderCode();
      updateStats();
      showNotification('已撤销', 'info');
    }
    updateUndoButton();
  }

  async function copyCode() {
    const success = await CodeUtils.copyToClipboard(currentCode);
    if (success) {
      showNotification('代码已复制到剪贴板', 'success');
    } else {
      showNotification('复制失败', 'error');
    }
  }

  function formatCode() {
    const formatted = CodeUtils.formatCode(currentCode, currentLanguage);
    if (formatted !== currentCode) {
      addToHistory(currentCode);
      currentCode = formatted;
      renderCode();
      updateStats();
      showNotification('代码已格式化', 'success');
    } else {
      showNotification('代码已是格式化状态', 'info');
    }
  }

  function minifyCode() {
    const minified = CodeUtils.minifyCode(currentCode, currentLanguage);
    if (minified !== currentCode) {
      addToHistory(currentCode);
      currentCode = minified;
      renderCode();
      updateStats();
      const saved = (1 - minified.length / currentCode.length) * 100;
      showNotification(`代码已压缩 (节省 ${saved.toFixed(1)}%)`, 'success');
    } else {
      showNotification('代码已是压缩状态', 'info');
    }
  }

  function removeComments() {
    const cleaned = CodeUtils.removeComments(currentCode, currentLanguage);
    if (cleaned !== currentCode) {
      addToHistory(currentCode);
      currentCode = cleaned;
      renderCode();
      updateStats();
      showNotification('注释已移除', 'success');
    } else {
      showNotification('未找到注释', 'info');
    }
  }

  let isEscaped = false;
  function toggleEscape() {
    if (isEscaped) {
      currentCode = currentCode
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'");
      isEscaped = false;
      showNotification('已反转义', 'info');
    } else {
      addToHistory(currentCode);
      currentCode = CodeUtils.escapeHTML(currentCode);
      isEscaped = true;
      showNotification('已转义', 'info');
    }
    renderCode();
    updateStats();
  }

  function loadTheme() {
    chrome.storage.local.get(['theme'], (result) => {
      isDarkTheme = result.theme === 'dark';
      applyTheme();
    });
  }

  function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    applyTheme();
    chrome.storage.local.set({ theme: isDarkTheme ? 'dark' : 'light' });
  }

  function applyTheme() {
    if (isDarkTheme) {
      document.documentElement.setAttribute('data-theme', 'dark');
      elements.themeIcon.innerHTML = `
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
      `;
    } else {
      document.documentElement.removeAttribute('data-theme');
      elements.themeIcon.innerHTML = `
        <circle cx="12" cy="12" r="5"></circle>
        <line x1="12" y1="1" x2="12" y2="3"></line>
        <line x1="12" y1="21" x2="12" y2="23"></line>
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
        <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
        <line x1="1" y1="12" x2="3" y2="12"></line>
        <line x1="21" y1="12" x2="23" y2="12"></line>
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
        <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
      `;
    }
  }

  function showNotification(message, type = 'info') {
    const notification = elements.notification;
    notification.textContent = message;
    notification.className = `notification ${type}`;
    
    setTimeout(() => notification.classList.add('show'), 10);
    
    clearTimeout(notification.timeout);
    notification.timeout = setTimeout(() => {
      notification.classList.remove('show');
    }, 3000);
  }

  init();
})();
