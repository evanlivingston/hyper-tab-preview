console.log('[hyper-tab-preview] Plugin file being loaded...');

// Configuration defaults
const defaultConfig = {
  previewWidth: 320,
  previewHeight: 220,
  previewDelay: 200,
  fontSize: 9,
  opacity: 0.95,
  previewLines: 30,
  updateInterval: 500, // ms between live updates
  colorSupport: true, // enable terminal colors in preview
  debug: false, // enable console logging (disable in production)
};

// Debug logging - only logs when debug is enabled
let DEBUG = false;
function debugLog(...args) {
  if (DEBUG) console.log('[hyper-tab-preview]', ...args);
}

// Default xterm 256 color palette (colors 16-255 are always standard)
// Colors 0-15 will be overridden by Hyper theme colors
const DEFAULT_ANSI_COLORS = [
  '#000000', '#cd0000', '#00cd00', '#cdcd00', '#0000ee', '#cd00cd', '#00cdcd', '#e5e5e5',
  '#7f7f7f', '#ff0000', '#00ff00', '#ffff00', '#5c5cff', '#ff00ff', '#00ffff', '#ffffff',
];

// Build the extended 256 color palette (colors 16-255)
const EXTENDED_COLORS = [];
// Generate 216 color cube (16-231)
for (let r = 0; r < 6; r++) {
  for (let g = 0; g < 6; g++) {
    for (let b = 0; b < 6; b++) {
      const rv = r ? r * 40 + 55 : 0;
      const gv = g ? g * 40 + 55 : 0;
      const bv = b ? b * 40 + 55 : 0;
      EXTENDED_COLORS.push(`#${rv.toString(16).padStart(2, '0')}${gv.toString(16).padStart(2, '0')}${bv.toString(16).padStart(2, '0')}`);
    }
  }
}
// Generate 24 grayscale (232-255)
for (let i = 0; i < 24; i++) {
  const v = i * 10 + 8;
  EXTENDED_COLORS.push(`#${v.toString(16).padStart(2, '0')}${v.toString(16).padStart(2, '0')}${v.toString(16).padStart(2, '0')}`);
}

// Theme colors from Hyper config (populated in decorateConfig)
let themeColors = [...DEFAULT_ANSI_COLORS];

// xterm color names - defined once at module scope to avoid allocation on every lookup
const XTERM_COLOR_NAMES = [
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'
];

// Get color from palette, using theme colors for 0-15
function getColorFromPalette(colorIndex, xtermTheme = null) {
  // If we have xterm theme colors, use those for 0-15
  if (xtermTheme && colorIndex >= 0 && colorIndex < 16) {
    const color = xtermTheme[XTERM_COLOR_NAMES[colorIndex]];
    if (color) return color;
  }

  if (colorIndex >= 0 && colorIndex < 16) {
    return themeColors[colorIndex];
  }
  if (colorIndex >= 16 && colorIndex < 256) {
    return EXTENDED_COLORS[colorIndex - 16];
  }
  return null;
}

let pluginConfig = { ...defaultConfig };

