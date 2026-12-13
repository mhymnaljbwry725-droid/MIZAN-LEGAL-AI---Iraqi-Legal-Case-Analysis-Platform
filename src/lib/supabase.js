/**
 * طبقة الاتصال بـ Supabase لمنصة ميزان.
 * - المفتاح العام (anon / publishable) يُدخَل من داخل التطبيق ويُحفظ في متصفح المستخدم فقط.
 * - يُرفض أي مفتاح سري (service_role / secret) لحماية قاعدة البيانات.
 */

import { EMBEDDED_ANON_KEY } from '../config.js';

export const SUPABASE_URL = 'https://exignegjpcqsoetwboet.supabase.co';
export const SCHEMA = 'ميزان';

export const ALLOWED_TABLES = [
  'قوانين',
  'تعديلات_قانونية',
  'قرارات_المحكمة',
  'مقالات_قانونية',
  'مصادر_قانونية',
];

const KEY_STORAGE = 'mizan_supabase_key';

let client = null;
let clientKey = null;

/** المفتاح المضمّن في التطبيق (إن وُجد وكان عاماً فعلاً). */
export function getEmbeddedKey() {
  const k = (EMBEDDED_ANON_KEY || '').trim();
  if (!k || k.startsWith('sb_secret_') || decodeJwtRole(k) === 'service_role') return '';
  return k;
}

export function getAnonKey() {
  try {
    return localStorage.getItem(KEY_STORAGE) || getEmbeddedKey();
  } catch {
    return getEmbeddedKey();
  }
}

function decodeJwtRole(key) {
  try {
    const part = key.split('.')[1];
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).role || '';
  } catch {
    return '';
  }
}

/** يحفظ المفتاح بعد التحقق من أنه مفتاح عام وليس سرياً. */
export function setAnonKey(raw) {
  const key = (raw || '').trim();
  if (!key) {
    try { localStorage.removeItem(KEY_STORAGE); } catch {}
    client = null;
    return { ok: true };
  }
  if (key.startsWith('sb_secret_') || decodeJwtRole(key) === 'service_role') {
    return {
      ok: false,
      message: 'هذا مفتاح سري (service_role/secret) ولا يجوز وضعه في التطبيق. استخدم مفتاح anon / publishable فقط.',
    };
  }
  if (!(key.startsWith('sb_publishable_') || key.split('.').length === 3)) {
    return { ok: false, message: 'صيغة المفتاح غير صحيحة. انسخ مفتاح anon public كاملاً من إعدادات API في Supabase.' };
  }
  try { localStorage.setItem(KEY_STORAGE, key); } catch {}
  client = null;
  return { ok: true };
}

export function isSupabaseConfigured() {
  return getAnonKey().length > 20;
}

async function getClient() {
  if (!isSupabaseConfigured()) return null;
  const key = getAnonKey();
  if (client && clientKey === key) return client;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  client = createClient(SUPABASE_URL, key, { db: { schema: SCHEMA } });
  clientKey = key;
  return client;
}

const NOT_CONFIGURED = new Error('لم يتم إدخال مفتاح Supabase العام بعد.');

export async function signInWithEmail(email, password) {
  try {
    const c = await getClient();
    if (!c) return { data: null, error: NOT_CONFIGURED };
    return await c.auth.signInWithPassword({ email, password });
  } catch (e) {
    return { data: null, error: e };
  }
}

export async function signUpWithEmail(email, password) {
  try {
    const c = await getClient();
    if (!c) return { data: null, error: NOT_CONFIGURED };
    return await c.auth.signUp({ email, password });
  } catch (e) {
    return { data: null, error: e };
  }
}

export async function signOutUser() {
  try {
    const c = await getClient();
    if (!c) return { error: NOT_CONFIGURED };
    return await c.auth.signOut();
  } catch (e) {
    return { error: e };
  }
}

export async function getCurrentSessionAndUser() {
  try {
    const c = await getClient();
    if (!c) return { session: null, user: null };
    const { data } = await c.auth.getSession();
    return { session: data?.session || null, user: data?.session?.user || null };
  } catch {
    return { session: null, user: null };
  }
}

export async function onAuthStateChange(callback) {
  try {
    const c = await getClient();
    if (!c) return () => {};
    const { data } = c.auth.onAuthStateChange(callback);
    return () => data?.subscription?.unsubscribe();
  } catch {
    return () => {};
  }
}

/**
 * جلب سجلات الموسوعة القانونية من مخطط "ميزان"
 * @param {string} tableName اسم الجدول (الافتراضي: 'قوانين')
 */
export async function fetchLegalRecords(tableName = 'قوانين', limit = 500) {
  try {
    const c = await getClient();
    if (!c) return { data: [], error: new Error('إعدادات Supabase العامة غير مكتملة.') };

    const targetTable = ALLOWED_TABLES.includes(tableName) ? tableName : 'قوانين';
    const { data, error } = await c
      .from(targetTable)
      .select('*')
      .order('id', { ascending: false })
      .limit(limit);

    return { data: Array.isArray(data) ? data : [], error };
  } catch (e) {
    return { data: [], error: e };
  }
}

/** جلب كل الجداول المسموحة دفعة واحدة (للمستشار الذكي). */
export async function fetchAllLegalRecords() {
  const results = await Promise.all(
    ALLOWED_TABLES.map(async (t) => {
      const { data, error } = await fetchLegalRecords(t);
      return { table: t, data, error };
    })
  );
  return results;
}

/**
 * إضافة سجلات إلى جدول في مخطط "ميزان". تتطلب تسجيل الدخول وسياسة RLS تسمح بالإضافة.
 * أسماء الأعمدة تُستعمل كما هي، ويُعاد خطأ Supabase كما هو إن لم تطابق أعمدة الجدول.
 */
export async function insertRecords(tableName, rows) {
  try {
    const c = await getClient();
    if (!c) return { error: NOT_CONFIGURED };
    if (!ALLOWED_TABLES.includes(tableName)) return { error: new Error('جدول غير مسموح.') };
    if (!Array.isArray(rows) || !rows.length) return { error: new Error('لا توجد سجلات للإضافة.') };
    if (rows.length > 200) return { error: new Error('الحد الأقصى 200 سجل في المرة الواحدة.') };
    const { data } = await c.auth.getSession();
    if (!data?.session) return { error: new Error('سجّل الدخول أولاً من صفحة «الرئيسية والحساب».') };
    const { error } = await c.from(tableName).insert(rows);
    return { error: error || null };
  } catch (e) {
    return { error: e };
  }
}

/** يعيد عميل Supabase (أو null إن لم يُدخل المفتاح) للاستخدام في الميزات الإضافية. */
export async function getDb() {
  try {
    return await getClient();
  } catch {
    return null;
  }
}

/**
 * يستخرج رسالة عربية مفهومة من خطأ استدعاء دالة mizan-ai.
 * supabase-js يُرجع رسالة عامة عند أي حالة غير 2xx، فنقرأ نص الاستجابة (مثل 429 عند بلوغ الحد اليومي).
 */
export async function aiErrorMessage(error, data) {
  try {
    const res = error?.context;
    if (res && typeof res.json === 'function') {
      const body = await res.json();
      if (body?.error) return body.error;
    }
  } catch {}
  return data?.error || error?.message || 'لا توجد إجابة';
}
