/* فرمول ریاضی — LaTeX؛ اگر KaTeX در دسترس باشد با آن، وگرنه با تبدیل‌کنندهٔ داخلی */

const KATEX_VERSION = '0.16.11';
const KATEX_CSS = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.css`;
const KATEX_JS = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.js`;

const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', varpi: 'ϖ',
  rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'ϕ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

const SYMBOLS = {
  pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', ast: '∗', star: '⋆',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
  equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫',
  infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', coprod: '∐',
  int: '∫', iint: '∬', oint: '∮', to: '→', rightarrow: '→', leftarrow: '←',
  leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
  iff: '⇔', mapsto: '↦', in: '∈', notin: '∉', ni: '∋', subset: '⊂',
  subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', emptyset: '∅',
  forall: '∀', exists: '∃', nexists: '∄', neg: '¬', lnot: '¬', land: '∧',
  lor: '∨', angle: '∠', perp: '⊥', parallel: '∥', prime: '′', degree: '°',
  hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ', therefore: '∴',
  because: '∵', ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱',
  nbsp: ' ', quad: ' ', qquad: '  ', ',': ' ', ';': ' ', ':': ' ', '!': '',
  '{': '{', '}': '}', '%': '%', '$': '$', '&': '&', '#': '#', _: '_',
};

let katexPromise = null;

function loadKatex() {
  if (katexPromise) return katexPromise;
  katexPromise = new Promise((resolve) => {
    if (window.katex) { resolve(true); return; }
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    try {
      if (!document.querySelector('link[data-katex]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = KATEX_CSS;
        css.dataset.katex = '1';
        document.head.append(css);
      }
      const script = document.createElement('script');
      script.src = KATEX_JS;
      script.async = true;
      script.dataset.katex = '1';
      script.onload = () => finish(!!window.katex);
      script.onerror = () => finish(false);
      document.head.append(script);
      setTimeout(() => finish(!!window.katex), 4000);
    } catch {
      finish(false);
    }
  });
  return katexPromise;
}

/* ---------------- تبدیل داخلی (وقتی KaTeX نیست) ---------------- */

function escapeText(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

/** تبدیل سادهٔ LaTeX به HTML؛ بخش‌های پرکاربرد را پوشش می‌دهد */
export function fallbackTeX(source) {
  const parse = (text) => {
    let i = 0;
    let out = '';

    const skipSpace = () => {
      while (i < text.length && /\s/.test(text[i])) i += 1;
    };

    const group = () => {
      skipSpace();
      if (text[i] === '{') {
        let depth = 0;
        const start = i + 1;
        while (i < text.length) {
          if (text[i] === '\\') { i += 2; continue; }
          if (text[i] === '{') depth += 1;
          else if (text[i] === '}') {
            depth -= 1;
            if (depth === 0) {
              const inner = text.slice(start, i);
              i += 1;
              return inner;
            }
          }
          i += 1;
        }
        return text.slice(start);
      }
      if (text[i] === '\\') {
        const m = /^\\([A-Za-z]+|.)/.exec(text.slice(i));
        if (m) { i += m[0].length; return m[0]; }
      }
      if (i < text.length) return text[i++];
      return '';
    };

    while (i < text.length) {
      const ch = text[i];
      if (ch === '\\') {
        const m = /^\\([A-Za-z]+|.)/.exec(text.slice(i));
        if (!m) { out += escapeText(ch); i += 1; continue; }
        i += m[0].length;
        const name = m[1];
        if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
          const num = parse(group());
          const den = parse(group());
          out += `<span class="frac"><span class="num">${num}</span><span class="den">${den}</span></span>`;
          continue;
        }
        if (name === 'sqrt') {
          if (text[i] === '[') {
            const end = text.indexOf(']', i);
            if (end > i) i = end + 1;
          }
          const inner = parse(group());
          out += `<span class="sqrt">√<span class="rad">${inner}</span></span>`;
          continue;
        }
        if (name === 'text' || name === 'mathrm' || name === 'operatorname' || name === 'textrm') {
          out += parse(group());
          continue;
        }
        if (name === 'mathbf' || name === 'textbf') {
          out += `<b>${parse(group())}</b>`;
          continue;
        }
        if (name === 'left' || name === 'right' || name === 'displaystyle' || name === 'limits') {
          continue;
        }
        if (GREEK[name]) { out += GREEK[name]; continue; }
        if (Object.prototype.hasOwnProperty.call(SYMBOLS, name)) { out += SYMBOLS[name]; continue; }
        out += name;
        continue;
      }
      if (ch === '^' || ch === '_') {
        i += 1;
        const inner = parse(group());
        out += ch === '^' ? `<sup>${inner}</sup>` : `<sub>${inner}</sub>`;
        continue;
      }
      if (ch === '{' || ch === '}') { i += 1; continue; }
      if (ch === '&') { i += 1; continue; }
      out += escapeText(ch);
      i += 1;
    }
    return out;
  };

  return parse(String(source ?? ''));
}

/* ---------------- نمایش ---------------- */

export function renderLatex(host, source, { display = true } = {}) {
  if (!host) return;
  const src = String(source ?? '').trim();
  host.classList.toggle('is-display', !!display);
  host.classList.remove('is-empty');
  if (!src) {
    host.classList.add('is-empty');
    host.innerHTML = '<span class="math-hint">فرمول را بنویس — مثلاً \\phi یا \\frac{a}{b}</span>';
    return;
  }
  host.innerHTML = fallbackTeX(src);
  loadKatex().then((ready) => {
    if (!ready || !window.katex) return;
    if (!host.isConnected) return;
    try {
      window.katex.render(src, host, {
        throwOnError: false,
        displayMode: !!display,
        errorColor: 'currentColor',
        strict: false,
        trust: false,
      });
    } catch {
      /* تبدیل داخلی می‌ماند */
    }
  });
}
