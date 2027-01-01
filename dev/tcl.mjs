// Tcl lists, read and written: for the comparison with the old code and for the converter of the old settings file
export function parse(s) { // one level: the elements of a list as strings
  const out = []; let i = 0; const space = /\s/, esc = () => { // at a backslash
    const c = s[++i]; i++; const hex = (n) => { const m = s.slice(i).match(new RegExp(`^[0-9a-fA-F]{1,${n}}`)); if (!m) return c; i += m[0].length; return String.fromCodePoint(parseInt(m[0], 16)); };
    if (c === undefined) return '\\'; if (c === 'u') return hex(4); if (c === 'U') return hex(8); if (c === 'x') return hex(2); if (/[0-7]/.test(c)) { const m = s.slice(i - 1).match(/^[0-7]{1,3}/)[0]; i += m.length - 1; return String.fromCharCode(parseInt(m, 8)); }
    if (c === '\n') { while (/[ \t]/.test(s[i] || '')) i++; return ' '; } return { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v' }[c] ?? c;
  };
  for (;;) {
    while (i < s.length && space.test(s[i])) i++; if (i >= s.length) return out; let w = '';
    if (s[i] === '{') { let deep = 1, from = ++i; for (; deep; i++) { if (i >= s.length) throw new Error('a brace is not closed'); if (s[i] === '\\') i++; else if (s[i] === '{') deep++; else if (s[i] === '}') deep--; } w = s.slice(from, i - 1).replace(/\\\n[ \t]*/g, ' '); if (i < s.length && !space.test(s[i])) throw new Error('something follows a closed brace'); }
    else if (s[i] === '"') { i++; while (s[i] !== '"') { if (i >= s.length) throw new Error('a quote is not closed'); if (s[i] === '\\') w += esc(); else w += s[i++]; } i++; if (i < s.length && !space.test(s[i])) throw new Error('something follows a closed quote'); }
    else while (i < s.length && !space.test(s[i])) { if (s[i] === '\\') w += esc(); else w += s[i++]; }
    out.push(w);
  }
}
export function dict(s) { const l = parse(s); if (l.length % 2) throw new Error('not in pairs'); const o = new Map(); for (let i = 0; i < l.length; i += 2) o.set(l[i], l[i + 1]); return o; }
export const word = (v) => { const s = String(v); return s === '' ? '{}' : s.replace(/[^\w.,:%+/=-]/g, (c) => (c.charCodeAt(0) > 126 || c < ' ' ? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0') : '\\' + c)); };
export const list = (l) => l.map(word).join(' ');
