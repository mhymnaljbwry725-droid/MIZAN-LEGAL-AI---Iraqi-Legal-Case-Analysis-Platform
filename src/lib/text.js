const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}

/** توحيد النص العربي للمقارنة: إزالة التشكيل والتطويل وتوحيد الألف والياء والتاء المربوطة والأرقام. */
export function norm(s) {
  return String(s ?? '')
    .replace(/[ً-ْـ]/g, '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .toLowerCase();
}

const STOP = new Set((
  'في من الى على عن مع هذا هذه ذلك تلك الذي التي الذين هو هي هم انا نحن كان كانت يكون ان انه انها ' +
  'قد لقد لم لن لا ما ماذا هل كيف متى اين او ثم بعد قبل عند حتى كل بين لدي لدى له لها لهم ' +
  'اريد اود يمكن يجب حق قام قامت بان لان اذا اذ اي ايضا فقط جدا عليه عليها منه منها'
).split(/\s+/).map(norm));

export function tokenize(text) {
  const words = norm(text).split(/[^؀-ۿa-z0-9]+/).filter(Boolean);
  const out = [];
  for (let w of words) {
    if (w.length < 3 || STOP.has(w)) continue;
    // إزالة "ال" التعريف
    if (w.startsWith('ال') && w.length > 4) w = w.slice(2);
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, 12);
}

export function pickField(row, keys) {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}
