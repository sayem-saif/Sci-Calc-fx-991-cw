/* ===== SciCalc Pro — Calculator Engine ===== */
/* Casio FX-991 CW inspired scientific calculator */

(function () {
    'use strict';

    /* ========== STATE ========== */
    const state = {
        expression: '',
        cursorPos: 0,
        result: '0',
        lastAns: 0,
        memory: 0,
        hasMemory: false,
        angleMode: 'DEG',     // DEG | RAD | GRA
        shiftActive: false,
        alphaActive: false,
        currentMode: 'CALC',  // CALC | STAT | EQN | MATRIX | CMPLX | BASE
        hypMode: false,
        justEvaluated: false,
        history: [],
        historyIndex: -1,     // -1 = not navigating history
        stoMode: false,       // true when waiting for variable name after STO
        vars: { A:0, B:0, C:0, D:0, E:0, F:0, X:0, Y:0, M:0 }, // alpha memories

        // Statistics
        statData: [],

        // Matrix
        matA: [],
        matB: [],
    };

    /* ========== DOM REFS ========== */
    const $ = id => document.getElementById(id);
    const displayExpr = $('display-expression');
    const displayRes = $('display-result');
    const modeIndicator = $('mode-indicator');
    const angleIndicator = $('angle-indicator');
    const shiftInd = $('shift-indicator');
    const alphaInd = $('alpha-indicator');
    const memInd = $('memory-indicator');
    const modeOverlay = $('mode-overlay');
    const optnOverlay = $('optn-overlay');

    /* ========== HELPERS ========== */
    function toRad(x) {
        if (state.angleMode === 'DEG') return x * Math.PI / 180;
        if (state.angleMode === 'GRA') return x * Math.PI / 200;
        return x;
    }
    function fromRad(x) {
        if (state.angleMode === 'DEG') return x * 180 / Math.PI;
        if (state.angleMode === 'GRA') return x * 200 / Math.PI;
        return x;
    }

    function factorial(n) {
        if (n < 0) return NaN;
        if (n === 0 || n === 1) return 1;
        if (n > 170) return Infinity;
        if (!Number.isInteger(n)) return gamma(n + 1);
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
    }

    // Lanczos approximation for Gamma
    function gamma(z) {
        if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
        z -= 1;
        const g = 7;
        const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
            771.32342877765313, -176.61502916214059, 12.507343278686905,
            -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
        let x = c[0];
        for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
        const t = z + g + 0.5;
        return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
    }

    function permutation(n, r) { return factorial(n) / factorial(n - r); }
    function combination(n, r) { return factorial(n) / (factorial(r) * factorial(n - r)); }

    /* ========== DISPLAY ========== */
    function renderExpressionHtml(ex, cursorPos) {
        let html = '';
        let i = 0;
        while (i <= ex.length) {
            const cursorHere = (i === cursorPos);
            if (i === ex.length) {
                if (cursorHere) html += '<span class="cursor"></span>';
                break;
            }
            const ch = ex[i];
            if (ch === '\u230C') {
                // Fraction template: FRAC_START num FRAC_SEP den FRAC_END
                if (cursorHere) html += '<span class="cursor"></span>';
                const sepIdx = ex.indexOf('\u230D', i + 1);
                const endIdx = sepIdx !== -1 ? ex.indexOf('\u230E', sepIdx + 1) : -1;
                if (sepIdx !== -1 && endIdx !== -1) {
                    const numPart = ex.slice(i + 1, sepIdx);
                    const denPart = ex.slice(sepIdx + 1, endIdx);
                    let numCursor = -1, denCursor = -1;
                    if (cursorPos > i && cursorPos <= sepIdx) numCursor = cursorPos - (i + 1);
                    else if (cursorPos > sepIdx && cursorPos <= endIdx) denCursor = cursorPos - (sepIdx + 1);
                    const numHtml = renderFracPart(numPart, numCursor);
                    const denHtml = renderFracPart(denPart, denCursor);
                    html += '<span class="frac-box">' +
                        '<span class="frac-num">' + numHtml + '</span>' +
                        '<span class="frac-den">' + denHtml + '</span>' +
                        '</span>';
                    i = endIdx + 1;
                } else {
                    html += escapeHtml(ch); i++;
                }
                continue;
            }
            // Skip internal fraction control chars when rendered inside a block
            if (ch === '\u230D' || ch === '\u230E') { i++; continue; }

            if (ch === '\u27E6') {
                // Log base template: LOG_START base LOG_SEP arg LOG_END
                if (cursorHere) html += '<span class="cursor"></span>';
                const sepIdx = ex.indexOf('\u27E7', i + 1);
                const endIdx = sepIdx !== -1 ? ex.indexOf('\u27E8', sepIdx + 1) : -1;
                if (sepIdx !== -1 && endIdx !== -1) {
                    const basePart = ex.slice(i + 1, sepIdx);
                    const argPart  = ex.slice(sepIdx + 1, endIdx);
                    let baseCursor = -1, argCursor = -1;
                    if (cursorPos > i && cursorPos <= sepIdx) baseCursor = cursorPos - (i + 1);
                    else if (cursorPos > sepIdx && cursorPos <= endIdx) argCursor = cursorPos - (sepIdx + 1);
                    const baseHtml = renderFracPart(basePart, baseCursor);
                    const argHtml  = renderFracPart(argPart, argCursor);
                    html += '<span class="log-tmpl">log<span class="log-base">' + baseHtml +
                            '</span>(<span class="log-arg">' + argHtml + '</span>)</span>';
                    i = endIdx + 1;
                } else {
                    html += escapeHtml(ch); i++;
                }
                continue;
            }
            if (ch === '\u27E7' || ch === '\u27E8') { i++; continue; }

            if (cursorHere) html += '<span class="cursor"></span>';
            html += escapeHtml(ch);
            i++;
        }
        return html || '<span class="cursor"></span>';
    }

    function renderFracPart(text, cursor) {
        if (cursor === -1) {
            return escapeHtml(text) || '<span class="frac-placeholder">\u25a1</span>';
        }
        const before = escapeHtml(text.slice(0, cursor));
        const after = escapeHtml(text.slice(cursor));
        return (before || '') + '<span class="cursor"></span>' + (after || '');
    }

    function updateDisplay() {
        // Build expression with cursor
        let exprHtml = '';
        const ex = state.expression;
        if (ex.length === 0) {
            exprHtml = '<span class="cursor"></span>';
        } else {
            exprHtml = renderExpressionHtml(ex, state.cursorPos);
        }
        displayExpr.innerHTML = exprHtml;
        displayRes.textContent = state.result;

        // Status bar
        modeIndicator.textContent = state.currentMode;
        angleIndicator.textContent = state.angleMode;
        shiftInd.textContent = state.shiftActive ? 'SHIFT' : '';
        alphaInd.textContent = state.alphaActive ? 'ALPHA' : '';
        memInd.textContent = state.hasMemory ? 'M' : '';

        document.body.classList.toggle('shift-active', state.shiftActive);
        document.body.classList.toggle('alpha-active', state.alphaActive);
    }

    function escapeHtml(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function flashResult() {
        displayRes.classList.remove('flash');
        void displayRes.offsetWidth; // trigger reflow
        displayRes.classList.add('flash');
    }

    /* ========== INSERT / DELETE ========== */
    function insert(text) {
        if (state.justEvaluated) {
            // If we just evaluated and user types a digit, start fresh
            if (/^[0-9.]$/.test(text)) {
                state.expression = '';
                state.cursorPos = 0;
            }
            state.justEvaluated = false;
        }
        state.expression =
            state.expression.slice(0, state.cursorPos) + text + state.expression.slice(state.cursorPos);
        state.cursorPos += text.length;
        updateDisplay();
    }

    // Fraction state: tracks if cursor is in numerator or denominator
    // Fraction template uses special chars: \u230C (⌜num⌟den⌝)
    // Pattern stored as: FRAC_START + numerator + FRAC_SEP + denominator + FRAC_END
    const FRAC_START = '\u230C';
    const FRAC_SEP   = '\u230D';
    const FRAC_END   = '\u230E';

    // Log base template markers
    const LOG_START = '\u27E6'; // ⟦
    const LOG_SEP   = '\u27E7'; // ⟧
    const LOG_END   = '\u27E8'; // ⟨

    function insertFraction() {
        if (state.justEvaluated) {
            state.expression = '';
            state.cursorPos = 0;
            state.justEvaluated = false;
        }
        const frac = FRAC_START + FRAC_SEP + FRAC_END;
        state.expression =
            state.expression.slice(0, state.cursorPos) + frac + state.expression.slice(state.cursorPos);
        state.cursorPos += 1;
        updateDisplay();
    }

    function insertLogBase() {
        if (state.justEvaluated) {
            state.expression = '';
            state.cursorPos = 0;
            state.justEvaluated = false;
        }
        const tmpl = LOG_START + LOG_SEP + LOG_END;
        state.expression =
            state.expression.slice(0, state.cursorPos) + tmpl + state.expression.slice(state.cursorPos);
        state.cursorPos += 1; // cursor inside base slot
        updateDisplay();
    }

    function deleteChar() {
        if (state.cursorPos > 0) {
            // Check for multi-char tokens to delete as a unit
            const before = state.expression.slice(0, state.cursorPos);
            const tokens = ['sin⁻¹(', 'cos⁻¹(', 'tan⁻¹(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(',
                'sinh(', 'cosh(', 'tanh(', 'sin(', 'cos(', 'tan(', 'log(', 'ln(', 'Ans',
                'sqrt(', 'cbrt(', 'abs(', '×10^(', 'nPr', 'nCr', '10^(', 'e^('];
            let deleted = false;

            // Check if cursor is just after FRAC_END — delete entire fraction template
            const exprBefore = state.expression.slice(0, state.cursorPos);
            const fracEndIdx = exprBefore.lastIndexOf('\u230E');
            if (fracEndIdx !== -1 && fracEndIdx === state.cursorPos - 1) {
                // Find matching FRAC_START
                const fracStartIdx = state.expression.lastIndexOf('\u230C', fracEndIdx - 1);
                if (fracStartIdx !== -1) {
                    state.expression = state.expression.slice(0, fracStartIdx) + state.expression.slice(fracEndIdx + 1);
                    state.cursorPos = fracStartIdx;
                    updateDisplay();
                    return;
                }
            }

            for (const tok of tokens) {
                if (before.endsWith(tok)) {
                    state.expression = state.expression.slice(0, state.cursorPos - tok.length) +
                        state.expression.slice(state.cursorPos);
                    state.cursorPos -= tok.length;
                    deleted = true;
                    break;
                }
            }
            if (!deleted) {
                state.expression = state.expression.slice(0, state.cursorPos - 1) +
                    state.expression.slice(state.cursorPos);
                state.cursorPos--;
            }
            updateDisplay();
        }
    }

    /* ========== EXPRESSION EVALUATOR ========== */

    // Convert all x^(expr) patterns to Math.pow(x,(expr)) properly
    function convertPowers(e) {
        let result = '';
        let i = 0;
        while (i < e.length) {
            const ch = e[i];
            if (ch === '^') {
                // Find the base in result ending just before '^'
                let j = result.length - 1;
                if (j >= 0 && result[j] === ')') {
                    // base ends with a matched paren group — walk back
                    let depth = 1; j--;
                    while (j >= 0 && depth > 0) {
                        if (result[j] === ')') depth++;
                        else if (result[j] === '(') depth--;
                        j--;
                    }
                    // j is now one before the opening '('
                    // Also consume any word-chars before it (function name like Math.sqrt, _sin, etc.)
                    while (j >= 0 && /[\w$_.]/.test(result[j])) j--;
                } else {
                    // base is an alphanumeric/decimal token
                    while (j >= 0 && /[\w.]/.test(result[j])) j--;
                }
                const baseStart = j + 1;
                const base = result.slice(baseStart);
                const prefix = result.slice(0, baseStart);

                // Now find the exponent after ^
                i++; // skip ^
                let exp = '';
                if (i < e.length && e[i] === '(') {
                    // Consume balanced parens as exponent
                    let depth = 1; i++;
                    exp = '';
                    while (i < e.length && depth > 0) {
                        if (e[i] === '(') depth++;
                        else if (e[i] === ')') depth--;
                        if (depth > 0) exp += e[i];
                        i++;
                    }
                    result = prefix + 'Math.pow(' + base + ',(' + exp + '))';
                } else {
                    // Exponent is a bare number/token
                    let numStr = '';
                    if (i < e.length && e[i] === '-') { numStr += '-'; i++; }
                    while (i < e.length && /[\d.]/.test(e[i])) { numStr += e[i]; i++; }
                    exp = numStr || '0';
                    result = prefix + 'Math.pow(' + base + ',' + exp + ')';
                }
                continue;
            }
            result += ch;
            i++;
        }
        return result;
    }

    function convertPermCombFull(e, op, fn) {
        // Repeatedly find op and wrap operands
        let idx;
        while ((idx = e.indexOf(op)) !== -1) {
            // Find left operand end
            let leftEnd = idx - 1;
            while (leftEnd >= 0 && e[leftEnd] === ' ') leftEnd--;
            let leftStart = leftEnd;
            if (leftEnd >= 0 && e[leftEnd] === ')') {
                let depth = 1; leftStart--;
                while (leftStart >= 0 && depth > 0) {
                    if (e[leftStart] === ')') depth++;
                    else if (e[leftStart] === '(') depth--;
                    if (depth > 0) leftStart--;
                }
            } else {
                while (leftStart > 0 && /[\d.]/.test(e[leftStart - 1])) leftStart--;
            }
            const leftOp = e.slice(leftStart, leftEnd + 1);

            // Find right operand start
            let rightStart = idx + op.length;
            while (rightStart < e.length && e[rightStart] === ' ') rightStart++;
            let rightEnd = rightStart;
            if (rightStart < e.length && e[rightStart] === '(') {
                let depth = 1; rightEnd++;
                while (rightEnd < e.length && depth > 0) {
                    if (e[rightEnd] === '(') depth++;
                    else if (e[rightEnd] === ')') depth--;
                    rightEnd++;
                }
                rightEnd--;
            } else {
                while (rightEnd < e.length && /[\d.]/.test(e[rightEnd])) rightEnd++;
                rightEnd--;
            }
            const rightOp = e.slice(rightStart, rightEnd + 1);

            e = e.slice(0, leftStart) +
                fn + '(' + leftOp + ',' + rightOp + ')' +
                e.slice(rightEnd + 1);
        }
        return e;
    }

    function evaluate(expr) {
        if (!expr.trim()) return 0;

        let e = expr;

        // Fraction template → (num)/(den)
        e = e.replace(/\u230C([^\u230D]*)\u230D([^\u230E]*)\u230E/g, (_, num, den) =>
            '(' + (num.trim() || '0') + ')/(' + (den.trim() || '1') + ')');

        // Log base template → log(arg)/log(base)
        e = e.replace(/\u27E6([^\u27E7]*)\u27E7([^\u27E8]*)\u27E8/g, (_, base, arg) =>
            '(Math.log(' + (arg.trim() || '0') + ')/Math.log(' + (base.trim() || '10') + '))');

        // Sync alpha memory M with main memory
        state.vars.M = state.memory;

        // Alpha variables: replace A-F, X, Y, M with stored values
        e = e.replace(/\b([ABCDEFXYM])\b/g, (_, v) => '(' + (state.vars[v] || 0) + ')');

        // Constants
        e = e.replace(/π/g, '(' + Math.PI + ')');
        e = e.replace(/Ans/g, '(' + state.lastAns + ')');
        e = e.replace(/(?<![a-zA-Z])e(?![a-zA-Z^(])/g, '(' + Math.E + ')');

        // Operators
        e = e.replace(/×/g, '*');
        e = e.replace(/÷/g, '/');
        e = e.replace(/−/g, '-');

        // OPTN functions (before any other replacements that touch identifiers)
        e = e.replace(/GCD\(/g, '_gcd(');
        e = e.replace(/LCM\(/g, '_lcm(');
        e = e.replace(/Pol\(/g, '_pol(');
        e = e.replace(/Rec\(/g, '_rec(');
        e = e.replace(/Mod\(/g, '_mod(');
        e = e.replace(/IntDiv\(/g, '_intDiv(');
        e = e.replace(/RanInt\(/g, '_ranInt(');
        e = e.replace(/Int\(/g, '_intPart(');
        e = e.replace(/Frac\(/g, '_fracPart(');

        // Random
        e = e.replace(/Ran#/g, '(Math.random())');

        // DMS: a°b′c″ / a°b′ / a°
        e = e.replace(/(\d+(?:\.\d+)?)\u00b0(\d+(?:\.\d+)?)\u2032(\d+(?:\.\d+)?)\u2033/g,
            (_, d, m, s) => '(' + d + '+' + m + '/60+' + s + '/3600)');
        e = e.replace(/(\d+(?:\.\d+)?)\u00b0(\d+(?:\.\d+)?)\u2032/g, (_, d, m) => '(' + d + '+' + m + '/60)');
        e = e.replace(/(\d+(?:\.\d+)?)\u00b0/g, '$1');

        // Trig functions
        e = e.replace(/sin⁻¹\(/g, '_asin(');
        e = e.replace(/cos⁻¹\(/g, '_acos(');
        e = e.replace(/tan⁻¹\(/g, '_atan(');
        e = e.replace(/sinh⁻¹\(/g, 'Math.asinh(');
        e = e.replace(/cosh⁻¹\(/g, 'Math.acosh(');
        e = e.replace(/tanh⁻¹\(/g, 'Math.atanh(');
        e = e.replace(/sinh\(/g, 'Math.sinh(');
        e = e.replace(/cosh\(/g, 'Math.cosh(');
        e = e.replace(/tanh\(/g, 'Math.tanh(');
        e = e.replace(/sin\(/g, '_sin(');
        e = e.replace(/cos\(/g, '_cos(');
        e = e.replace(/tan\(/g, '_tan(');
        e = e.replace(/sqrt\(/g, 'Math.sqrt(');
        e = e.replace(/cbrt\(/g, 'Math.cbrt(');
        e = e.replace(/abs\(/g, 'Math.abs(');
        e = e.replace(/log\(/g, 'Math.log10(');
        e = e.replace(/ln\(/g, 'Math.log(');
        e = e.replace(/10\^\(/g, 'Math.pow(10,');
        e = e.replace(/e\^\(/g, 'Math.exp(');
        e = e.replace(/\*10\^\(/g, '*Math.pow(10,');

        // Percent: n% = n/100
        e = e.replace(/([\d.]+|\))%/g, '($1/100)');

        // nPr / nCr
        e = convertPermCombFull(e, 'nPr', 'permutation');
        e = convertPermCombFull(e, 'nCr', 'combination');

        // Factorial
        e = e.replace(/([\d.]+|\))!/g, (_, base) => 'factorial(' + base + ')');

        // Powers
        e = convertPowers(e);

        // Implicit multiplication
        e = e.replace(/(\d)\(/g, '$1*(');
        e = e.replace(/\)\(/g, ')*(');
        e = e.replace(/\)(\d)/g, ')*$1');

        // Balance parentheses
        let open = (e.match(/\(/g) || []).length;
        let close = (e.match(/\)/g) || []).length;
        while (close < open) { e += ')'; close++; }

        // Trig helpers
        const _sin = x => Math.sin(toRad(x));
        const _cos = x => Math.cos(toRad(x));
        const _tan = x => Math.tan(toRad(x));
        const _asin = x => fromRad(Math.asin(x));
        const _acos = x => fromRad(Math.acos(x));
        const _atan = x => fromRad(Math.atan(x));

        // OPTN helpers
        const _gcd     = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { const t = b; b = a % b; a = t; } return a; };
        const _lcm     = (a, b) => { const g = _gcd(a, b); return g === 0 ? 0 : Math.abs(Math.round(a) * Math.round(b)) / g; };
        const _mod     = (a, b) => ((a % b) + Math.abs(b)) % Math.abs(b);
        const _intDiv  = (a, b) => Math.trunc(a / b);
        const _intPart = x => Math.trunc(x);
        const _fracPart= x => x - Math.trunc(x);
        const _ranInt  = (lo, hi) => Math.floor(Math.random() * (Math.floor(hi) - Math.ceil(lo) + 1)) + Math.ceil(lo);
        const _pol     = (x, y) => { const r = Math.sqrt(x*x + y*y); state.vars.F = fromRad(Math.atan2(y, x)); return r; };
        const _rec     = (r, th) => { state.vars.E = r * Math.sin(toRad(th)); return r * Math.cos(toRad(th)); };

        try {
            const fn = new Function(
                'Math', '_sin', '_cos', '_tan', '_asin', '_acos', '_atan',
                'factorial', 'permutation', 'combination',
                '_gcd', '_lcm', '_mod', '_intDiv', '_intPart', '_fracPart', '_ranInt', '_pol', '_rec',
                'return (' + e + ');'
            );
            const result = fn(Math, _sin, _cos, _tan, _asin, _acos, _atan,
                factorial, permutation, combination,
                _gcd, _lcm, _mod, _intDiv, _intPart, _fracPart, _ranInt, _pol, _rec);
            if (typeof result !== 'number' || isNaN(result)) return 'Error';
            if (!isFinite(result)) return result > 0 ? '∞' : '-∞';
            return result;
        } catch (err) {
            return 'Math ERROR';
        }
    }

    function formatResult(val) {
        if (typeof val === 'string') return val;
        if (Number.isInteger(val) && Math.abs(val) < 1e15) return val.toString();
        // Check if close to integer
        if (Math.abs(val - Math.round(val)) < 1e-12 && Math.abs(val) < 1e15) {
            return Math.round(val).toString();
        }
        // Smart formatting
        if (Math.abs(val) >= 1e10 || (Math.abs(val) < 1e-4 && val !== 0)) {
            return val.toExponential(8).replace(/\.?0+e/, 'e').replace('e+', 'e');
        }
        // Up to 10 meaningful digits
        let s = val.toPrecision(10);
        // Remove trailing zeros after decimal
        if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
        return s;
    }

    /* ========== STANDARD ↔ DECIMAL (S⟺D) ========== */
    function toFraction(x, maxDen) {
        maxDen = maxDen || 9999;
        if (x === 0) return null;
        const sign = x < 0 ? -1 : 1;
        x = Math.abs(x);
        if (Number.isInteger(x)) return null;
        const TOL = 1e-9;
        let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = x, iter = 0;
        do {
            const a = Math.floor(b);
            const aH = h1; h1 = a * h1 + h2; h2 = aH;
            const aK = k1; k1 = a * k1 + k2; k2 = aK;
            if (k1 > maxDen || b - a === 0 || !isFinite(b)) break;
            b = 1 / (b - a);
        } while (Math.abs(x - h1 / k1) > TOL && ++iter < 20);
        if (k1 > 1 && k1 <= maxDen && Math.abs(x - h1 / k1) < TOL) {
            return (sign < 0 ? '-' : '') + h1 + '/' + k1;
        }
        return null;
    }

    function toggleStd() {
        const v = state.lastAns;
        if (typeof v !== 'number' || !isFinite(v)) return;
        const decimal = formatResult(v);
        if (state.result !== decimal) {
            // Switch back to decimal
            state.result = decimal;
        } else {
            // Try fraction
            const frac = toFraction(v);
            if (frac) { state.result = frac; }
            else {
                // Try π multiples
                const piRatio = v / Math.PI;
                if (Math.abs(piRatio - Math.round(piRatio)) < 1e-9) {
                    const n = Math.round(piRatio);
                    state.result = n === 1 ? 'π' : n === -1 ? '-π' : n + 'π';
                } else {
                    const piF = toFraction(piRatio, 12);
                    if (piF) { state.result = piF + 'π'; }
                    else {
                        // Try √ form: v² could be a nice fraction
                        const sqF = toFraction(v * v, 100);
                        if (sqF && v > 0) state.result = '√(' + sqF + ')';
                        else state.result = decimal;
                    }
                }
            }
        }
        flashResult();
        updateDisplay();
    }

    function toDMS(decDeg) {
        const sign = decDeg < 0 ? '-' : '';
        const abs = Math.abs(decDeg);
        const deg = Math.floor(abs);
        const minFull = (abs - deg) * 60;
        const min = Math.floor(minFull);
        const sec = +((minFull - min) * 60).toFixed(6);
        return sign + deg + '\u00b0' + min + '\u2032' + sec + '\u2033';
    }

    /* ========== COMPLEX NUMBER ENGINE ========== */
    function evaluateComplex(expr) {
        try {
            let e = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
            const result = parseComplex(e);
            return formatComplex(result);
        } catch {
            return 'Math ERROR';
        }
    }

    function parseComplex(expr) {
        // Tokenize and evaluate with complex arithmetic
        expr = expr.replace(/\s/g, '');
        // Replace 'i' with complex representation
        // Simple approach: evaluate real and imaginary parts

        // Split by + or - (not inside parens)
        let real = 0, imag = 0;

        // Try to match pattern: a + bi or a - bi or bi or a
        const match = expr.match(/^([+-]?\d*\.?\d+)?([+-]\d*\.?\d*)?i$/);
        if (match) {
            real = match[1] ? parseFloat(match[1]) : 0;
            let imagStr = match[2] || '';
            if (imagStr === '+' || imagStr === '') imag = 1;
            else if (imagStr === '-') imag = -1;
            else imag = parseFloat(imagStr);
            return { re: real, im: imag };
        }

        // If it's just a real number
        const num = parseFloat(expr);
        if (!isNaN(num) && expr === num.toString()) {
            return { re: num, im: 0 };
        }

        // For more complex expressions, try eval approach
        // Replace 'i' with marker, evaluate real and imag separately
        let e = expr;

        // Handle i*i = -1
        // Simple: try to evaluate by substituting i = {re:0, im:1}
        // This is a simplified approach
        const result = evalComplexExpr(e);
        return result;
    }

    function evalComplexExpr(expr) {
        // Very simplified complex expression evaluator
        // Supports basic operations on a+bi form
        let e = expr.replace(/\s/g, '');

        // Try to parse as two complex numbers with an operator
        // Pattern: (complex)(op)(complex)
        const parts = e.match(/^\(([^)]+)\)([+\-*/])\(([^)]+)\)$/);
        if (parts) {
            const a = parseSingleComplex(parts[1]);
            const b = parseSingleComplex(parts[3]);
            const op = parts[2];
            return complexOp(a, b, op);
        }

        // Try as simple complex
        return parseSingleComplex(e);
    }

    function parseSingleComplex(s) {
        s = s.replace(/\s/g, '');
        // Match: a+bi, a-bi, bi, a, -bi, etc.
        let re = 0, im = 0;

        // Remove leading +
        if (s[0] === '+') s = s.slice(1);

        // Check if it's just "i" or "-i"
        if (s === 'i') return { re: 0, im: 1 };
        if (s === '-i') return { re: 0, im: -1 };

        // Try matching a+bi or a-bi
        const m = s.match(/^([+-]?\d*\.?\d+)([+-]\d*\.?\d*)i$/);
        if (m) {
            re = parseFloat(m[1]);
            let imStr = m[2];
            if (imStr === '+') im = 1;
            else if (imStr === '-') im = -1;
            else im = parseFloat(imStr);
            return { re, im };
        }

        // Just imaginary: 3i, -2.5i
        const mi = s.match(/^([+-]?\d*\.?\d*)i$/);
        if (mi) {
            let imStr = mi[1];
            if (imStr === '' || imStr === '+') im = 1;
            else if (imStr === '-') im = -1;
            else im = parseFloat(imStr);
            return { re: 0, im };
        }

        // Just real
        return { re: parseFloat(s) || 0, im: 0 };
    }

    function complexOp(a, b, op) {
        switch (op) {
            case '+': return { re: a.re + b.re, im: a.im + b.im };
            case '-': return { re: a.re - b.re, im: a.im - b.im };
            case '*': return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
            case '/': {
                const d = b.re * b.re + b.im * b.im;
                return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
            }
            default: return a;
        }
    }

    function formatComplex(c) {
        const re = Math.abs(c.re) < 1e-12 ? 0 : +c.re.toPrecision(10);
        const im = Math.abs(c.im) < 1e-12 ? 0 : +c.im.toPrecision(10);
        if (im === 0) return re.toString();
        if (re === 0) {
            if (im === 1) return 'i';
            if (im === -1) return '-i';
            return im + 'i';
        }
        const sign = im > 0 ? '+' : '';
        const imS = im === 1 ? '' : (im === -1 ? '-' : im.toString());
        return re + sign + imS + 'i';
    }

    /* ========== EQUATION SOLVER ========== */
    function solveQuadratic(a, b, c) {
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
            const x1 = (-b + Math.sqrt(disc)) / (2 * a);
            const x2 = (-b - Math.sqrt(disc)) / (2 * a);
            return { x1: formatResult(x1), x2: formatResult(x2), complex: false };
        } else {
            const realPart = -b / (2 * a);
            const imagPart = Math.sqrt(-disc) / (2 * a);
            return {
                x1: formatResult(realPart) + ' + ' + formatResult(imagPart) + 'i',
                x2: formatResult(realPart) + ' − ' + formatResult(imagPart) + 'i',
                complex: true
            };
        }
    }

    function solveCubic(a, b, c, d) {
        // Cardano's method (simplified, real roots)
        b /= a; c /= a; d /= a;
        const p = c - b * b / 3;
        const q = 2 * b * b * b / 27 - b * c / 3 + d;
        const disc = q * q / 4 + p * p * p / 27;
        const roots = [];

        if (disc > 1e-12) {
            const sqD = Math.sqrt(disc);
            const u = Math.cbrt(-q / 2 + sqD);
            const v = Math.cbrt(-q / 2 - sqD);
            roots.push(formatResult(u + v - b / 3));
            const rePart = -(u + v) / 2 - b / 3;
            const imPart = Math.sqrt(3) / 2 * (u - v);
            roots.push(formatResult(rePart) + ' + ' + formatResult(Math.abs(imPart)) + 'i');
            roots.push(formatResult(rePart) + ' − ' + formatResult(Math.abs(imPart)) + 'i');
        } else if (Math.abs(disc) <= 1e-12) {
            const u = Math.cbrt(-q / 2);
            roots.push(formatResult(2 * u - b / 3));
            roots.push(formatResult(-u - b / 3));
        } else {
            const r = Math.sqrt(-p * p * p / 27);
            const theta = Math.acos(-q / (2 * r));
            const m = 2 * Math.cbrt(r);
            roots.push(formatResult(m * Math.cos(theta / 3) - b / 3));
            roots.push(formatResult(m * Math.cos((theta + 2 * Math.PI) / 3) - b / 3));
            roots.push(formatResult(m * Math.cos((theta + 4 * Math.PI) / 3) - b / 3));
        }
        return roots;
    }

    /* ========== MATRIX ENGINE ========== */
    function buildMatrixGrid(id, rows, cols) {
        const grid = $(id);
        grid.innerHTML = '';
        grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const inp = document.createElement('input');
                inp.type = 'number';
                inp.value = '0';
                inp.dataset.row = r;
                inp.dataset.col = c;
                grid.appendChild(inp);
            }
        }
    }

    function readMatrix(id, rows, cols) {
        const grid = $(id);
        const inputs = grid.querySelectorAll('input');
        const mat = [];
        for (let r = 0; r < rows; r++) {
            mat[r] = [];
            for (let c = 0; c < cols; c++) {
                mat[r][c] = parseFloat(inputs[r * cols + c].value) || 0;
            }
        }
        return mat;
    }

    function matAdd(a, b) {
        return a.map((row, i) => row.map((v, j) => v + b[i][j]));
    }
    function matSub(a, b) {
        return a.map((row, i) => row.map((v, j) => v - b[i][j]));
    }
    function matMul(a, b) {
        const rows = a.length, cols = b[0].length, inner = b.length;
        const res = Array.from({ length: rows }, () => Array(cols).fill(0));
        for (let i = 0; i < rows; i++)
            for (let j = 0; j < cols; j++)
                for (let k = 0; k < inner; k++)
                    res[i][j] += a[i][k] * b[k][j];
        return res;
    }
    function matTranspose(a) {
        return a[0].map((_, j) => a.map(row => row[j]));
    }
    function matDet(a) {
        const n = a.length;
        if (n === 1) return a[0][0];
        if (n === 2) return a[0][0] * a[1][1] - a[0][1] * a[1][0];
        let det = 0;
        for (let j = 0; j < n; j++) {
            const minor = a.slice(1).map(row => [...row.slice(0, j), ...row.slice(j + 1)]);
            det += (j % 2 === 0 ? 1 : -1) * a[0][j] * matDet(minor);
        }
        return det;
    }
    function matToString(m) {
        return m.map(row => '│ ' + row.map(v => formatResult(v).padStart(9)).join('  ') + ' │').join('\n');
    }

    /* ========== STATISTICS ENGINE ========== */
    function calcStats(data) {
        const n = data.length;
        if (n === 0) return null;
        const sum = data.reduce((a, b) => a + b, 0);
        const mean = sum / n;
        const sumSq = data.reduce((a, b) => a + b * b, 0);
        const variance = sumSq / n - mean * mean;
        const popStdDev = Math.sqrt(variance);
        const sampleVariance = n > 1 ? data.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
        const sampleStdDev = Math.sqrt(sampleVariance);
        const sorted = [...data].sort((a, b) => a - b);
        const min = sorted[0];
        const max = sorted[n - 1];
        const median = n % 2 === 1 ? sorted[Math.floor(n / 2)] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

        return { n, sum, mean, sumSq, popStdDev, sampleStdDev, min, max, median };
    }

    /* ========== BASE-N CONVERTER ========== */
    function convertBase(value, fromBase) {
        const dec = parseInt(value, fromBase);
        if (isNaN(dec)) return null;
        return {
            DEC: dec.toString(10),
            HEX: dec.toString(16).toUpperCase(),
            BIN: dec.toString(2),
            OCT: dec.toString(8)
        };
    }

    /* ========== BUTTON HANDLERS ========== */
    function handleAction(action, value, shiftAction, alphaAction) {
        const isShift = state.shiftActive;
        const isAlpha = state.alphaActive;

        // Clear modifiers after use (except for some specific actions)
        const clearModifiers = () => {
            state.shiftActive = false;
            state.alphaActive = false;
            state.hypMode = false;
        };

        switch (action) {
            case 'shift':
                state.shiftActive = !state.shiftActive;
                state.alphaActive = false;
                updateDisplay();
                return;
            case 'alpha':
                state.alphaActive = !state.alphaActive;
                state.shiftActive = false;
                updateDisplay();
                return;
            case 'menu':
                if (isShift) { toggleOptnOverlay(); }
                else { toggleModeOverlay(); }
                clearModifiers();
                updateDisplay();
                return;
            case 'left':
                if (state.cursorPos > 0) {
                    state.cursorPos--;
                    // Skip internal template separators (FRAC_SEP, LOG_SEP)
                    const lch = state.expression[state.cursorPos];
                    if (lch === '\u230D' || lch === '\u27E7') state.cursorPos--;
                }
                updateDisplay();
                return;
            case 'right':
                if (state.cursorPos < state.expression.length) {
                    state.cursorPos++;
                    if (state.cursorPos < state.expression.length) {
                        const rch = state.expression[state.cursorPos];
                        if (rch === '\u230D' || rch === '\u27E7') state.cursorPos++;
                    }
                }
                updateDisplay();
                return;

            case 'digit':
                if (state.stoMode) {
                    const vMapSto = {'7':'A','8':'B','9':'C','4':'D','5':'E','6':'F','1':'X','2':'Y','3':'M'};
                    const vn = vMapSto[value];
                    if (vn) {
                        state.vars[vn] = state.lastAns;
                        if (vn === 'M') { state.memory = state.lastAns; state.hasMemory = true; }
                        shiftInd.textContent = vn + '\u2190stored';
                    }
                    state.stoMode = false;
                    state.alphaActive = false;
                    state.shiftActive = false;
                    setTimeout(() => { shiftInd.textContent = ''; updateDisplay(); }, 1000);
                    updateDisplay();
                    return;
                }
                if (isAlpha) {
                    const vMapAlpha = {'7':'A','8':'B','9':'C','4':'D','5':'E','6':'F','1':'X','2':'Y','3':'M','0':'i'};
                    const vn = vMapAlpha[value];
                    if (vn) { clearModifiers(); insert(vn); return; }
                }
                clearModifiers();
                insert(value);
                return;
            case 'dot':
                if (isShift) { insert('Ran#'); }
                else { insert('.'); }
                clearModifiers();
                return;
            case 'operator':
                clearModifiers();
                if (state.justEvaluated) {
                    state.expression = formatResult(state.lastAns);
                    state.cursorPos = state.expression.length;
                    state.justEvaluated = false;
                }
                insert(value);
                return;

            case 'ac':
                state.expression = '';
                state.cursorPos = 0;
                state.result = '0';
                state.justEvaluated = false;
                clearModifiers();
                updateDisplay();
                return;
            case 'del':
                clearModifiers();
                deleteChar();
                return;

            case 'equals':
                clearModifiers();
                performEvaluation();
                return;

            // Functions
            case 'sin':
                if (isShift) { insert('sin⁻¹('); }
                else if (state.hypMode) { insert('sinh('); }
                else { insert('sin('); }
                clearModifiers();
                return;
            case 'cos':
                if (isShift) { insert('cos⁻¹('); }
                else if (state.hypMode) { insert('cosh('); }
                else { insert('cos('); }
                clearModifiers();
                return;
            case 'tan':
                if (isShift) { insert('tan⁻¹('); }
                else if (state.hypMode) { insert('tanh('); }
                else { insert('tan('); }
                clearModifiers();
                return;
            case 'hyp':
                state.hypMode = !state.hypMode;
                shiftInd.textContent = state.hypMode ? 'HYP' : '';
                return;
            case 'dms':
                if (isShift) {
                    state.hypMode = !state.hypMode;
                    shiftInd.textContent = state.hypMode ? 'HYP' : '';
                    clearModifiers();
                    return;
                }
                if (state.justEvaluated && typeof state.lastAns === 'number') {
                    state.result = toDMS(state.lastAns);
                    flashResult();
                    clearModifiers();
                    updateDisplay();
                    return;
                }
                {
                    const before = state.expression.slice(0, state.cursorPos);
                    let ch = '\u00b0';
                    if (before.includes('\u00b0') && !before.includes('\u2032')) ch = '\u2032';
                    else if (before.includes('\u2032') && !before.includes('\u2033')) ch = '\u2033';
                    insert(ch);
                }
                clearModifiers();
                return;

            case 'sqrt':
                if (isShift) { insert('cbrt('); }
                else { insert('sqrt('); }
                clearModifiers();
                return;
            case 'square':
                if (isShift) { insert('^(3)'); }
                else { insert('^(2)'); }
                clearModifiers();
                return;
            case 'power':
                if (isShift) {
                    // nth root: user types x, then root value
                    insert('^(1/');
                } else {
                    insert('^(');
                }
                clearModifiers();
                return;
            case 'log':
                if (isShift) { insert('10^('); }
                else { insertLogBase(); }
                clearModifiers();
                return;
            case 'ln':
                if (isShift) { insert('e^('); }
                else { insert('ln('); }
                clearModifiers();
                return;

            case 'factorial':
                if (isShift) { insert('abs('); }
                else { insert('!'); }
                clearModifiers();
                return;
            case 'perm':
                insert('nPr');
                clearModifiers();
                return;
            case 'std':
                if (isShift) { insert('nPr'); }
                else if (isAlpha) { insert('nCr'); }
                else { toggleStd(); }
                clearModifiers();
                return;
            case 'negate':
                insert('(-');
                clearModifiers();
                return;
            case 'lparen':
                insert('(');
                clearModifiers();
                return;
            case 'rparen':
                if (isShift) { insert('%'); }
                else { insert(')'); }
                clearModifiers();
                return;
            case 'comma':
                insert(',');
                clearModifiers();
                return;
            case 'mplus':
                if (isShift) {
                    state.memory -= state.lastAns;
                    state.hasMemory = true;
                    shiftInd.textContent = 'M\u2212';
                } else {
                    state.memory += state.lastAns;
                    state.hasMemory = true;
                    shiftInd.textContent = 'M+';
                }
                setTimeout(() => { shiftInd.textContent = ''; updateDisplay(); }, 800);
                clearModifiers();
                updateDisplay();
                return;
            case 'hist-back':
                if (state.history.length > 0) {
                    if (state.historyIndex === -1) state.historyIndex = state.history.length - 1;
                    else if (state.historyIndex > 0) state.historyIndex--;
                    const hb = state.history[state.historyIndex];
                    state.expression = hb.expr;
                    state.cursorPos = hb.expr.length;
                    state.result = hb.result;
                    state.justEvaluated = true;
                    updateDisplay();
                }
                return;
            case 'hist-fwd':
                if (state.historyIndex !== -1) {
                    state.historyIndex++;
                    if (state.historyIndex >= state.history.length) {
                        state.historyIndex = -1;
                        state.expression = '';
                        state.cursorPos = 0;
                        state.result = '0';
                        state.justEvaluated = false;
                    } else {
                        const hf = state.history[state.historyIndex];
                        state.expression = hf.expr;
                        state.cursorPos = hf.expr.length;
                        state.result = hf.result;
                        state.justEvaluated = true;
                    }
                    updateDisplay();
                }
                return;
            case 'frac':
                // Insert fraction template
                if (isShift) {
                    // Mixed fraction: same as fraction on FX-991 CW
                    insertFraction();
                } else {
                    insertFraction();
                }
                clearModifiers();
                return;
            case 'exp':
                insert('×10^(');
                clearModifiers();
                return;
            case 'eng':
                // Toggle engineering notation on result
                if (state.result !== '0' && state.result !== 'Error' && state.result !== 'Math ERROR') {
                    const val = parseFloat(state.result);
                    if (!isNaN(val)) {
                        state.result = val.toExponential(6);
                        updateDisplay();
                    }
                }
                clearModifiers();
                return;

            case 'ans':
                if (isShift) { insert('π'); }
                else if (isAlpha) { insert('e'); }
                else { insert('Ans'); }
                clearModifiers();
                return;

            case 'recall':
                if (isShift) {
                    state.stoMode = true;
                    state.alphaActive = true;
                    shiftInd.textContent = 'STO\u25b8';
                    state.shiftActive = false;
                    updateDisplay();
                } else {
                    if (state.hasMemory) { insert(state.memory.toString()); }
                    clearModifiers();
                }
                return;
        }
    }

    function performEvaluation() {
        const expr = state.expression;
        if (!expr.trim()) return;

        let result;
        if (state.currentMode === 'CMPLX') {
            result = evaluateComplex(expr);
            state.result = result;
        } else {
            result = evaluate(expr);
            state.result = formatResult(result);
            if (typeof result === 'number') {
                state.lastAns = result;
            }
        }

        state.history.push({ expr: state.expression, result: state.result });
        state.justEvaluated = true;
        state.cursorPos = state.expression.length;
        flashResult();
        updateDisplay();
    }

    /* ========== MODE HANDLING ========== */
    function toggleModeOverlay() {
        modeOverlay.classList.toggle('active');
    }
    function toggleOptnOverlay() {
        optnOverlay.classList.toggle('active');
    }

    function setMode(mode) {
        state.currentMode = mode;
        modeOverlay.classList.remove('active');

        // Show/hide panels
        $('solver-panel').style.display = mode === 'EQN' ? '' : 'none';
        $('stat-panel').style.display = mode === 'STAT' ? '' : 'none';
        $('matrix-panel').style.display = mode === 'MATRIX' ? '' : 'none';
        $('base-panel').style.display = mode === 'BASE' ? '' : 'none';
        $('buttons-container').style.display = (mode === 'EQN' || mode === 'MATRIX' || mode === 'BASE') ? 'none' : '';

        // Update mode buttons
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });

        // Init panels
        if (mode === 'MATRIX') {
            const r = parseInt($('matrix-rows').value);
            const c = parseInt($('matrix-cols').value);
            buildMatrixGrid('matrix-grid-a', r, c);
            buildMatrixGrid('matrix-grid-b', r, c);
        }

        state.expression = '';
        state.cursorPos = 0;
        state.result = '0';
        updateDisplay();
    }

    /* ========== ANGLE MODE TOGGLE ========== */
    function cycleAngleMode() {
        const modes = ['DEG', 'RAD', 'GRA'];
        const idx = modes.indexOf(state.angleMode);
        state.angleMode = modes[(idx + 1) % 3];
        updateDisplay();
    }

    /* ========== EVENT LISTENERS ========== */
    // Button clicks
    document.querySelectorAll('.btn').forEach(btn => {
        btn.addEventListener('click', function (e) {
            const rect = this.getBoundingClientRect();
            this.style.setProperty('--ripple-x', ((e.clientX - rect.left) / rect.width * 100) + '%');
            this.style.setProperty('--ripple-y', ((e.clientY - rect.top) / rect.height * 100) + '%');

            const action = this.dataset.action;
            const value = this.dataset.value || '';
            const shiftAction = this.dataset.shift || '';
            const alphaAction = this.dataset.alpha || '';
            handleAction(action, value, shiftAction, alphaAction);
        });
    });

    // Angle mode toggle
    angleIndicator.addEventListener('click', cycleAngleMode);

    // Mode buttons
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });

    // Close mode overlay on outside click
    modeOverlay.addEventListener('click', function (e) {
        if (e.target === this) toggleModeOverlay();
    });

    // OPTN overlay
    document.querySelectorAll('.optn-btn[data-insert]').forEach(btn => {
        btn.addEventListener('click', () => {
            insert(btn.dataset.insert);
            optnOverlay.classList.remove('active');
        });
    });
    $('optn-close').addEventListener('click', () => optnOverlay.classList.remove('active'));
    optnOverlay.addEventListener('click', e => { if (e.target === optnOverlay) optnOverlay.classList.remove('active'); });

    // Equation solver tabs
    document.querySelectorAll('.solver-tab').forEach(tab => {
        tab.addEventListener('click', function () {
            document.querySelectorAll('.solver-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            const isQuad = this.dataset.eqn === 'quad';
            $('solver-title').textContent = isQuad ? 'Quadratic: ax²+bx+c=0' : 'Cubic: ax³+bx²+cx+d=0';
            $('eqn-d-field').style.display = isQuad ? 'none' : '';
            $('solver-results').innerHTML = '';
        });
    });

    // Solve button
    $('solver-solve').addEventListener('click', () => {
        const a = parseFloat($('eqn-a').value) || 0;
        const b = parseFloat($('eqn-b').value) || 0;
        const c = parseFloat($('eqn-c').value) || 0;
        const isQuad = document.querySelector('.solver-tab.active').dataset.eqn === 'quad';

        let html = '';
        if (isQuad) {
            if (a === 0) { html = 'Error: a cannot be 0'; }
            else {
                const r = solveQuadratic(a, b, c);
                html = `x₁ = ${r.x1}<br>x₂ = ${r.x2}`;
            }
        } else {
            const d = parseFloat($('eqn-d').value) || 0;
            if (a === 0) { html = 'Error: a cannot be 0'; }
            else {
                const roots = solveCubic(a, b, c, d);
                html = roots.map((r, i) => `x${i + 1} = ${r}`).join('<br>');
            }
        }
        $('solver-results').innerHTML = html;
    });

    // Statistics
    $('stat-add').addEventListener('click', () => {
        const val = parseFloat($('stat-input').value);
        if (!isNaN(val)) {
            state.statData.push(val);
            $('stat-input').value = '';
            renderStatData();
        }
    });

    $('stat-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') $('stat-add').click();
    });

    $('stat-calc').addEventListener('click', () => {
        const stats = calcStats(state.statData);
        if (!stats) {
            $('stat-results').innerHTML = 'No data';
            return;
        }
        $('stat-results').innerHTML =
            `n = ${stats.n}<br>` +
            `Σx = ${formatResult(stats.sum)}<br>` +
            `x̄ = ${formatResult(stats.mean)}<br>` +
            `Σx² = ${formatResult(stats.sumSq)}<br>` +
            `σ = ${formatResult(stats.popStdDev)}<br>` +
            `sx = ${formatResult(stats.sampleStdDev)}<br>` +
            `Min = ${formatResult(stats.min)}<br>` +
            `Max = ${formatResult(stats.max)}<br>` +
            `Median = ${formatResult(stats.median)}`;
    });

    function renderStatData() {
        $('stat-data-list').innerHTML = state.statData.map((v, i) =>
            `<span style="margin-right:8px;cursor:pointer;" title="Click to remove" data-idx="${i}">${i + 1}: ${v}</span>`
        ).join('');
        $('stat-data-list').querySelectorAll('span').forEach(span => {
            span.addEventListener('click', () => {
                state.statData.splice(parseInt(span.dataset.idx), 1);
                renderStatData();
            });
        });
    }

    // Matrix
    $('matrix-rows').addEventListener('change', rebuildMatrices);
    $('matrix-cols').addEventListener('change', rebuildMatrices);
    function rebuildMatrices() {
        const r = parseInt($('matrix-rows').value);
        const c = parseInt($('matrix-cols').value);
        buildMatrixGrid('matrix-grid-a', r, c);
        buildMatrixGrid('matrix-grid-b', r, c);
        $('matrix-result').innerHTML = '';
    }

    document.querySelectorAll('.matrix-tab').forEach(tab => {
        tab.addEventListener('click', function () {
            document.querySelectorAll('.matrix-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            $('matrix-grid-a').style.display = this.dataset.mat === 'A' ? '' : 'none';
            $('matrix-grid-b').style.display = this.dataset.mat === 'B' ? '' : 'none';
        });
    });

    document.querySelectorAll('.mat-op-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const op = this.dataset.op;
            const rows = parseInt($('matrix-rows').value);
            const cols = parseInt($('matrix-cols').value);
            const a = readMatrix('matrix-grid-a', rows, cols);
            const b = readMatrix('matrix-grid-b', rows, cols);
            let result;
            try {
                switch (op) {
                    case 'add': result = matToString(matAdd(a, b)); break;
                    case 'sub': result = matToString(matSub(a, b)); break;
                    case 'mul': result = matToString(matMul(a, b)); break;
                    case 'det':
                        if (rows !== cols) { result = 'Error: Matrix must be square'; break; }
                        result = 'det(A) = ' + formatResult(matDet(a));
                        break;
                    case 'trans': result = matToString(matTranspose(a)); break;
                }
            } catch {
                result = 'Matrix Error';
            }
            $('matrix-result').innerHTML = '<pre>' + result + '</pre>';
        });
    });

    // Base-N
    $('base-convert').addEventListener('click', () => {
        const val = $('base-input').value.trim();
        const base = parseInt($('base-from').value);
        const result = convertBase(val, base);
        if (!result) {
            $('base-results').innerHTML = 'Invalid input';
            return;
        }
        $('base-results').innerHTML =
            `DEC: ${result.DEC}<br>HEX: ${result.HEX}<br>BIN: ${result.BIN}<br>OCT: ${result.OCT}`;
    });

    $('base-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') $('base-convert').click();
    });

    /* ========== KEYBOARD SUPPORT ========== */
    document.addEventListener('keydown', (e) => {
        // Don't capture when focus is in an input field
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

        const key = e.key;

        if (key >= '0' && key <= '9') {
            handleAction('digit', key);
        } else if (key === '.') {
            handleAction('dot');
        } else if (key === '+') {
            handleAction('operator', '+');
        } else if (key === '-') {
            handleAction('operator', '−');
        } else if (key === '*') {
            handleAction('operator', '×');
        } else if (key === '/') {
            e.preventDefault();
            handleAction('operator', '÷');
        } else if (key === 'Enter' || key === '=') {
            e.preventDefault();
            handleAction('equals');
        } else if (key === 'Backspace') {
            handleAction('del');
        } else if (key === 'Escape') {
            handleAction('ac');
        } else if (key === '(') {
            handleAction('lparen');
        } else if (key === ')') {
            handleAction('rparen');
        } else if (key === '^') {
            insert('^(');
        } else if (key === '!') {
            insert('!');
        } else if (key === ',') {
            insert(',');
        } else if (key === 'ArrowLeft') {
            handleAction('left');
        } else if (key === 'ArrowRight') {
            handleAction('right');
        } else if (key === 'ArrowUp') {
            e.preventDefault();
            handleAction('hist-back');
        } else if (key === 'ArrowDown') {
            e.preventDefault();
            handleAction('hist-fwd');
        } else if (key === 's') {
            insert('sin(');
        } else if (key === 'c') {
            insert('cos(');
        } else if (key === 't') {
            insert('tan(');
        } else if (key === 'l') {
            insert('log(');
        } else if (key === 'n') {
            insert('ln(');
        } else if (key === 'p') {
            insert('π');
        } else if (key === 'r') {
            insert('sqrt(');
        }
    });

    /* ========== INIT ========== */
    updateDisplay();

})();
