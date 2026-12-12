/**
 * جلب سجلات الموسوعة القانونية من مخطط "ميزان"
 * @param {string} tableName اسم الجدول داخل مخطط ميزان (الافتراضي: 'قوانين')
 */
export async function fetchLegalRecords(tableName = 'قوانين') {
  if (!supabase) {
    return {
      data: [],
      error: new Error('إعدادات Supabase العامة غير مكتملة.'),
    };
  }

  const allowedTables = [
    'قوانين',
    'تعديلات_قانونية',
    'قرارات_المحكمة',
    'مقالات_قانونية',
    'مصادر_قانونية',
  ];

  const targetTable = allowedTables.includes(tableName) ? tableName : 'قوانين';

  const { data, error } = await supabase
    .from(targetTable)
    .select('*')
    .order('id', { ascending: false });

  return { data: Array.isArray(data) ? data : [], error };
}

