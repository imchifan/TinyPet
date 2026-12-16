// Quick maths for the help panel's command bar: + − × ÷ ^ %, brackets, decimals. A small recursive-descent parser
// (never eval). Returns null unless the text is an expression with at least one operator.

export function evalMath(text: string): number | null {
  const s = text.replace(/\s+/g, '').replace(/×|x(?=\d)/g, '*').replace(/÷/g, '/').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, '').replace(/,/g, '');
  if (!/^[\d.+\-*/^%()]+$/.test(s) || !/\d/.test(s) || !/[+\-*/^%]/.test(s.replace(/^-/, ''))) return null;
  let i = 0;
  const peek = () => s[i];
  function num(): number {
    if (peek() === '(') {
      i++;
      const v = add();
      if (peek() !== ')') throw 0;
      i++;
      return v;
    }
    if (peek() === '-') {
      i++;
      return -num();
    }
    if (peek() === '+') {
      i++;
      return num();
    }
    const m = /^\d*\.?\d+/.exec(s.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    let v = parseFloat(m[0]);
    if (peek() === '%') {
      i++;
      v /= 100;
    }
    return v;
  }
  function pow(): number {
    const b = num();
    if (peek() === '^') {
      i++;
      return Math.pow(b, pow());
    }
    return b;
  }
  function mul(): number {
    let v = pow();
    while (peek() === '*' || peek() === '/') {
      const op = s[i++];
      const r = pow();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function add(): number {
    let v = mul();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++];
      const r = mul();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  try {
    const v = add();
    if (i !== s.length || !Number.isFinite(v)) return null;
    return Math.round(v * 1e10) / 1e10;
  } catch {
    return null;
  }
}
