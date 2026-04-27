const CodeUtils = {
  detectLanguage: function(code) {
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
           !trimmed.includes('<style') &&
           !trimmed.includes('<div') &&
           !trimmed.includes('<span') &&
           !trimmed.includes('<p>') &&
           !trimmed.includes('<a '))) {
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
    
    const cssIndicators = [
      ':root', '@media', '@keyframes', '@font-face',
      'transition:', 'animation:', 'transform:', 'display:',
      'background:', 'color:', 'font-size:', 'margin:',
      'padding:', 'border:', 'width:', 'height:', 'flex:',
      'grid-template', 'position:', 'float:', 'clear:',
      ':hover', ':focus', ':active', ':first-child',
      ':last-child', ':nth-child', '::before', '::after',
      '!important', 'rgba(', 'hsla(', 'linear-gradient',
      'radial-gradient', 'var(--', 'calc(', '@supports'
    ];
    
    let cssScore = 0;
    for (const indicator of cssIndicators) {
      if (trimmed.includes(indicator)) {
        cssScore += 1;
      }
    }
    
    if (cssScore >= 2) {
      return 'css';
    }
    
    const jsKeywords = [
      'function', 'class', 'const ', 'let ', 'var ',
      '=>', 'async ', 'await ', 'return', 'if(',
      'else', 'switch', 'case', 'for(', 'while(',
      'do {', 'try {', 'catch', 'finally', 'throw',
      'new ', 'typeof', 'instanceof', 'in ', 'of ',
      'import ', 'export ', 'default', 'from ',
      'async function', 'static ', 'super(', 'extends',
      'get ', 'set ', 'yield', 'await import',
      'debugger', 'delete ', 'void ', 'null',
      'undefined', 'true', 'false', 'NaN', 'Infinity'
    ];
    
    let jsScore = 0;
    for (const keyword of jsKeywords) {
      if (trimmed.includes(keyword)) {
        jsScore += 1;
      }
    }
    
    if (trimmed.includes('//') || trimmed.includes('/*')) {
      jsScore += 0.5;
    }
    
    if (trimmed.includes('console.log') || trimmed.includes('console.error') ||
        trimmed.includes('document.') || trimmed.includes('window.')) {
      jsScore += 2;
    }
    
    if (jsScore >= 1.5) {
      return 'javascript';
    }
    
    return 'text';
  },
  
  getLanguageName: function(lang) {
    const names = {
      'html': 'HTML',
      'css': 'CSS',
      'javascript': 'JavaScript',
      'js': 'JavaScript',
      'json': 'JSON',
      'xml': 'XML',
      'text': 'Plain Text'
    };
    return names[lang] || 'Unknown';
  },
  
  formatHTML: function(code) {
    let formatted = code;
    formatted = formatted.replace(/>\s+</g, '>\n<');
    formatted = formatted.replace(/^\s+|\s+$/g, '');
    
    let indent = 0;
    const indentSize = 2;
    const lines = formatted.split('\n');
    const result = [];
    
    const selfClosingTags = ['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'param', 'source', 'track', 'wbr'];
    
    for (let line of lines) {
      line = line.trim();
      if (!line) continue;
      
      if (line.startsWith('</')) {
        indent = Math.max(0, indent - 1);
      }
      
      const selfClosingMatch = line.match(/^<([a-zA-Z0-9]+)/);
      const isSelfClosing = selfClosingMatch && selfClosingTags.includes(selfClosingMatch[1].toLowerCase());
      const isEndsWithSelfClose = line.endsWith('/>');
      const hasClosingTag = line.match(/<\/[a-zA-Z0-9]+>$/);
      const isSingleLineTag = line.match(/^<[^>]+>.*<\/[^>]+>$/);
      
      result.push(' '.repeat(indent * indentSize) + line);
      
      if (!line.startsWith('<!') && 
          !line.startsWith('<?') &&
          !isSelfClosing && 
          !isEndsWithSelfClose &&
          !hasClosingTag &&
          !isSingleLineTag &&
          line.startsWith('<') && 
          !line.startsWith('</')) {
        indent++;
      }
    }
    
    return result.join('\n');
  },
  
  formatCSS: function(code) {
    let formatted = code;
    
    formatted = formatted.replace(/\{/g, ' {\n');
    formatted = formatted.replace(/\}/g, '\n}\n');
    formatted = formatted.replace(/;/g, ';\n');
    
    formatted = formatted.split('\n').map(line => line.trim()).filter(line => line).join('\n');
    
    let indent = 0;
    const indentSize = 2;
    const lines = formatted.split('\n');
    const result = [];
    
    for (let line of lines) {
      if (line.includes('}')) {
        indent = Math.max(0, indent - 1);
      }
      
      if (line.includes('{') && !line.includes('}')) {
        result.push(' '.repeat(indent * indentSize) + line);
        indent++;
      } else if (line === '}') {
        result.push(' '.repeat(indent * indentSize) + line);
      } else {
        result.push(' '.repeat(indent * indentSize) + line);
      }
    }
    
    return result.filter(line => line.trim()).join('\n');
  },
  
  formatJavaScript: function(code) {
    let formatted = code;
    
    formatted = formatted.replace(/\{/g, ' {\n');
    formatted = formatted.replace(/\}/g, '\n}\n');
    formatted = formatted.replace(/;/g, ';\n');
    
    formatted = formatted.split('\n').map(line => line.trim()).filter(line => line).join('\n');
    
    let indent = 0;
    const indentSize = 2;
    const lines = formatted.split('\n');
    const result = [];
    
    for (let line of lines) {
      const openBraces = (line.match(/\{/g) || []).length;
      const closeBraces = (line.match(/\}/g) || []).length;
      
      if (closeBraces > openBraces) {
        indent = Math.max(0, indent - (closeBraces - openBraces));
      }
      
      result.push(' '.repeat(indent * indentSize) + line);
      
      if (openBraces > closeBraces) {
        indent += (openBraces - closeBraces);
      }
    }
    
    return result.join('\n');
  },
  
  formatJSON: function(code) {
    try {
      const parsed = JSON.parse(code);
      return JSON.stringify(parsed, null, 2);
    } catch (e) {
      return code;
    }
  },
  
  formatXML: function(code) {
    let formatted = code;
    formatted = formatted.replace(/>\s+</g, '>\n<');
    formatted = formatted.replace(/^\s+|\s+$/g, '');
    
    let indent = 0;
    const indentSize = 2;
    const lines = formatted.split('\n');
    const result = [];
    
    for (let line of lines) {
      line = line.trim();
      if (!line) continue;
      
      if (line.startsWith('</')) {
        indent = Math.max(0, indent - 1);
      }
      
      const isSelfClosing = line.endsWith('/>');
      const isProcessingInstruction = line.startsWith('<?');
      const isDeclaration = line.startsWith('<!');
      
      result.push(' '.repeat(indent * indentSize) + line);
      
      if (!isSelfClosing && !isProcessingInstruction && !isDeclaration &&
          line.startsWith('<') && !line.startsWith('</')) {
        const hasClosing = line.match(/<\/[a-zA-Z0-9]+>$/);
        const isSingleLine = line.match(/^<[^>]+>.*<\/[^>]+>$/);
        if (!hasClosing && !isSingleLine) {
          indent++;
        }
      }
    }
    
    return result.join('\n');
  },
  
  formatCode: function(code, language) {
    const lang = language || this.detectLanguage(code);
    
    switch (lang) {
      case 'html':
        return this.formatHTML(code);
      case 'css':
        return this.formatCSS(code);
      case 'javascript':
      case 'js':
        return this.formatJavaScript(code);
      case 'json':
        return this.formatJSON(code);
      case 'xml':
        return this.formatXML(code);
      default:
        return code;
    }
  },
  
  minifyHTML: function(code) {
    let minified = code;
    minified = minified.replace(/\s+/g, ' ');
    minified = minified.replace(/>\s+</g, '><');
    minified = minified.replace(/^\s+|\s+$/g, '');
    minified = minified.replace(/\s*=\s*/g, '=');
    minified = minified.replace(/\s+>/g, '>');
    minified = minified.replace(/<\s+/g, '<');
    return minified;
  },
  
  minifyCSS: function(code) {
    let minified = code;
    minified = minified.replace(/\/\*[\s\S]*?\*\//g, '');
    minified = minified.replace(/\s+/g, ' ');
    minified = minified.replace(/\s*([\{\}\:\;\,\>\+\~])\s*/g, '$1');
    minified = minified.replace(/;}/g, '}');
    minified = minified.replace(/\s+!/g, ' !');
    minified = minified.replace(/^\s+|\s+$/g, '');
    return minified;
  },
  
  minifyJavaScript: function(code) {
    let minified = code;
    minified = minified.replace(/\/\/.*$/gm, '');
    minified = minified.replace(/\/\*[\s\S]*?\*\//g, '');
    minified = minified.replace(/\s+/g, ' ');
    minified = minified.replace(/\s*([\{\}\(\)\[\]\;\,\=\+\-\*\/\%\<\>\&\|\!\?\:\.])\s*/g, '$1');
    minified = minified.replace(/^\s+|\s+$/g, '');
    minified = minified.replace(/;;+/g, ';');
    return minified;
  },
  
  minifyJSON: function(code) {
    try {
      const parsed = JSON.parse(code);
      return JSON.stringify(parsed);
    } catch (e) {
      let minified = code;
      minified = minified.replace(/\s+/g, ' ');
      minified = minified.replace(/\s*([\{\}\[\]\:\,])\s*/g, '$1');
      return minified;
    }
  },
  
  minifyXML: function(code) {
    let minified = code;
    minified = minified.replace(/>\s+</g, '><');
    minified = minified.replace(/^\s+|\s+$/g, '');
    minified = minified.replace(/\s+/g, ' ');
    return minified;
  },
  
  minifyCode: function(code, language) {
    const lang = language || this.detectLanguage(code);
    
    switch (lang) {
      case 'html':
        return this.minifyHTML(code);
      case 'css':
        return this.minifyCSS(code);
      case 'javascript':
      case 'js':
        return this.minifyJavaScript(code);
      case 'json':
        return this.minifyJSON(code);
      case 'xml':
        return this.minifyXML(code);
      default:
        return code.replace(/\s+/g, ' ').trim();
    }
  },
  
  removeComments: function(code, language) {
    const lang = language || this.detectLanguage(code);
    let result = code;
    
    result = result.replace(/\/\*[\s\S]*?\*\//g, '');
    
    if (lang === 'html' || lang === 'xml') {
      result = result.replace(/<!--[\s\S]*?-->/g, '');
    }
    
    if (lang === 'javascript' || lang === 'js' || lang === 'css') {
      result = result.replace(/\/\/.*$/gm, '');
    }
    
    result = result.replace(/\n\s*\n/g, '\n');
    
    return result.trim();
  },
  
  fixIndentation: function(code, language) {
    return this.formatCode(code, language);
  },
  
  escapeHTML: function(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
  
  highlightCode: function(code, language) {
    const lang = language || this.detectLanguage(code);
    const escaped = this.escapeHTML(code);
    
    switch (lang) {
      case 'html':
        return this.highlightHTML(escaped);
      case 'css':
        return this.highlightCSS(escaped);
      case 'javascript':
      case 'js':
        return this.highlightJavaScript(escaped);
      case 'json':
        return this.highlightJSON(escaped);
      case 'xml':
        return this.highlightXML(escaped);
      default:
        return escaped;
    }
  },
  
  highlightHTML: function(code) {
    let highlighted = code;
    
    highlighted = highlighted.replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="token comment">$1</span>');
    
    highlighted = highlighted.replace(/(&lt;\?[\s\S]*?\?&gt;)/g, '<span class="token processing">$1</span>');
    
    highlighted = highlighted.replace(/(&lt;[\/]?[a-zA-Z][a-zA-Z0-9-]*)/g, '<span class="token tag">$1</span>');
    
    highlighted = highlighted.replace(/([a-zA-Z-]+)(?=\s*=)/g, '<span class="token attr-name">$1</span>');
    
    highlighted = highlighted.replace(/(=)(["'])(.*?)(\2)/g, '$1<span class="token attr-value">$2$3$4</span>');
    
    highlighted = highlighted.replace(/(&gt;)/g, '<span class="token tag">$1</span>');
    
    return highlighted;
  },
  
  highlightCSS: function(code) {
    let highlighted = code;
    
    highlighted = highlighted.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="token comment">$1</span>');
    
    highlighted = highlighted.replace(/(@[a-zA-Z-]+)/g, '<span class="token atrule">$1</span>');
    
    highlighted = highlighted.replace(/(\{|\})/g, '<span class="token bracket">$1</span>');
    
    highlighted = highlighted.replace(/([a-zA-Z-]+)(?=\s*:)/g, '<span class="token property">$1</span>');
    
    highlighted = highlighted.replace(/(:\s*)([^;}]+)(;|$)/g, '$1<span class="token value">$2</span>$3');
    
    highlighted = highlighted.replace(/#[0-9a-fA-F]{3,8}/g, '<span class="token color">$&</span>');
    
    highlighted = highlighted.replace(/\b(\d+(\.\d+)?)(px|em|rem|%|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pt|pc|deg|rad|grad|turn|s|ms|fr|dpi|dpcm|dppx)\b/g, '<span class="token number">$&</span>');
    
    return highlighted;
  },
  
  highlightJavaScript: function(code) {
    let highlighted = code;
    
    highlighted = highlighted.replace(/(\/\/.*$)/gm, '<span class="token comment">$1</span>');
    
    highlighted = highlighted.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="token comment">$1</span>');
    
    const keywords = [
      'break', 'case', 'catch', 'class', 'const', 'continue',
      'debugger', 'default', 'delete', 'do', 'else', 'export',
      'extends', 'finally', 'for', 'function', 'if', 'import',
      'in', 'instanceof', 'let', 'new', 'return', 'static',
      'super', 'switch', 'this', 'throw', 'try', 'typeof',
      'var', 'void', 'while', 'with', 'yield', 'async', 'await',
      'null', 'undefined', 'true', 'false', 'NaN', 'Infinity'
    ];
    
    const keywordPattern = new RegExp('\\b(' + keywords.join('|') + ')\\b', 'g');
    highlighted = highlighted.replace(keywordPattern, '<span class="token keyword">$1</span>');
    
    highlighted = highlighted.replace(/(["'`])(?:(?!\1)[^\\]|\\.)*?\1/g, '<span class="token string">$&</span>');
    
    highlighted = highlighted.replace(/\b(\d+(\.\d+)?)\b/g, '<span class="token number">$1</span>');
    
    highlighted = highlighted.replace(/(\/[^\n/]+\/[gimsuy]*)/g, '<span class="token regex">$1</span>');
    
    highlighted = highlighted.replace(/([a-zA-Z_$][a-zA-Z0-9_$]*)(?=\s*\()/g, '<span class="token function">$1</span>');
    
    return highlighted;
  },
  
  highlightJSON: function(code) {
    let highlighted = code;
    
    highlighted = highlighted.replace(/"([^"\\]*(\\.[^"\\]*)*)":\s*/g, '<span class="token key">"$1"</span>: ');
    
    highlighted = highlighted.replace(/:\s*("([^"\\]*(\\.[^"\\]*)*)")/g, ': <span class="token string">$1</span>');
    
    highlighted = highlighted.replace(/:\s*(\d+(\.\d+)?)\b/g, ': <span class="token number">$1</span>');
    
    highlighted = highlighted.replace(/:\s*(true|false|null)\b/g, ': <span class="token keyword">$1</span>');
    
    return highlighted;
  },
  
  highlightXML: function(code) {
    return this.highlightHTML(code);
  },
  
  copyToClipboard: async function(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const result = document.execCommand('copy');
        document.body.removeChild(textarea);
        return result;
      }
    } catch (e) {
      console.error('Copy failed:', e);
      return false;
    }
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CodeUtils;
}
