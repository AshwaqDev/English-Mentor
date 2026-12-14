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

export type NumberedPiece = Piece & { n?: number };

/**
 * Splits the changed runs of a diff by which fix they belong to, so each run can carry the fix's number.
 * `phrases` are the fixes' words on this side (from for the learner's sentence, to for the corrected one);
 * each is found in the sentence, and a changed word gets the number of the phrase it sits in.
 */
export function numberPieces(pieces: Piece[], phrases: string[]): NumberedPiece[] {
  const words = pieces.flatMap((p) => p.text.split(" ").map((text) => ({ text, changed: p.changed })));
  const keys = words.map((w) => norm(w.text));
  const owner = new Array<number | undefined>(words.length);
  let found = 0, wanted = 0;
  phrases.forEach((phrase, f) => {
    const want = phrase.split(/\s+/).map(norm).filter(Boolean);
    if (!want.length) return;
    wanted++;
    for (let i = 0; i + want.length <= keys.length; i++) {
      if (want.every((w, k) => keys[i + k] === w) && owner.slice(i, i + want.length).every((o) => o === undefined)) {
        for (let k = 0; k < want.length; k++) owner[i + k] = f + 1;
        found++;
        return;
      }
    }
  });
  const out: NumberedPiece[] = [];
  // A fix's words are highlighted together. When every fix was found, other "changed" words are
  // leftovers of the word diff (a repeated "a" matched to the wrong place), so they stay plain.
  const all = wanted > 0 && found === wanted;
  words.forEach((w, i) => {
    const n = owner[i];
    w = { ...w, changed: n !== undefined || (w.changed && !all) };
    const last = out.at(-1);
    if (last && last.changed === w.changed && last.n === n) last.text += " " + w.text;
    else out.push({ text: w.text, changed: w.changed, n });
  });
  return out;
}
