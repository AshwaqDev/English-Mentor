export type Piece = { text: string; changed: boolean };

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

/** Word-level diff: marks which words of `a` are missing from `b`, and vice versa. */
export function diffWords(a: string, b: string): { said: Piece[]; natural: Piece[] } {
  const x = a.split(/\s+/).filter(Boolean), y = b.split(/\s+/).filter(Boolean);
  if (x.length * y.length > 40_000) return { said: [{ text: a, changed: false }], natural: [{ text: b, changed: false }] };
  const n = x.length, m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = norm(x[i]) === norm(y[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keepX = new Array<boolean>(n).fill(false), keepY = new Array<boolean>(m).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (norm(x[i]) === norm(y[j])) { keepX[i++] = true; keepY[j++] = true; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  const join = (w: string[], keep: boolean[]) => w.reduce<Piece[]>((out, text, i) => {
    const last = out.at(-1);
    if (last && last.changed === !keep[i]) last.text += " " + text;
    else out.push({ text, changed: !keep[i] });
    return out;
  }, []);
  return { said: join(x, keepX), natural: join(y, keepY) };
}
