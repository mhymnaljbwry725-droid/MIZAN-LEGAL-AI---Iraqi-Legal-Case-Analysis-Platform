/**
 * مقارنة نصين على مستوى الكلمات (أطول تتابع مشترك).
 * يعيد قائمة عمليات: { t: 'same' | 'add' | 'del', w: الكلمة }
 */
export const MAX_WORDS = 2500;

export function diffWords(a, b) {
  const A = a.split(/\s+/).filter(Boolean);
  const B = b.split(/\s+/).filter(Boolean);
  if (A.length > MAX_WORDS || B.length > MAX_WORDS) {
    return { error: 'النص طويل جداً للمقارنة (الحد ' + MAX_WORDS + ' كلمة لكل نص).' };
  }
  const n = A.length, m = B.length;
  const w = m + 1;
  const L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i * w + j] = A[i] === B[j]
        ? L[(i + 1) * w + j + 1] + 1
        : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
  }
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { ops.push({ t: 'same', w: A[i] }); i++; j++; }
    else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) { ops.push({ t: 'del', w: A[i++] }); }
    else { ops.push({ t: 'add', w: B[j++] }); }
  }
  while (i < n) ops.push({ t: 'del', w: A[i++] });
  while (j < m) ops.push({ t: 'add', w: B[j++] });
  return { ops };
}