// Decorate config to read user settings and inject CSS
exports.decorateConfig = (config) => {
  if (config.tabPreview) {
    pluginConfig = { ...defaultConfig, ...config.tabPreview };
  }

  // Set debug mode from config
  DEBUG = pluginConfig.debug || false;

  // Extract theme colors from Hyper config
  // Hyper stores ANSI colors in config.colors object
  const colors = config.colors || {};
  themeColors = [
    colors.black || DEFAULT_ANSI_COLORS[0],
    colors.red || DEFAULT_ANSI_COLORS[1],
    colors.green || DEFAULT_ANSI_COLORS[2],
    colors.yellow || DEFAULT_ANSI_COLORS[3],
    colors.blue || DEFAULT_ANSI_COLORS[4],
    colors.magenta || DEFAULT_ANSI_COLORS[5],
    colors.cyan || DEFAULT_ANSI_COLORS[6],
    colors.white || DEFAULT_ANSI_COLORS[7],
    colors.lightBlack || DEFAULT_ANSI_COLORS[8],
    colors.lightRed || DEFAULT_ANSI_COLORS[9],
    colors.lightGreen || DEFAULT_ANSI_COLORS[10],
    colors.lightYellow || DEFAULT_ANSI_COLORS[11],
    colors.lightBlue || DEFAULT_ANSI_COLORS[12],
    colors.lightMagenta || DEFAULT_ANSI_COLORS[13],
    colors.lightCyan || DEFAULT_ANSI_COLORS[14],
    colors.lightWhite || DEFAULT_ANSI_COLORS[15],
  ];

  debugLog('Theme colors loaded:', themeColors.slice(0, 8));

  const bgColor = config.backgroundColor || '#1a1a1a';
  const borderColor = config.borderColor || '#333';
  const fgColor = config.foregroundColor || '#ccc';
  const fontFamily = config.fontFamily || 'Menlo, monospace';

  return Object.assign({}, config, {
    css: `
      ${config.css || ''}

      #hyper-tab-preview-tooltip {
        position: fixed;
        left: 0;
        top: 0;
        width: ${pluginConfig.previewWidth}px;
        height: ${pluginConfig.previewHeight}px;
        background: ${bgColor};
        border: 1px solid ${borderColor};
        border-radius: 6px;
        padding: 10px;
        font-size: ${pluginConfig.fontSize}px;
        font-family: ${fontFamily};
        line-height: 1.3;
        color: ${fgColor};
        overflow: hidden;
        z-index: 2147483647;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        pointer-events: none;
        display: none;
        box-sizing: border-box;
      }

      #hyper-tab-preview-tooltip.visible {
        display: block;
        animation: hyperTabPreviewFadeIn 0.15s ease-out forwards;
      }

      #hyper-tab-preview-tooltip::before {
        content: '';
        position: absolute;
        top: -6px;
        left: 50%;
        transform: translateX(-50%);
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-bottom: 6px solid ${borderColor};
      }

      #hyper-tab-preview-tooltip::after {
        content: '';
        position: absolute;
        top: -5px;
        left: 50%;
        transform: translateX(-50%);
        border-left: 5px solid transparent;
        border-right: 5px solid transparent;
        border-bottom: 5px solid ${bgColor};
      }

      #hyper-tab-preview-tooltip .preview-content {
        white-space: pre;
        overflow: hidden;
        height: 100%;
        display: block;
      }

      #hyper-tab-preview-tooltip .preview-line {
        overflow: hidden;
        text-overflow: clip;
        min-height: 1.3em;
      }

      #hyper-tab-preview-tooltip .preview-empty {
        color: ${fgColor};
        opacity: 0.5;
        font-style: italic;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
      }

      @keyframes hyperTabPreviewFadeIn {
        from {
          opacity: 0;
        }
        to {
          opacity: ${pluginConfig.opacity};
        }
      }
    `
  });
};

// Store terminal instances by UID
const terminalInstances = new Map();

// Clean up terminal instance when session closes
function cleanupTerminalInstance(uid) {
  if (terminalInstances.has(uid)) {
    terminalInstances.delete(uid);
    debugLog('Terminal instance cleaned up:', uid);
  }
}

// Use getTermProps to inject onDecorated callback - this is the official Hyper API
exports.getTermProps = (uid, parentProps, props) => {
  console.log('[hyper-tab-preview] getTermProps called with uid:', uid);
  const existingOnDecorated = props?.onDecorated;
  return Object.assign({}, props || {}, {
    onDecorated: (term) => {
      if (term) {
        console.log('[hyper-tab-preview] Terminal decorated:', uid, 'has xterm:', !!term.term);
        // Store both the Term component and try to get xterm
        terminalInstances.set(uid, term);
        console.log('[hyper-tab-preview] terminalInstances now has', terminalInstances.size, 'entries');

        // If term.term exists (the xterm instance), log it
        if (term.term) {
          console.log('[hyper-tab-preview] xterm instance available for:', uid);
        }
      }
      // Call parent's onDecorated if it exists
      if (existingOnDecorated) {
        existingOnDecorated(term);
      }
    }
  });
};

