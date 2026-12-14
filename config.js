const APP_CONFIG = {
  // 1. Database siêu tốc (Supabase Singapore)
  SUPABASE_URL: 'https://jlxxukefckwuexuvzdyp.supabase.co',
  SUPABASE_KEY: 'sb_publishable_GXQW5cQ6BP0MKtkPZDTKhw_E_yeR7wK',

  // 2. Cổng AI (giữ nguyên Google Apps Script để giấu kín GEMINI_API_KEY)
  API_URL: 'https://script.google.com/macros/s/AKfycbyqKUFZhknFZrYYobtarRGZlyDp_LcUT2b6GvMfwt6jPqeElF62IRHCIXdpWqnkjo_T/exec',

  // 3. Tự khóa yêu cầu nhập PIN nếu ẩn app quá 3 phút
  LOCK_TIMEOUT_MINUTES: 3
};
