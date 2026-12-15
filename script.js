(function () {
  'use strict';

  const state = {
    expr: '',
    lastExpr: '',
    result: '0',
    ans: 0,
    memory: 0,
    hasMemory: false,
    angleMode: 'DEG',
    formatMode: 'NORM',
    isSecond: false,
    isHyp: false,
    justEvaluated: false,
    hasError: false,
    history: [],
    activeTab: 'calc',
    graph: { xMin: -10, xMax: 10, yMin: -6, yMax: 6, hoverX: null, hoverY: null }
  };

  const elExpr = document.getElementById('display-expr');
  const elResult = document.getElementById('display-result');
  const elPrev = document.getElementById('display-prev');
  const elAnsHint = document.getElementById('display-ans-hint');
  const elBtnAngle = document.getElementById('btn-angle');
  const elBtnFormat = document.getElementById('btn-format');
  const elBadgeMem = document.getElementById('badge-mem');
  const elBtn2nd = document.getElementById('btn-2nd');
  const elBtnHyp = document.getElementById('btn-hyp');
  const elHistoryList = document.getElementById('history-list');
  const elToast = document.getElementById('toast');
  const elThemeIcon = document.getElementById('theme-icon');

  const elTabCalc = document.getElementById('tab-calc');
  const elTabGraph = document.getElementById('tab-graph');
  const elViewCalc = document.getElementById('view-calc');
  const elViewGraph = document.getElementById('view-graph');
  const elGraphAngleLabel = document.getElementById('graph-angle-label');
  const elFnInput1 = document.getElementById('fn-input-1');
  const elFnInput2 = document.getElementById('fn-input-2');
  const elGraphXMin = document.getElementById('graph-xmin');
  const elGraphXMax = document.getElementById('graph-xmax');
  const elGraphCanvas = document.getElementById('graph-canvas');
  const elGraphReadout = document.getElementById('graph-readout');
  const elGraphError = document.getElementById('graph-error');

  const FUNCTIONS = new Set([
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
    'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
    'log', 'ln', 'sqrt', 'cbrt', 'abs', 'exp'
  ]);

  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-12) {
      throw new Error('Domain error');
    }
    const k = Math.round(n);
    if (k > 170) throw new Error('Overflow');
    let res = 1;
    for (let i = 2; i <= k; i++) res *= i;
    return res;
  }

  function cleanZero(v) {
    if (!Number.isFinite(v)) return v;
    return Math.abs(v) < 1e-13 ? 0 : v;
  }

  function applyFunc(name, arg, angleMode) {
    const toRad = angleMode === 'DEG' ? (Math.PI / 180) : 1;
    const fromRad = angleMode === 'DEG' ? (180 / Math.PI) : 1;

    switch (name) {
      case 'sin': return cleanZero(Math.sin(arg * toRad));
      case 'cos': return cleanZero(Math.cos(arg * toRad));
      case 'tan': {
        if (angleMode === 'DEG' && Math.abs((arg % 180 + 180) % 180 - 90) < 1e-10) {
          throw new Error('Domain error');
        }
        const c = Math.cos(arg * toRad);
        if (Math.abs(c) < 1e-13) throw new Error('Domain error');
        return cleanZero(Math.sin(arg * toRad) / c);
      }
      case 'asin':
        if (arg < -1 || arg > 1) throw new Error('Domain error');
        return cleanZero(Math.asin(arg) * fromRad);
      case 'acos':
        if (arg < -1 || arg > 1) throw new Error('Domain error');
        return cleanZero(Math.acos(arg) * fromRad);
      case 'atan': return cleanZero(Math.atan(arg) * fromRad);
      case 'sinh': return Math.sinh(arg);
      case 'cosh': return Math.cosh(arg);
      case 'tanh': return Math.tanh(arg);
      case 'asinh': return Math.asinh(arg);
      case 'acosh':
        if (arg < 1) throw new Error('Domain error');
        return Math.acosh(arg);
      case 'atanh':
        if (arg <= -1 || arg >= 1) throw new Error('Domain error');
        return Math.atanh(arg);
      case 'log':
        if (arg <= 0) throw new Error('Domain error');
        return Math.log10(arg);
      case 'ln':
        if (arg <= 0) throw new Error('Domain error');
        return Math.log(arg);
      case 'sqrt':
        if (arg < 0) throw new Error('Domain error');
        return Math.sqrt(arg);
      case 'cbrt': return Math.cbrt(arg);
      case 'abs': return Math.abs(arg);
      case 'exp': return Math.exp(arg);
      default: throw new Error('Syntax error');
    }
  }

  function normalizeInput(raw) {
    return raw
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/√/g, 'sqrt')
      .replace(/∛/g, 'cbrt')
      .replace(/π/g, 'pi');
  }

  function tokenize(input) {
    const s = normalizeInput(input);
    const tokens = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }

      if (/[0-9.]/.test(ch)) {
        let numStr = '';
        let dotCount = 0;
        while (i < s.length && /[0-9.]/.test(s[i])) {
          if (s[i] === '.') dotCount++;
          if (dotCount > 1) throw new Error('Syntax error');
          numStr += s[i++];
        }
        if (i < s.length && (s[i] === 'E' || (s[i] === 'e' && i + 1 < s.length && /[0-9+\-]/.test(s[i + 1])))) {
          numStr += 'e';
          i++;
          if (i < s.length && (s[i] === '+' || s[i] === '-')) numStr += s[i++];
          let expDigits = '';
          while (i < s.length && /[0-9]/.test(s[i])) expDigits += s[i++];
          if (!expDigits) throw new Error('Syntax error');
          numStr += expDigits;
        }
        const val = Number(numStr);
        if (Number.isNaN(val)) throw new Error('Syntax error');
        tokens.push({ type: 'num', value: val });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let id = '';
        while (i < s.length && /[a-zA-Z]/.test(s[i])) id += s[i++];
        const lower = id.toLowerCase();
        if (lower === 'mod') tokens.push({ type: 'op', value: 'mod' });
        else if (lower === 'ans') tokens.push({ type: 'const', value: 'ans' });
        else if (lower === 'pi') tokens.push({ type: 'const', value: 'pi' });
        else if (lower === 'e') tokens.push({ type: 'const', value: 'e' });
        else if (lower === 'x') tokens.push({ type: 'var', value: 'x' });
        else if (FUNCTIONS.has(lower)) tokens.push({ type: 'fn', value: lower });
        else throw new Error('Syntax error');
        continue;
      }

      if ('+-*/^!%()'.includes(ch)) {
        tokens.push({ type: ch === '(' || ch === ')' ? 'paren' : 'op', value: ch });
        i++;
        continue;
      }
      throw new Error('Syntax error');
    }

    const out = [];
    for (let idx = 0; idx < tokens.length; idx++) {
      const prev = out[out.length - 1];
      const curr = tokens[idx];
      if (prev) {
        const prevIsVal = prev.type === 'num' || prev.type === 'const' || prev.type === 'var' ||
          (prev.type === 'paren' && prev.value === ')') ||
          (prev.type === 'op' && (prev.value === '!' || prev.value === '%'));
        const currStartsVal = curr.type === 'num' || curr.type === 'const' || curr.type === 'var' ||
          curr.type === 'fn' || (curr.type === 'paren' && curr.value === '(');
        if (prevIsVal && currStartsVal) out.push({ type: 'op', value: '*' });
      }
      out.push(curr);
    }
    return out;
  }

  function evaluateExpression(rawExpr, options = {}) {
    const angleMode = options.angleMode || state.angleMode;
    const ansVal = options.ans !== undefined ? options.ans : state.ans;
    const xVal = options.x;
    if (!rawExpr || !rawExpr.trim()) return 0;

    let exprStr = rawExpr.trim();
    let openCount = 0;
    for (const c of exprStr) {
      if (c === '(') openCount++;
      else if (c === ')') openCount--;
    }
    if (openCount > 0) exprStr += ')'.repeat(openCount);

    const tokens = tokenize(exprStr);
    if (tokens.length === 0) return 0;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === 'mod')) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left /= right;
        } else {
          if (right === 0) throw new Error('Division by zero');
          left = ((left % right) + right) % right;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        const res = Math.pow(base, exp);
        if (Number.isNaN(res)) throw new Error('Domain error');
        return res;
      }
      return base;
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === 'op' && (peek().value === '!' || peek().value === '%')) {
        const op = consume().value;
        val = op === '!' ? factorial(val) : val / 100;
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Syntax error');
      if (tok.type === 'num') { consume(); return tok.value; }
      if (tok.type === 'const') {
        consume();
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (tok.value === 'ans') return ansVal;
      }
      if (tok.type === 'var') {
        consume();
        if (typeof xVal === 'number') return xVal;
        throw new Error('Use Graph tab for x');
      }
      if (tok.type === 'fn') {
        const fnName = consume().value;
        let arg;
        if (peek() && peek().type === 'paren' && peek().value === '(') {
          consume();
          arg = parseAddSub();
          if (!peek() || peek().type !== 'paren' || peek().value !== ')') throw new Error('Syntax error');
          consume();
        } else {
          arg = parseUnary();
        }
        return applyFunc(fnName, arg, angleMode);
      }
      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseAddSub();
        if (!peek() || peek().type !== 'paren' || peek().value !== ')') throw new Error('Syntax error');
        consume();
        return val;
      }
      throw new Error('Syntax error');
    }

    const result = parseAddSub();
    if (pos < tokens.length) throw new Error('Syntax error');
    if (!Number.isFinite(result)) throw new Error('Overflow');
    return result;
  }

  function formatNumber(val, mode = state.formatMode) {
    if (!Number.isFinite(val)) return 'Error';
    const rounded = Math.abs(val) < 1e-14 ? 0 : Number(val.toPrecision(12));
    if (mode === 'SCI') return rounded.toExponential(6).replace(/\.?0+e/, 'e');
    if (mode === 'ENG') {
      if (rounded === 0) return '0';
      const exp = Math.floor(Math.log10(Math.abs(rounded)) / 3) * 3;
      const mantissa = Number((rounded / Math.pow(10, exp)).toPrecision(7));
      return exp === 0 ? String(mantissa) : `${mantissa}e${exp >= 0 ? '+' : ''}${exp}`;
    }
    if (rounded !== 0 && (Math.abs(rounded) >= 1e12 || Math.abs(rounded) < 1e-9)) {
      return rounded.toExponential(6).replace(/\.?0+e/, 'e');
    }
    return String(rounded);
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => elToast.classList.add('hidden'), 1800);
  }

  function updateFnLabels() {
    const s = state.isSecond;
    const h = state.isHyp;
    const map = {
      sin: h ? (s ? 'sinh⁻¹' : 'sinh') : (s ? 'sin⁻¹' : 'sin'),
      cos: h ? (s ? 'cosh⁻¹' : 'cosh') : (s ? 'cos⁻¹' : 'cos'),
      tan: h ? (s ? 'tanh⁻¹' : 'tanh') : (s ? 'tan⁻¹' : 'tan'),
      pow2: s ? 'x³' : 'x²',
      sqrt: s ? '∛x' : '√x',
      pow: s ? 'eˣ' : 'xʸ',
      log: s ? '10ˣ' : 'log',
      ln: s ? 'eˣ' : 'ln'
    };
    document.querySelectorAll('[data-fn-slot]').forEach((btn) => {
      btn.textContent = map[btn.getAttribute('data-fn-slot')];
    });
    elBtn2nd.classList.toggle('active-toggle', s);
    elBtnHyp.classList.toggle('active-toggle', h);
  }

  function renderDisplay() {
    elExpr.textContent = state.expr || '0';
    elPrev.textContent = state.lastExpr ? `${state.lastExpr} =` : '';
    elAnsHint.textContent = `Ans = ${formatNumber(state.ans, 'NORM')}`;
    elBtnAngle.textContent = state.angleMode;
    elBtnFormat.textContent = state.formatMode;
    elGraphAngleLabel.textContent = state.angleMode;

    if (state.hasMemory) {
      elBadgeMem.classList.remove('hidden');
      elBadgeMem.textContent = `M: ${formatNumber(state.memory, 'NORM')}`;
    } else {
      elBadgeMem.classList.add('hidden');
    }

    elResult.classList.toggle('error', state.hasError);
    if (state.hasError) {
      elResult.textContent = state.result;
    } else if (state.expr && !state.justEvaluated) {
      try {
        elResult.textContent = formatNumber(evaluateExpression(state.expr));
      } catch (_) {
        elResult.textContent = state.result;
      }
    } else {
      elResult.textContent = state.result;
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderHistory() {
    if (state.history.length === 0) {
      elHistoryList.innerHTML = '<div class="empty-state">Calculations appear here. Click any entry to reuse it.</div>';
      return;
    }
    elHistoryList.innerHTML = state.history.map((item, idx) => `
      <button type="button" class="history-item" data-history-idx="${idx}">
        <div class="history-expr truncate">${escapeHtml(item.expr)}</div>
        <div class="history-res">= ${escapeHtml(item.result)}</div>
      </button>
    `).join('');
  }

  function insertToken(token) {
    const isBinaryOp = ['+', '−', '×', '÷', '^', ' mod ', '%', '!'].includes(token);
    if (state.hasError) { state.expr = ''; state.hasError = false; }
    if (state.justEvaluated) {
      state.expr = isBinaryOp ? formatNumber(state.ans, 'NORM') + token : token;
      state.justEvaluated = false;
    } else {
      state.expr += token;
    }
    renderDisplay();
  }

  function handleFnSlot(slot) {
    const s = state.isSecond;
    const h = state.isHyp;
    const insertMap = {
      sin: h ? (s ? 'asinh(' : 'sinh(') : (s ? 'asin(' : 'sin('),
      cos: h ? (s ? 'acosh(' : 'cosh(') : (s ? 'acos(' : 'cos('),
      tan: h ? (s ? 'atanh(' : 'tanh(') : (s ? 'atan(' : 'tan('),
      pow2: s ? '^3' : '^2',
      sqrt: s ? 'cbrt(' : 'sqrt(',
      pow: s ? 'exp(' : '^',
      log: s ? '10^(' : 'log(',
      ln: s ? 'e^(' : 'ln('
    };
    insertToken(insertMap[slot]);
  }

  function evaluateCurrent() {
    if (!state.expr.trim()) return;
    try {
      const val = evaluateExpression(state.expr);
      const formatted = formatNumber(val);
      state.lastExpr = state.expr;
      state.ans = val;
      state.result = formatted;
      state.hasError = false;
      state.justEvaluated = true;
      state.history.unshift({ expr: state.expr, result: formatted, raw: val });
      if (state.history.length > 30) state.history.pop();
      saveState();
      renderHistory();
    } catch (err) {
      state.result = err.message || 'Syntax error';
      state.hasError = true;
      state.justEvaluated = false;
    }
    renderDisplay();
  }

  function clearAll() {
    state.expr = '';
    state.lastExpr = '';
    state.result = '0';
    state.hasError = false;
    state.justEvaluated = false;
    renderDisplay();
  }

  function backspace() {
    if (state.hasError) { clearAll(); return; }
    if (state.justEvaluated) { state.expr = ''; state.justEvaluated = false; renderDisplay(); return; }
    const fnSuffix = state.expr.match(/(asinh|acosh|atanh|sinh|cosh|tanh|asin|acos|atan|sin|cos|tan|sqrt|cbrt|log|ln|abs|exp)\($/);
    if (fnSuffix) state.expr = state.expr.slice(0, -fnSuffix[0].length);
    else if (state.expr.endsWith(' mod ')) state.expr = state.expr.slice(0, -5);
    else if (state.expr.endsWith('Ans')) state.expr = state.expr.slice(0, -3);
    else state.expr = state.expr.slice(0, -1);
    if (!state.expr) state.result = '0';
    renderDisplay();
  }

  function negateCurrent() {
    if (state.hasError) return;
    if (state.justEvaluated) {
      state.ans = -state.ans;
      state.expr = formatNumber(state.ans, 'NORM');
      state.result = formatNumber(state.ans);
      renderDisplay();
      return;
    }
    if (!state.expr) state.expr = '−';
    else if (state.expr.startsWith('−') || state.expr.startsWith('-')) state.expr = state.expr.slice(1);
    else state.expr = `−(${state.expr})`;
    renderDisplay();
  }

  function handleMemory(cmd) {
    let currentVal = state.ans;
    if (state.expr && !state.justEvaluated) {
      try { currentVal = evaluateExpression(state.expr); } catch (_) { currentVal = state.ans; }
    }
    if (cmd === 'MC') { state.memory = 0; state.hasMemory = false; showToast('Memory cleared'); }
    else if (cmd === 'MR') { insertToken(formatNumber(state.memory, 'NORM')); return; }
    else if (cmd === 'MS') { state.memory = currentVal; state.hasMemory = true; showToast(`Stored ${formatNumber(state.memory, 'NORM')}`); }
    else if (cmd === 'M+') { state.memory += currentVal; state.hasMemory = true; showToast(`Memory = ${formatNumber(state.memory, 'NORM')}`); }
    else if (cmd === 'M-') { state.memory -= currentVal; state.hasMemory = true; showToast(`Memory = ${formatNumber(state.memory, 'NORM')}`); }
    saveState();
    renderDisplay();
  }

  function saveState() {
    try {
      localStorage.setItem('scicalc_pro_v1', JSON.stringify({
        history: state.history.slice(0, 20),
        memory: state.memory,
        hasMemory: state.hasMemory,
        angleMode: state.angleMode,
        formatMode: state.formatMode
      }));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem('scicalc_pro_v1');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.history)) state.history = saved.history;
      if (typeof saved.memory === 'number') state.memory = saved.memory;
      if (typeof saved.hasMemory === 'boolean') state.hasMemory = saved.hasMemory;
      if (saved.angleMode === 'DEG' || saved.angleMode === 'RAD') state.angleMode = saved.angleMode;
      if (['NORM', 'SCI', 'ENG'].includes(saved.formatMode)) state.formatMode = saved.formatMode;
    } catch (_) {}
  }

  function drawGraph() {
    const rect = elGraphCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    elGraphCanvas.width = Math.round(rect.width * dpr);
    elGraphCanvas.height = Math.round(rect.height * dpr);
    const ctx = elGraphCanvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const isDark = document.documentElement.classList.contains('dark');
    const xMin = state.graph.xMin;
    const xMax = state.graph.xMax;
    const xSpan = xMax - xMin;
    const ySpan = xSpan * (h / w);
    state.graph.yMin = -ySpan / 2;
    state.graph.yMax = ySpan / 2;
    const yMin = state.graph.yMin;
    const yMax = state.graph.yMax;

    const toPxX = (x) => ((x - xMin) / xSpan) * w;
    const toPxY = (y) => h - ((y - yMin) / ySpan) * h;

    ctx.fillStyle = isDark ? '#070c17' : '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    const rawStep = xSpan / 10;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    const step = (norm < 2 ? 1 : norm < 5 ? 2 : 5) * mag;

    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.ceil(xMin / step) * step; gx <= xMax; gx += step) {
      const px = toPxX(gx); ctx.moveTo(px, 0); ctx.lineTo(px, h);
    }
    for (let gy = Math.ceil(yMin / step) * step; gy <= yMax; gy += step) {
      const py = toPxY(gy); ctx.moveTo(0, py); ctx.lineTo(w, py);
    }
    ctx.stroke();

    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.45)' : 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (yMin <= 0 && yMax >= 0) { const y0 = toPxY(0); ctx.moveTo(0, y0); ctx.lineTo(w, y0); }
    if (xMin <= 0 && xMax >= 0) { const x0 = toPxX(0); ctx.moveTo(x0, 0); ctx.lineTo(x0, h); }
    ctx.stroke();

    const fns = [
      { expr: elFnInput1.value.trim(), color: '#0ea5e9' },
      { expr: elFnInput2.value.trim(), color: '#10b981' }
    ];
    const errors = [];
    fns.forEach((item, idx) => {
      if (!item.expr) return;
      try { evaluateExpression(item.expr, { x: 0.5 }); } catch (err) {
        if (err.message === 'Syntax error') { errors.push(`f${idx + 1}(x): ${err.message}`); return; }
      }
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let started = false;
      let prevPy = null;
      const samples = Math.max(300, Math.round(w * 1.5));
      for (let i = 0; i <= samples; i++) {
        const x = xMin + (i / samples) * xSpan;
        try {
          const y = evaluateExpression(item.expr, { x });
          if (!Number.isFinite(y)) { started = false; continue; }
          const px = toPxX(x);
          const py = toPxY(y);
          if (started && prevPy !== null && Math.abs(py - prevPy) > h * 0.85) started = false;
          if (!started) { ctx.moveTo(px, py); started = true; } else { ctx.lineTo(px, py); }
          prevPy = py;
        } catch (_) { started = false; prevPy = null; }
      }
      ctx.stroke();
    });

    if (errors.length) {
      elGraphError.textContent = errors.join(' • ');
      elGraphError.classList.remove('hidden');
    } else {
      elGraphError.classList.add('hidden');
    }
  }

  // Event wiring
  document.querySelectorAll('[data-insert]').forEach((b) => b.addEventListener('click', () => insertToken(b.getAttribute('data-insert'))));
  document.querySelectorAll('[data-fn-slot]').forEach((b) => b.addEventListener('click', () => handleFnSlot(b.getAttribute('data-fn-slot'))));
  document.querySelectorAll('[data-mem]').forEach((b) => b.addEventListener('click', () => handleMemory(b.getAttribute('data-mem'))));
  document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => {
    const act = b.getAttribute('data-action');
    if (act === 'clear') clearAll();
    else if (act === 'backspace') backspace();
    else if (act === 'equals') evaluateCurrent();
    else if (act === 'negate') negateCurrent();
  }));
  document.querySelectorAll('[data-example]').forEach((b) => b.addEventListener('click', () => {
    state.expr = b.getAttribute('data-example');
    state.justEvaluated = false;
    state.hasError = false;
    evaluateCurrent();
  }));

  elBtn2nd.addEventListener('click', () => { state.isSecond = !state.isSecond; updateFnLabels(); });
  elBtnHyp.addEventListener('click', () => { state.isHyp = !state.isHyp; updateFnLabels(); });
  elBtnAngle.addEventListener('click', () => {
    state.angleMode = state.angleMode === 'DEG' ? 'RAD' : 'DEG';
    saveState(); renderDisplay();
    if (state.activeTab === 'graph') drawGraph();
  });
  elBtnFormat.addEventListener('click', () => {
    const order = ['NORM', 'SCI', 'ENG'];
    state.formatMode = order[(order.indexOf(state.formatMode) + 1) % order.length];
    if (!state.hasError && state.justEvaluated) state.result = formatNumber(state.ans);
    saveState(); renderDisplay();
  });
  document.getElementById('btn-copy').addEventListener('click', () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(state.result).then(() => showToast(`Copied ${state.result}`));
    }
  });
  document.getElementById('btn-clear-history').addEventListener('click', () => {
    state.history = []; saveState(); renderHistory(); showToast('History cleared');
  });
  elHistoryList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-history-idx]');
    if (!btn) return;
    const item = state.history[Number(btn.getAttribute('data-history-idx'))];
    if (!item) return;
    state.expr = item.expr; state.result = item.result; state.ans = item.raw;
    state.justEvaluated = false; state.hasError = false;
    renderDisplay();
  });
  document.getElementById('btn-theme').addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark');
    elThemeIcon.textContent = isDark ? '☀' : '☾';
    if (state.activeTab === 'graph') drawGraph();
  });

  elTabCalc.addEventListener('click', () => {
    state.activeTab = 'calc';
    elTabCalc.classList.add('active'); elTabGraph.classList.remove('active');
    elViewCalc.classList.remove('hidden'); elViewGraph.classList.add('hidden');
  });
  elTabGraph.addEventListener('click', () => {
    state.activeTab = 'graph';
    elTabGraph.classList.add('active'); elTabCalc.classList.remove('active');
    elViewGraph.classList.remove('hidden'); elViewCalc.classList.add('hidden');
    requestAnimationFrame(drawGraph);
  });

  document.getElementById('btn-plot').addEventListener('click', () => {
    const minVal = parseFloat(elGraphXMin.value);
    const maxVal = parseFloat(elGraphXMax.value);
    if (Number.isFinite(minVal) && Number.isFinite(maxVal) && maxVal > minVal) {
      state.graph.xMin = minVal; state.graph.xMax = maxVal; drawGraph();
    }
  });
  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    const c = (state.graph.xMin + state.graph.xMax) / 2;
    const half = (state.graph.xMax - state.graph.xMin) * 0.35;
    state.graph.xMin = Number((c - half).toFixed(2)); state.graph.xMax = Number((c + half).toFixed(2));
    elGraphXMin.value = state.graph.xMin; elGraphXMax.value = state.graph.xMax; drawGraph();
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    const c = (state.graph.xMin + state.graph.xMax) / 2;
    const half = (state.graph.xMax - state.graph.xMin) * 0.75;
    state.graph.xMin = Number((c - half).toFixed(2)); state.graph.xMax = Number((c + half).toFixed(2));
    elGraphXMin.value = state.graph.xMin; elGraphXMax.value = state.graph.xMax; drawGraph();
  });
  document.getElementById('btn-reset-graph').addEventListener('click', () => {
    state.graph.xMin = -10; state.graph.xMax = 10;
    elGraphXMin.value = -10; elGraphXMax.value = 10; drawGraph();
  });
  document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = b.getAttribute('data-preset');
    if (p === 'trig') { state.angleMode = 'RAD'; elFnInput1.value = 'sin(x)'; elFnInput2.value = 'cos(x)'; state.graph.xMin = -6.28; state.graph.xMax = 6.28; }
    else if (p === 'poly') { elFnInput1.value = '0.1*x^3 - x'; elFnInput2.value = '0.5*x + 1'; state.graph.xMin = -6; state.graph.xMax = 6; }
    else if (p === 'exp') { state.angleMode = 'RAD'; elFnInput1.value = 'exp(-0.3*x) * cos(2*x)'; elFnInput2.value = 'ln(x)'; state.graph.xMin = -2; state.graph.xMax = 10; }
    elGraphXMin.value = state.graph.xMin; elGraphXMax.value = state.graph.xMax;
    renderDisplay(); drawGraph();
  }));
  elGraphCanvas.addEventListener('mousemove', (e) => {
    const rect = elGraphCanvas.getBoundingClientRect();
    const x = state.graph.xMin + ((e.clientX - rect.left) / rect.width) * (state.graph.xMax - state.graph.xMin);
    const y = state.graph.yMin + (1 - (e.clientY - rect.top) / rect.height) * (state.graph.yMax - state.graph.yMin);
    let f1Text = '';
    if (elFnInput1.value.trim()) {
      try {
        const fy = evaluateExpression(elFnInput1.value.trim(), { x });
        if (Number.isFinite(fy)) f1Text = ` | f₁(x): ${fy.toFixed(3)}`;
      } catch (_) {}
    }
    elGraphReadout.textContent = `x: ${x.toFixed(2)} | y: ${y.toFixed(2)}${f1Text}`;
  });
  window.addEventListener('resize', () => { if (state.activeTab === 'graph') drawGraph(); });

  window.addEventListener('keydown', (e) => {
    if (state.activeTab !== 'calc') return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key;
    if (/^[0-9.()^!%]$/.test(key)) { e.preventDefault(); insertToken(key); }
    else if (key === '+') { e.preventDefault(); insertToken('+'); }
    else if (key === '-') { e.preventDefault(); insertToken('−'); }
    else if (key === '*') { e.preventDefault(); insertToken('×'); }
    else if (key === '/') { e.preventDefault(); insertToken('÷'); }
    else if (key === 'Enter' || key === '=') { e.preventDefault(); evaluateCurrent(); }
    else if (key === 'Backspace') { e.preventDefault(); backspace(); }
    else if (key === 'Escape') { e.preventDefault(); clearAll(); }
    else if (key.toLowerCase() === 'p') { e.preventDefault(); insertToken('π'); }
  });

  loadState();
  updateFnLabels();
  renderDisplay();
  renderHistory();
})();