// Middleware to listen for session close events and clean up
exports.middleware = (store) => (next) => (action) => {
  if (action.type === 'SESSION_PTY_EXIT' || action.type === 'SESSION_USER_EXIT') {
    const uid = action.uid;
    if (uid) {
      cleanupTerminalInstance(uid);
    }
  }
  return next(action);
};

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Reusable segment object to reduce allocations
const segmentPool = { text: '', fg: null, bg: null, bold: false, italic: false, underline: false, dim: false };

// Extract styled HTML from a terminal line
function getStyledLineHtml(line, xtermTheme = null) {
  if (!line || typeof line.getCell !== 'function') {
    // Fallback to plain text
    const text = typeof line?.translateToString === 'function'
      ? line.translateToString(true)
      : (line?.toString ? line.toString() : '');
    return escapeHtml(text) || '&nbsp;';
  }

  const segments = [];
  // Track current segment properties directly to avoid object allocation
  let segText = '';
  let segFg = null;
  let segBg = null;
  let segBold = false;
  let segItalic = false;
  let segUnderline = false;
  let segDim = false;

  const cols = line.length;
  const cell = line.getCell(0); // Reusable cell object if supported

  for (let x = 0; x < cols; x++) {
    const c = line.getCell(x, cell) || line.getCell(x);
    if (!c) continue;

    const char = c.getChars ? c.getChars() : '';
    if (char === '') continue; // Skip empty cells (wide char continuations)

    // Get colors - xterm.js uses different methods depending on version
    let fg = null;
    let bg = null;

    // Get foreground color
    if (c.getFgColorMode) {
      const rawMode = c.getFgColorMode();
      // xterm.js may return packed attribute - extract actual mode from bits 24-25
      const mode = rawMode > 3 ? (rawMode >> 24) & 3 : rawMode;
      const colorValue = c.getFgColor ? c.getFgColor() : -1;

      // Mode: 0=default, 1=16color, 2=256color, 3=RGB
      if (mode === 3 || (c.isFgRGB && c.isFgRGB())) {
        // RGB/truecolor - colorValue contains packed RGB
        if (colorValue >= 0) {
          fg = `rgb(${(colorValue >> 16) & 255},${(colorValue >> 8) & 255},${colorValue & 255})`;
        }
      } else if (mode !== 0 && colorValue >= 0) {
        // Palette color (modes 1 and 2)
        fg = getColorFromPalette(colorValue, xtermTheme);
      }
    }

    // Get background color
    if (c.getBgColorMode) {
      const rawMode = c.getBgColorMode();
      // xterm.js may return packed attribute - extract actual mode from bits 24-25
      const mode = rawMode > 3 ? (rawMode >> 24) & 3 : rawMode;
      const colorValue = c.getBgColor ? c.getBgColor() : -1;

      if (mode === 3 || (c.isBgRGB && c.isBgRGB())) {
        // RGB/truecolor
        if (colorValue >= 0) {
          bg = `rgb(${(colorValue >> 16) & 255},${(colorValue >> 8) & 255},${colorValue & 255})`;
        }
      } else if (mode !== 0 && colorValue >= 0) {
        // Palette color
        bg = getColorFromPalette(colorValue, xtermTheme);
      }
    }

    const bold = c.isBold ? c.isBold() : false;
    const italic = c.isItalic ? c.isItalic() : false;
    const underline = c.isUnderline ? c.isUnderline() : false;
    const dim = c.isDim ? c.isDim() : false;

    // Check if style changed
    const styleChanged =
      fg !== segFg ||
      bg !== segBg ||
      bold !== segBold ||
      italic !== segItalic ||
      underline !== segUnderline ||
      dim !== segDim;

    if (styleChanged && segText) {
      // Push current segment (only allocate when actually needed)
      segments.push({ text: segText, fg: segFg, bg: segBg, bold: segBold, italic: segItalic, underline: segUnderline, dim: segDim });
    }

    if (styleChanged) {
      segText = '';
      segFg = fg;
      segBg = bg;
      segBold = bold;
      segItalic = italic;
      segUnderline = underline;
      segDim = dim;
    }

    segText += char;
  }

  // Push final segment
  if (segText) {
    segments.push({ text: segText, fg: segFg, bg: segBg, bold: segBold, italic: segItalic, underline: segUnderline, dim: segDim });
  }

  if (segments.length === 0) {
    return '&nbsp;';
  }

  // Build HTML - use array join instead of repeated concatenation
  const htmlParts = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const escapedText = escapeHtml(seg.text);

    // Build style string only if needed
    let hasStyle = seg.fg || seg.bg || seg.bold || seg.italic || seg.underline || seg.dim;
    if (hasStyle) {
      let style = '';
      if (seg.fg) style += `color:${seg.fg};`;
      if (seg.bg) style += `background:${seg.bg};`;
      if (seg.bold) style += 'font-weight:bold;';
      if (seg.italic) style += 'font-style:italic;';
      if (seg.underline) style += 'text-decoration:underline;';
      if (seg.dim) style += 'opacity:0.5;';
      htmlParts.push(`<span style="${style}">${escapedText}</span>`);
    } else {
      htmlParts.push(escapedText);
    }
  }
  return htmlParts.join('');
}

