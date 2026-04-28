(function() {
  'use strict';
  
  // 编辑器实例
  let editor = null;
  let currentLanguage = 'auto';
  let currentTheme = 'light';
  let debounceTimer = null;
  
  // 语言检测映射
  const languagePatterns = {
    html: /<(!DOCTYPE|html|head|body|div|span|p|a|script|style|link|meta|title|img|table|tr|td|th|ul|ol|li|form|input|button|select|option|textarea)[\s>]/i,
    css: /(@(import|media|keyframes|font-face|supports)|[\.#]?[\w-]+\s*\{[^}]*\}|:\s*[\w\s#,.'"()%+-]+;)/,
    javascript: /(function\s+\w+|const\s+\w+|let\s+\w+|var\s+\w+|=>\s*\{|class\s+\w+|import\s+|export\s+|async\s+|await\s+)/,
    json: /^\s*[\{\[]([\s\S]*?)[\}\]]\s*$/,
    xml: /<\?xml|<[\w-]+:[\w-]+|xmlns=/i
  };
  
  // DOM 元素引用
  const elements = {
    languageSelect: document.getElementById('language-select'),
    themeSelect: document.getElementById('theme-select'),
    formatBtn: document.getElementById('format-btn'),
    copyBtn: document.getElementById('copy-btn'),
    clearBtn: document.getElementById('clear-btn'),
    searchInput: document.getElementById('search-input'),
    searchPrevBtn: document.getElementById('search-prev-btn'),
    searchNextBtn: document.getElementById('search-next-btn'),
    previewIframe: document.getElementById('preview-iframe'),
    refreshPreviewBtn: document.getElementById('refresh-preview-btn'),
    resizer: document.getElementById('resizer'),
    clipboardNotice: document.getElementById('clipboard-notice'),
    lineNumber: document.getElementById('line-number'),
    colNumber: document.getElementById('col-number'),
    lineCount: document.getElementById('line-count'),
    charCount: document.getElementById('char-count'),
    editorMode: document.getElementById('editor-mode'),
    formatStatus: document.getElementById('format-status'),
    codeEditor: document.getElementById('code-editor'),
    lineNumbers: document.getElementById('line-numbers')
  };
  
  // 初始化
  async function init() {
    initEditor();
    loadStoredCode();
    bindEvents();
    updateStatus();
    updateLineNumbers();
  }
  
  // 初始化编辑器
  function initEditor() {
    const textarea = elements.codeEditor;
    
    editor = {
      textarea: textarea,
      getValue: function() {
        return textarea.value;
      },
      setValue: function(value) {
        textarea.value = value;
        updateStatus();
        updateLineNumbers();
        schedulePreviewUpdate();
      },
      getCursorPosition: function() {
        return {
          line: textarea.value.substring(0, textarea.selectionStart).split('\n').length,
          column: textarea.selectionStart - textarea.value.lastIndexOf('\n', textarea.selectionStart - 1)
        };
      },
      setSelection: function(start, end) {
        textarea.setSelectionRange(start, end);
        textarea.focus();
      },
      getSelection: function() {
        return textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
      }
    };
    
    // 处理 Tab 键
    textarea.addEventListener('keydown', function(e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const value = textarea.value;
        
        if (e.shiftKey) {
          // 取消缩进
          const before = value.substring(0, start);
          const lineStart = before.lastIndexOf('\n') + 1;
          const lineText = value.substring(lineStart, end);
          
          if (lineText.startsWith('  ') || lineText.startsWith('\t')) {
            const indentSize = lineText.startsWith('\t') ? 1 : 2;
            textarea.value = value.substring(0, lineStart) + 
                              lineText.substring(indentSize) + 
                              value.substring(end);
            textarea.selectionStart = Math.max(lineStart, start - indentSize);
            textarea.selectionEnd = Math.max(lineStart, end - indentSize);
          }
        } else {
          // 缩进
          textarea.value = value.substring(0, start) + '  ' + value.substring(end);
          textarea.selectionStart = textarea.selectionEnd = start + 2;
        }
        
        updateStatus();
        updateLineNumbers();
        schedulePreviewUpdate();
      }
      
      // Ctrl+S 触发格式化
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        formatCode();
      }
      
      // Ctrl+F 聚焦搜索框
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        elements.searchInput.focus();
        elements.searchInput.select();
      }
    });
    
    // 监听输入变化
    textarea.addEventListener('input', function() {
      updateStatus();
      updateLineNumbers();
      schedulePreviewUpdate();
    });
    
    textarea.addEventListener('scroll', function() {
      syncLineNumbersScroll();
    });
    
    textarea.addEventListener('click', updateStatus);
    textarea.addEventListener('keyup', updateStatus);
  }
  
  // 更新行号
  function updateLineNumbers() {
    const code = editor.getValue();
    const lines = code ? code.split('\n').length : 1;
    let lineNumbersHtml = '';
    
    for (let i = 1; i <= lines; i++) {
      lineNumbersHtml += i + '\n';
    }
    
    elements.lineNumbers.textContent = lineNumbersHtml.trim();
  }
  
  // 同步行号滚动
  function syncLineNumbersScroll() {
    elements.lineNumbers.scrollTop = editor.textarea.scrollTop;
  }
  
  // 加载存储的代码
  function loadStoredCode() {
    chrome.storage.local.get(['quickPreviewCode', 'hasSelection'], function(result) {
      const code = result.quickPreviewCode || '';
      const hasSelection = result.hasSelection;
      
      if (code) {
        editor.setValue(code);
        detectAndSetLanguage(code);
        updatePreview();
      }
      
      if (!hasSelection && !code) {
        elements.clipboardNotice.classList.add('visible');
        // 尝试从剪贴板读取
        readFromClipboard();
      }
      
      // 清除存储的代码
      chrome.storage.local.remove(['quickPreviewCode', 'hasSelection']);
    });
  }
  
  // 从剪贴板读取
  async function readFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        editor.setValue(text);
        detectAndSetLanguage(text);
        updatePreview();
        elements.clipboardNotice.classList.remove('visible');
      }
    } catch (err) {
      console.log('无法自动读取剪贴板，请手动粘贴:', err);
    }
  }
  
  // 检测语言
  function detectLanguage(code) {
    if (!code || code.trim() === '') return 'text';
    
    // JSON 检测
    try {
      JSON.parse(code);
      return 'json';
    } catch (e) {}
    
    // 按优先级检测
    if (languagePatterns.html.test(code)) return 'html';
    if (languagePatterns.javascript.test(code)) return 'javascript';
    if (languagePatterns.css.test(code)) return 'css';
    if (languagePatterns.xml.test(code)) return 'xml';
    
    return 'text';
  }
  
  // 检测并设置语言
  function detectAndSetLanguage(code) {
    if (currentLanguage === 'auto') {
      const detected = detectLanguage(code);
      setLanguage(detected);
    }
  }
  
  // 设置语言
  function setLanguage(lang) {
    const langNames = {
      html: 'HTML',
      css: 'CSS',
      javascript: 'JavaScript',
      json: 'JSON',
      xml: 'XML',
      text: '纯文本'
    };
    elements.editorMode.textContent = langNames[lang] || lang;
  }
  
  // 绑定事件
  function bindEvents() {
    // 语言选择
    elements.languageSelect.addEventListener('change', function(e) {
      currentLanguage = e.target.value;
      if (currentLanguage === 'auto') {
        detectAndSetLanguage(editor.getValue());
      } else {
        setLanguage(currentLanguage);
      }
      schedulePreviewUpdate();
    });
    
    // 主题选择
    elements.themeSelect.addEventListener('change', function(e) {
      setTheme(e.target.value);
    });
    
    // 格式化按钮
    elements.formatBtn.addEventListener('click', formatCode);
    
    // 复制按钮
    elements.copyBtn.addEventListener('click', copyCode);
    
    // 清空按钮
    elements.clearBtn.addEventListener('click', clearEditor);
    
    // 搜索
    elements.searchInput.addEventListener('input', function(e) {
      highlightSearch(e.target.value);
    });
    
    elements.searchInput.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          findPrevious();
        } else {
          findNext();
        }
      }
    });
    
    elements.searchNextBtn.addEventListener('click', findNext);
    elements.searchPrevBtn.addEventListener('click', findPrevious);
    
    // 刷新预览
    elements.refreshPreviewBtn.addEventListener('click', updatePreview);
    
    // 分栏调整
    initResizer();
  }
  
  // 设置主题
  function setTheme(theme) {
    document.body.classList.remove('theme-light', 'theme-dark', 'theme-eye-care');
    document.body.classList.add('theme-' + theme);
    currentTheme = theme;
    
    // 切换 Prism.js 主题
    const themeLight = document.getElementById('prism-theme-light');
    const themeDark = document.getElementById('prism-theme-dark');
    const themeEyecare = document.getElementById('prism-theme-eyecare');
    
    themeLight.disabled = true;
    themeDark.disabled = true;
    themeEyecare.disabled = true;
    
    switch (theme) {
      case 'dark':
        themeDark.disabled = false;
        break;
      case 'eye-care':
        themeEyecare.disabled = false;
        break;
      default:
        themeLight.disabled = false;
    }
  }
  
  // 格式化代码
  async function formatCode() {
    const code = editor.getValue();
    if (!code || code.trim() === '') {
      showStatus('没有可格式化的代码', 'warning');
      return;
    }
    
    elements.formatBtn.disabled = true;
    showStatus('正在格式化...', 'info');
    
    try {
      let formatted = '';
      const lang = currentLanguage === 'auto' ? detectLanguage(code) : currentLanguage;
      
      // 简单的代码格式化实现
      switch (lang) {
        case 'json':
          formatted = formatJSON(code);
          break;
        case 'javascript':
          formatted = formatJavaScript(code);
          break;
        case 'html':
          formatted = formatHTML(code);
          break;
        case 'css':
          formatted = formatCSS(code);
          break;
        case 'xml':
          formatted = formatXML(code);
          break;
        default:
          formatted = code;
      }
      
      if (formatted !== code) {
        editor.setValue(formatted);
        showStatus('代码格式化成功', 'success');
      } else {
        showStatus('代码已经是格式化状态', 'info');
      }
    } catch (err) {
      console.error('格式化失败:', err);
      showStatus('格式化失败: ' + err.message, 'error');
    } finally {
      elements.formatBtn.disabled = false;
    }
  }
  
  // JSON 格式化
  function formatJSON(code) {
    try {
      const parsed = JSON.parse(code);
      return JSON.stringify(parsed, null, 2);
    } catch (e) {
      // 尝试修复常见的 JSON 问题
      let fixed = code
        .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2":')
        .replace(/'/g, '"');
      try {
        const parsed = JSON.parse(fixed);
        return JSON.stringify(parsed, null, 2);
      } catch (e2) {
        throw new Error('JSON 格式错误: ' + e.message);
      }
    }
  }
  
  // JavaScript 简单格式化
  function formatJavaScript(code) {
    let result = code
      .replace(/\{(?!\s*$)/g, '{\n')
      .replace(/(?<!\s)\}/g, '\n}')
      .replace(/;(?!\s*$)/g, ';\n')
      .replace(/,(?!\s*$)/g, ', ')
      .replace(/\n\s*\n/g, '\n\n')
      .trim();
    
    const lines = result.split('\n');
    let indent = 0;
    const formattedLines = lines.map(line => {
      line = line.trim();
      if (line.startsWith('}') || line.startsWith(']')) {
        indent = Math.max(0, indent - 1);
      }
      const indentedLine = '  '.repeat(indent) + line;
      if (line.endsWith('{') || line.endsWith('[')) {
        indent++;
      }
      return indentedLine;
    });
    
    return formattedLines.join('\n');
  }
  
  // HTML 简单格式化
  function formatHTML(code) {
    let result = code
      .replace(/></g, '>\n<')
      .replace(/\n\s*\n/g, '\n')
      .trim();
    
    const lines = result.split('\n');
    let indent = 0;
    const selfClosingTags = ['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'param', 'source', 'track', 'wbr'];
    
    const formattedLines = lines.map(line => {
      line = line.trim();
      if (!line) return '';
      
      const closeMatch = line.match(/^<\/(\w+)/);
      if (closeMatch) {
        indent = Math.max(0, indent - 1);
      }
      
      const selfClosingMatch = line.match(/^<(\w+)/);
      const isSelfClosing = selfClosingMatch && selfClosingTags.includes(selfClosingMatch[1].toLowerCase());
      
      const indentedLine = '  '.repeat(indent) + line;
      
      const openMatch = line.match(/^<(\w+)(?![^>]*\/>)/);
      if (openMatch && !isSelfClosing && !line.match(/<\/\w+>$/)) {
        indent++;
      }
      
      return indentedLine;
    });
    
    return formattedLines.filter(l => l !== '').join('\n');
  }
  
  // CSS 简单格式化
  function formatCSS(code) {
    return code
      .replace(/\{/g, ' {\n')
      .replace(/\}/g, '\n}\n')
      .replace(/;/g, ';\n')
      .replace(/:\s*/g, ': ')
      .replace(/\n\s*\n/g, '\n\n')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line)
      .map((line, index, arr) => {
        if (line.includes('{') || line.includes('}')) {
          return line;
        }
        return '  ' + line;
      })
      .join('\n');
  }
  
  // XML 简单格式化
  function formatXML(code) {
    return formatHTML(code);
  }
  
  // 复制代码
  async function copyCode() {
    const code = editor.getValue();
    if (!code) {
      showStatus('没有可复制的代码', 'warning');
      return;
    }
    
    try {
      await navigator.clipboard.writeText(code);
      showStatus('代码已复制到剪贴板', 'success');
    } catch (err) {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showStatus('代码已复制到剪贴板', 'success');
    }
  }
  
  // 清空编辑器
  function clearEditor() {
    if (editor.getValue() && !confirm('确定要清空所有代码吗？')) {
      return;
    }
    editor.setValue('');
    elements.clipboardNotice.classList.add('visible');
    showStatus('编辑器已清空', 'info');
  }
  
  // 搜索功能
  let searchMatches = [];
  let currentMatchIndex = -1;
  
  function highlightSearch(query) {
    if (!query) {
      searchMatches = [];
      currentMatchIndex = -1;
      return;
    }
    
    const code = editor.getValue();
    const regex = new RegExp(escapeRegex(query), 'gi');
    searchMatches = [];
    
    let match;
    while ((match = regex.exec(code)) !== null) {
      searchMatches.push({
        start: match.index,
        end: match.index + match[0].length
      });
    }
    
    if (searchMatches.length > 0) {
      currentMatchIndex = 0;
      selectMatch(currentMatchIndex);
    }
    
    showStatus(`找到 ${searchMatches.length} 个匹配`, 'info');
  }
  
  function findNext() {
    if (searchMatches.length === 0) return;
    currentMatchIndex = (currentMatchIndex + 1) % searchMatches.length;
    selectMatch(currentMatchIndex);
  }
  
  function findPrevious() {
    if (searchMatches.length === 0) return;
    currentMatchIndex = (currentMatchIndex - 1 + searchMatches.length) % searchMatches.length;
    selectMatch(currentMatchIndex);
  }
  
  function selectMatch(index) {
    if (index >= 0 && index < searchMatches.length) {
      const match = searchMatches[index];
      editor.setSelection(match.start, match.end);
      
      // 滚动到匹配位置
      const textarea = editor.textarea;
      const textBefore = textarea.value.substring(0, match.start);
      const lineNumber = textBefore.split('\n').length;
      const lineHeight = 21;
      textarea.scrollTop = (lineNumber - 5) * lineHeight;
      syncLineNumbersScroll();
      
      showStatus(`匹配 ${index + 1}/${searchMatches.length}`, 'info');
    }
  }
  
  function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  
  // 计划预览更新（防抖）
  function schedulePreviewUpdate() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(updatePreview, 300);
  }
  
  // 更新预览
  function updatePreview() {
    const code = editor.getValue();
    const lang = currentLanguage === 'auto' ? detectLanguage(code) : currentLanguage;
    
    let previewContent = '';
    
    switch (lang) {
      case 'html':
        previewContent = createHTMLPreview(code);
        break;
      case 'css':
        previewContent = createCSSPreview(code);
        break;
      case 'javascript':
        previewContent = createJavaScriptPreview(code);
        break;
      case 'json':
        previewContent = createJSONPreview(code);
        break;
      case 'xml':
        previewContent = createXMLPreview(code);
        break;
      default:
        previewContent = createTextPreview(code);
    }
    
    const iframe = elements.previewIframe;
    iframe.srcdoc = previewContent;
  }
  
  // HTML 预览
  function createHTMLPreview(code) {
    const hasDoctype = /<!DOCTYPE/i.test(code);
    const hasHtmlTag = /<html/i.test(code);
    
    if (hasDoctype || hasHtmlTag) {
      return code;
    }
    
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HTML Preview</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
      color: #333;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
  </style>
</head>
<body>
  <div class="preview-container">
    ${code}
  </div>
</body>
</html>`;
  }
  
  // CSS 预览
  function createCSSPreview(code) {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CSS Preview</title>
  <style>
    ${code}
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    .demo-heading { margin-top: 0; }
    .demo-paragraph { line-height: 1.6; }
    .demo-button { padding: 10px 20px; cursor: pointer; }
    .demo-link { text-decoration: none; }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1 class="demo-heading">CSS 样式预览</h1>
    <p class="demo-paragraph">这是一个段落示例，用于展示您的 CSS 样式效果。</p>
    <p class="demo-paragraph">您可以在这里看到 <a href="#" class="demo-link">链接样式</a> 的效果。</p>
    <button class="demo-button">按钮样式</button>
    <div style="margin-top: 20px; padding: 10px; border: 1px solid #ccc;">
      <strong>提示：</strong>您的 CSS 已应用于这个预览页面。
    </div>
  </div>
</body>
</html>`;
  }
  
  // JavaScript 预览
  function createJavaScriptPreview(code) {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>JavaScript Preview</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
      color: #333;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    .console-output {
      background: #1e1e1e;
      color: #d4d4d4;
      padding: 15px;
      border-radius: 4px;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 13px;
      white-space: pre-wrap;
      margin-top: 15px;
      max-height: 400px;
      overflow-y: auto;
    }
    .log-entry { margin: 2px 0; }
    .log-info { color: #4fc3f7; }
    .log-warn { color: #ffb74d; }
    .log-error { color: #ef5350; }
    .log-result { color: #81c784; }
    h1 { margin-top: 0; }
    .error-box {
      background: #ffebee;
      border: 1px solid #ef5350;
      color: #c62828;
      padding: 15px;
      border-radius: 4px;
      margin-top: 15px;
    }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1>JavaScript 执行预览</h1>
    <p>代码已在沙箱环境中执行。console.log 输出显示在下方：</p>
    <div id="console-output" class="console-output">等待执行...</div>
    <div id="error-box" class="error-box" style="display: none;"></div>
  </div>
  <script>
    (function() {
      const output = document.getElementById('console-output');
      const errorBox = document.getElementById('error-box');
      const logs = [];
      
      function addLog(msg, type = 'log') {
        let displayMsg;
        if (typeof msg === 'object') {
          try {
            displayMsg = JSON.stringify(msg, null, 2);
          } catch (e) {
            displayMsg = String(msg);
          }
        } else {
          displayMsg = String(msg);
        }
        logs.push({ type, message: displayMsg });
        renderLogs();
      }
      
      function renderLogs() {
        if (logs.length === 0) {
          output.innerHTML = '(无输出)';
          return;
        }
        output.innerHTML = logs.map(log => 
          '<div class="log-entry log-' + log.type + '">' + 
          escapeHtml(log.message) + '</div>'
        ).join('');
      }
      
      function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
      }
      
      const originalConsole = {
        log: console.log,
        info: console.info,
        warn: console.warn,
        error: console.error
      };
      
      console.log = function(...args) {
        addLog(args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '), 'log');
        originalConsole.log.apply(console, args);
      };
      
      console.info = function(...args) {
        addLog(args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '), 'info');
        originalConsole.info.apply(console, args);
      };
      
      console.warn = function(...args) {
        addLog(args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '), 'warn');
        originalConsole.warn.apply(console, args);
      };
      
      console.error = function(...args) {
        addLog(args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '), 'error');
        originalConsole.error.apply(console, args);
      };
      
      try {
        const code = ${JSON.stringify(code)};
        const result = eval(code);
        if (result !== undefined) {
          addLog('返回值: ' + (typeof result === 'object' ? JSON.stringify(result) : result), 'result');
        }
        if (logs.length === 0) {
          addLog('代码执行完成（无 console 输出）', 'info');
        }
      } catch (err) {
        errorBox.style.display = 'block';
        errorBox.innerHTML = '<strong>执行错误:</strong><br>' + 
          err.name + ': ' + err.message + 
          (err.stack ? '<br><br>' + err.stack.split('\\n').slice(0, 5).join('<br>') : '');
        addLog('错误: ' + err.name + ': ' + err.message, 'error');
      }
    })();
  <\/script>
</body>
</html>`;
  }
  
  // JSON 预览
  function createJSONPreview(code) {
    let formatted = code;
    let isValid = true;
    
    try {
      const parsed = JSON.parse(code);
      formatted = JSON.stringify(parsed, null, 2);
    } catch (e) {
      isValid = false;
    }
    
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>JSON Preview</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
      color: #333;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    h1 { margin-top: 0; }
    pre {
      background: #f5f5f5;
      padding: 15px;
      border-radius: 4px;
      overflow-x: auto;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 13px;
      line-height: 1.5;
    }
    .json-key { color: #881391; }
    .json-string { color: #1a1aa6; }
    .json-number { color: #1c00cf; }
    .json-boolean { color: #0000ff; }
    .json-null { color: #808080; }
    .invalid-json {
      background: #ffebee;
      border: 1px solid #ef5350;
      color: #c62828;
    }
    .status {
      padding: 8px 12px;
      border-radius: 4px;
      margin-bottom: 15px;
      font-weight: 500;
    }
    .status-valid {
      background: #e8f5e9;
      color: #2e7d32;
    }
    .status-invalid {
      background: #ffebee;
      color: #c62828;
    }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1>JSON 预览</h1>
    <div class="status ${isValid ? 'status-valid' : 'status-invalid'}">
      ${isValid ? '✓ 有效的 JSON' : '✗ 无效的 JSON'}
    </div>
    <pre class="${isValid ? '' : 'invalid-json'}"><code>${isValid ? highlightJSON(formatted) : escapeHtml(code)}</code></pre>
  </div>
  <script>
    function highlightJSON(json) {
      return json
        .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
        .replace(/: "([^"]*)"/g, ': <span class="json-string">"$1"</span>')
        .replace(/: (-?\\d+\\.?\\d*)/g, ': <span class="json-number">$1</span>')
        .replace(/: (true|false)/g, ': <span class="json-boolean">$1</span>')
        .replace(/: (null)/g, ': <span class="json-null">$1</span>');
    }
    
    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
  <\/script>
</body>
</html>`;
  }
  
  // XML 预览
  function createXMLPreview(code) {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>XML Preview</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
      color: #333;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    h1 { margin-top: 0; }
    pre {
      background: #f5f5f5;
      padding: 15px;
      border-radius: 4px;
      overflow-x: auto;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 13px;
      line-height: 1.5;
    }
    .xml-tag { color: #800000; }
    .xml-attr-name { color: #ff0000; }
    .xml-attr-value { color: #0000ff; }
    .xml-comment { color: #008000; }
    .xml-text { color: #000000; }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1>XML 预览</h1>
    <pre><code>${highlightXML(code)}</code></pre>
  </div>
  <script>
    function highlightXML(xml) {
      let result = escapeHtml(xml);
      
      result = result.replace(/(&lt;!--[\\s\\S]*?--&gt;)/g, '<span class="xml-comment">$1</span>');
      
      result = result.replace(/(&lt;\\/?[\\w:-]+)/g, '<span class="xml-tag">$1</span>');
      result = result.replace(/(\\/?&gt;)/g, '<span class="xml-tag">$1</span>');
      
      result = result.replace(/([\\w:-]+)=/g, '<span class="xml-attr-name">$1</span>=');
      result = result.replace(/=(".*?")/g, '=<span class="xml-attr-value">$1</span>');
      
      return result;
    }
    
    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
  <\/script>
</body>
</html>`;
  }
  
  // 纯文本预览
  function createTextPreview(code) {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Text Preview</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 20px;
      margin: 0;
      background-color: #fafafa;
      color: #333;
    }
    .preview-container {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }
    h1 { margin-top: 0; }
    pre {
      background: #f5f5f5;
      padding: 15px;
      border-radius: 4px;
      overflow-x: auto;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 13px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-wrap: break-word;
    }
  </style>
</head>
<body>
  <div class="preview-container">
    <h1>文本预览</h1>
    <pre>${escapeHtml(code)}</pre>
  </div>
  <script>
    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
  <\/script>
</body>
</html>`;
  }
  
  // 分栏调整
  function initResizer() {
    const resizer = elements.resizer;
    const editorPanel = document.querySelector('.editor-panel');
    const previewPanel = document.querySelector('.preview-panel');
    const mainContainer = document.querySelector('.main-container');
    
    let isResizing = false;
    let startX = 0;
    let startEditorWidth = 0;
    
    resizer.addEventListener('mousedown', function(e) {
      isResizing = true;
      resizer.classList.add('active');
      startX = e.clientX;
      startEditorWidth = editorPanel.offsetWidth;
      
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    });
    
    document.addEventListener('mousemove', function(e) {
      if (!isResizing) return;
      
      const containerWidth = mainContainer.offsetWidth;
      const diff = e.clientX - startX;
      const newEditorWidth = Math.max(200, Math.min(containerWidth - 200, startEditorWidth + diff));
      
      editorPanel.style.flex = 'none';
      editorPanel.style.width = newEditorWidth + 'px';
      previewPanel.style.flex = '1';
    });
    
    document.addEventListener('mouseup', function() {
      if (isResizing) {
        isResizing = false;
        resizer.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    });
  }
  
  // 更新状态栏
  function updateStatus() {
    if (!editor) return;
    
    const code = editor.getValue();
    const pos = editor.getCursorPosition();
    
    elements.lineNumber.textContent = pos.line;
    elements.colNumber.textContent = pos.column;
    elements.lineCount.textContent = code ? code.split('\n').length : 0;
    elements.charCount.textContent = code.length;
    
    if (currentLanguage === 'auto') {
      detectAndSetLanguage(code);
    }
  }
  
  // 显示状态消息
  function showStatus(message, type = 'info') {
    const statusEl = elements.formatStatus;
    const colors = {
      success: '#4caf50',
      error: '#f44336',
      warning: '#ff9800',
      info: '#2196f3'
    };
    
    statusEl.style.color = colors[type] || colors.info;
    statusEl.textContent = message;
    
    setTimeout(() => {
      if (statusEl.textContent === message) {
        statusEl.textContent = '';
      }
    }, 3000);
  }
  
  // 工具函数：HTML 转义
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  
  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  
})();