// Get terminal buffer content from xterm instance
// Returns array of { text: string, html: string } objects
function getTerminalContent(term, lineCount, useColors) {
  if (!term || !term.buffer) {
    return [];
  }

  // Make sure we get the active buffer properly
  const bufferNamespace = term.buffer;
  const buffer = bufferNamespace.active;

  if (!buffer) {
    return [];
  }

  // Get xterm theme colors directly from the terminal instance
  const xtermTheme = term.options?.theme || null;

  const totalRows = buffer.length || 0;

  // Collect all lines from the buffer
  const allLines = [];

  for (let i = 0; i < totalRows; i++) {
    let line = null;

    // Try standard API
    if (typeof buffer.getLine === 'function') {
      line = buffer.getLine(i);
    }
    // Try internal buffer
    else if (buffer._buffer && typeof buffer._buffer.getLine === 'function') {
      line = buffer._buffer.getLine(i);
    }

    if (line) {
      const text = typeof line.translateToString === 'function'
        ? line.translateToString(true)
        : (line.toString ? line.toString() : String(line));

      // Generate styled HTML if colors enabled, passing xterm theme for accurate colors
      const html = useColors ? getStyledLineHtml(line, xtermTheme) : escapeHtml(text);

      allLines.push({ text, html });
    }
  }

  // Find last non-empty line index (more efficient than repeated pop)
  let lastNonEmptyIdx = allLines.length - 1;
  while (lastNonEmptyIdx >= 0 && allLines[lastNonEmptyIdx].text.trim() === '') {
    lastNonEmptyIdx--;
  }

  // Slice once to get trimmed lines, then take last N
  const trimmedLines = lastNonEmptyIdx >= 0 ? allLines.slice(0, lastNonEmptyIdx + 1) : [];
  return trimmedLines.slice(-lineCount);
}

// Track registered event listeners for cleanup
let registeredListeners = null;

// Setup DOM-based preview on window load
exports.onRendererWindow = (window) => {
  debugLog('Plugin loaded');
  const { document } = window;

  // Clean up existing listeners if re-initializing (hot reload)
  if (registeredListeners) {
    document.removeEventListener('mouseover', registeredListeners.mouseover);
    document.removeEventListener('mouseout', registeredListeners.mouseout);
    registeredListeners = null;
  }

  // Remove existing tooltip if present (hot reload)
  const existingTooltip = document.getElementById('hyper-tab-preview-tooltip');
  if (existingTooltip) {
    existingTooltip.remove();
  }

  // Create tooltip element with inline styles to avoid CSS specificity issues
  const tooltip = document.createElement('div');
  tooltip.id = 'hyper-tab-preview-tooltip';

  // Apply styles directly to bypass any stacking context issues
  const bgColor = window.config?.backgroundColor || '#1a1a1a';
  const borderColor = window.config?.borderColor || '#333';
  const fgColor = window.config?.foregroundColor || '#ccc';
  const fontFamily = window.config?.fontFamily || 'Menlo, monospace';

  Object.assign(tooltip.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    width: `${pluginConfig.previewWidth}px`,
    height: `${pluginConfig.previewHeight}px`,
    background: bgColor,
    border: `1px solid ${borderColor}`,
    borderRadius: '6px',
    padding: '10px',
    fontSize: `${pluginConfig.fontSize}px`,
    fontFamily: fontFamily,
    lineHeight: '1.3',
    color: fgColor,
    overflow: 'hidden',
    zIndex: '2147483647',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
    pointerEvents: 'none',
    display: 'none',
    boxSizing: 'border-box',
    opacity: '0',
    // Force new stacking context at root level
    isolation: 'isolate',
  });

  // Insert as first child of body to be at top of DOM tree
  if (document.body.firstChild) {
    document.body.insertBefore(tooltip, document.body.firstChild);
  } else {
    document.body.appendChild(tooltip);
  }
  debugLog('Tooltip element created');

  let hoverTimeout = null;
  let currentUid = null;
  let updateInterval = null;
  let currentTabElement = null;
  let lastContentHash = null; // Track content changes to avoid unnecessary DOM updates

  // Cache for tab info - invalidated on state changes
  let cachedTabsInfo = null;
  let cachedTabsStateVersion = null;

  // Function to get tabs and their UIDs from Hyper's state (with caching)
  function getTabsInfo() {
    const state = window.store?.getState();
    if (!state) {
      console.log('[hyper-tab-preview] getTabsInfo: no state');
      return { tabs: [], activeUid: null };
    }

    // Debug: log the full state structure on first call
    if (!cachedTabsInfo) {
      console.log('[hyper-tab-preview] State keys:', Object.keys(state));
      console.log('[hyper-tab-preview] termGroups:', state.termGroups);
      console.log('[hyper-tab-preview] sessions:', state.sessions);
    }

    // Temporarily disable cache for debugging
    // const stateVersion = state.termGroups;
    // if (cachedTabsInfo && cachedTabsStateVersion === stateVersion) {
    //   return cachedTabsInfo;
    // }

    const activeUid = state.sessions?.activeUid;
    const termGroups = state.termGroups?.termGroups || {};
    const activeSessions = state.termGroups?.activeSessions || {};

    console.log('[hyper-tab-preview] activeUid:', activeUid);
    console.log('[hyper-tab-preview] termGroups keys:', Object.keys(termGroups));
    console.log('[hyper-tab-preview] activeSessions:', activeSessions);

    // Get active session for a termGroup (handles splits)
    function getActiveSessionForGroup(groupUid) {
      const group = termGroups[groupUid];
      console.log('[hyper-tab-preview] getActiveSessionForGroup:', groupUid, 'group:', group);
      if (!group) return null;

      // If this group has a direct session, return it
      if (group.sessionUid) {
        console.log('[hyper-tab-preview] Found sessionUid:', group.sessionUid);
        return group.sessionUid;
      }

      // Otherwise check activeSessions for this group
      const activeChild = activeSessions[groupUid];
      if (activeChild) {
        console.log('[hyper-tab-preview] Found activeChild:', activeChild);
        return getActiveSessionForGroup(activeChild);
      }

      // Fallback: check children
      if (group.children && group.children.length > 0) {
        console.log('[hyper-tab-preview] Checking children:', group.children);
        return getActiveSessionForGroup(group.children[0]);
      }

      return null;
    }

    // In Hyper, each TAB is a root termGroup (parentUid === null)
    // Get tab order from state - try termGroupsOrder first, fall back to finding root groups
    let termGroupsOrder = state.termGroups?.termGroupsOrder || [];
    console.log('[hyper-tab-preview] termGroupsOrder from state:', termGroupsOrder);

    // If termGroupsOrder is empty, find root termGroups directly
    if (termGroupsOrder.length === 0) {
      console.log('[hyper-tab-preview] termGroupsOrder empty, finding root termGroups...');
      // Log full termGroups structure to understand it
      console.log('[hyper-tab-preview] Full termGroups structure:', JSON.stringify(state.termGroups, null, 2));

      // Root termGroups have parentUid === null (these are the tabs)
      termGroupsOrder = Object.keys(termGroups).filter(uid => {
        const group = termGroups[uid];
        console.log('[hyper-tab-preview] Checking group', uid, '- parentUid:', group.parentUid);
        return group.parentUid === null;
      });
      console.log('[hyper-tab-preview] Found root termGroups:', termGroupsOrder);
    }

    // Build tabs array in display order
    const tabs = [];
    for (const termGroupUid of termGroupsOrder) {
      const sessionUid = getActiveSessionForGroup(termGroupUid);
      console.log('[hyper-tab-preview] termGroupUid:', termGroupUid, '-> sessionUid:', sessionUid);
      if (sessionUid) {
        tabs.push(sessionUid);
      }
    }
    console.log('[hyper-tab-preview] Final tabs array:', tabs);

    // Cache the result
    cachedTabsInfo = { tabs, activeUid };
    cachedTabsStateVersion = state.termGroups; // Use termGroups object as version marker

    return cachedTabsInfo;
  }

  // Find xterm instance for a given session UID
  function findTerminalForSession(sessionUid) {
    const state = window.store?.getState();
    if (!state) return null;

    // Find the termGroup containing this session
    const termGroups = state.termGroups?.termGroups || {};
    let termGroupUid = null;

    for (const [uid, group] of Object.entries(termGroups)) {
      if (group.sessionUid === sessionUid) {
        termGroupUid = uid;
        break;
      }
    }

    // Helper to extract xterm from Term component
    function getXterm(termComponent) {
      if (!termComponent) return null;
      // termComponent.term is the xterm instance
      return termComponent.term || termComponent;
    }

    // Check by termGroup UID (getTermProps uses this)
    if (termGroupUid && terminalInstances.has(termGroupUid)) {
      return getXterm(terminalInstances.get(termGroupUid));
    }

    // Fallback: check by session UID
    if (terminalInstances.has(sessionUid)) {
      return getXterm(terminalInstances.get(sessionUid));
    }

    // Method: Check if there's a terms registry on window
    if (window.terms) {
      if (termGroupUid && window.terms[termGroupUid]) {
        return getXterm(window.terms[termGroupUid]);
      }
      if (window.terms[sessionUid]) {
        return getXterm(window.terms[sessionUid]);
      }
    }

    return null;
  }

  // Build preview HTML content (shared between show and update)
  function buildPreviewContent(lines) {
    if (lines.length === 0) {
      return '<div style="color: inherit; opacity: 0.5; font-style: italic; display: flex; align-items: center; justify-content: center; height: 100%;">No output yet</div>';
    }
    // Use flex with justify-content: flex-end to align content to bottom
    const lineHtml = [];
    for (let i = 0; i < lines.length; i++) {
      lineHtml.push(`<div style="overflow: hidden; text-overflow: clip; min-height: 1.3em; flex-shrink: 0;">${lines[i].html || '&nbsp;'}</div>`);
    }
    return '<div style="white-space: pre; overflow: hidden; height: 100%; display: flex; flex-direction: column; justify-content: flex-end;">' +
      lineHtml.join('') + '</div>';
  }

  // Simple hash for content change detection
  function hashContent(lines) {
    if (lines.length === 0) return 'empty';
    // Hash based on text content only (faster than full HTML comparison)
    let hash = lines.length;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i].text;
      hash = ((hash << 5) - hash + text.length) | 0;
      // Sample a few characters for faster hashing
      if (text.length > 0) hash = ((hash << 5) - hash + text.charCodeAt(0)) | 0;
      if (text.length > 10) hash = ((hash << 5) - hash + text.charCodeAt(10)) | 0;
      if (text.length > 20) hash = ((hash << 5) - hash + text.charCodeAt(text.length - 1)) | 0;
    }
    return hash;
  }

  function updatePreviewContent(uid) {
    const term = findTerminalForSession(uid);
    const lines = term ? getTerminalContent(term, pluginConfig.previewLines, pluginConfig.colorSupport) : [];

    // Skip DOM update if content hasn't changed
    const contentHash = hashContent(lines);
    if (contentHash === lastContentHash) {
      return;
    }
    lastContentHash = contentHash;

    tooltip.innerHTML = buildPreviewContent(lines);
  }

  function showPreview(tabElement, uid) {
    console.log('[hyper-tab-preview] showPreview called for UID:', uid);

    currentTabElement = tabElement;

    const term = findTerminalForSession(uid);
    console.log('[hyper-tab-preview] Terminal found:', !!term, 'terminalInstances size:', terminalInstances.size);
    const lines = term ? getTerminalContent(term, pluginConfig.previewLines, pluginConfig.colorSupport) : [];
    console.log('[hyper-tab-preview] Got', lines.length, 'lines of content');

    lastContentHash = hashContent(lines);
    tooltip.innerHTML = buildPreviewContent(lines);

    // Position tooltip below the tab
    const rect = tabElement.getBoundingClientRect();
    const tooltipWidth = pluginConfig.previewWidth;

    let left = rect.left + (rect.width / 2) - (tooltipWidth / 2);
    left = Math.max(10, Math.min(left, window.innerWidth - tooltipWidth - 10));

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${rect.bottom + 8}px`;
    tooltip.style.display = 'block';
    tooltip.style.opacity = String(pluginConfig.opacity);

    // Start live update interval
    if (updateInterval) {
      clearInterval(updateInterval);
    }
    updateInterval = setInterval(() => {
      if (currentUid) {
        updatePreviewContent(currentUid);
      }
    }, pluginConfig.updateInterval);

    debugLog('Tooltip positioned at:', left, rect.bottom + 8);
  }

  function hidePreview() {
    if (updateInterval) {
      clearInterval(updateInterval);
      updateInterval = null;
    }
    tooltip.style.display = 'none';
    tooltip.style.opacity = '0';
    currentUid = null;
    currentTabElement = null;
    lastContentHash = null;
  }

  // Cache for tab elements query (invalidated when hovering different container)
  let cachedTabsContainer = null;
  let cachedTabElements = null;

  // Event delegation for tab hover
  function handleMouseOver(e) {
    let tabEl = e.target;

    // Debug: log what element we're hovering
    console.log('[hyper-tab-preview] mouseover target:', tabEl.tagName, tabEl.className);

    while (tabEl && tabEl !== document.body) {
      const classList = tabEl.classList;
      if (classList && (
        classList.contains('tab_tab') ||
        classList.contains('tab_text') ||
        classList.contains('tab_textInner') ||
        tabEl.getAttribute('data-is-tab')
      )) {
        console.log('[hyper-tab-preview] Found tab element:', tabEl.className);
        while (tabEl && !tabEl.classList?.contains('tab_tab')) {
          tabEl = tabEl.parentElement;
        }
        break;
      }
      tabEl = tabEl.parentElement;
    }

    if (!tabEl || tabEl === document.body) {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
        hoverTimeout = null;
      }
      hidePreview();
      return;
    }

    const tabsContainer = tabEl.parentElement;
    if (!tabsContainer) return;

    // Cache tab elements query - only re-query if container changed
    if (tabsContainer !== cachedTabsContainer) {
      cachedTabsContainer = tabsContainer;
      cachedTabElements = Array.from(tabsContainer.querySelectorAll('.tab_tab'));
    }

    const tabIndex = cachedTabElements.indexOf(tabEl);
    if (tabIndex < 0) return;

    const { tabs, activeUid } = getTabsInfo();
    const uid = tabs[tabIndex];
    console.log('[hyper-tab-preview] Tab index:', tabIndex, 'UID:', uid, 'Active UID:', activeUid, 'All tabs:', tabs);

    // Don't show preview for active tab
    if (!uid || uid === activeUid) {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
        hoverTimeout = null;
      }
      hidePreview();
      return;
    }

    if (uid === currentUid) return;

    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
    }

    currentUid = uid;

    hoverTimeout = setTimeout(() => {
      showPreview(tabEl, uid);
    }, pluginConfig.previewDelay);
  }

  function handleMouseOut(e) {
    const related = e.relatedTarget;

    let el = related;
    while (el && el !== document.body) {
      if (el.classList?.contains('tab_tab') || el.classList?.contains('tabs_nav')) {
        return;
      }
      el = el.parentElement;
    }

    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    hidePreview();
  }

  // Register listeners and store references for cleanup
  document.addEventListener('mouseover', handleMouseOver);
  document.addEventListener('mouseout', handleMouseOut);
  registeredListeners = { mouseover: handleMouseOver, mouseout: handleMouseOut };
};

// Export for debugging
exports.getTerminalInstances = () => terminalInstances;
