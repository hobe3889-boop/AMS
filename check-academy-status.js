// فحص حالة الأكاديمية عند تحميل أي صفحة
(async function checkAcademyStatusOnLoad() {
  try {
    const academyId = localStorage.getItem('current_academy_id');
    
    if (!academyId) return; // لا توجد أكاديمية محفوظة
    
    // التحقق من حالة الأكاديمية
    const supabaseUrl = 'https://nhzbnzcdsebepsmrtona.supabase.co';
    const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5oemJuemNkc2ViZXBzbXJ0b25hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM2NjU4MTEsImV4cCI6MjA3OTI0MTgxMX0.wNSf49MpQjCCopByd3zCz4-TJ2EGGABc3-ICEsAPaFo';
    
    const client = window.supabase?.createClient(supabaseUrl, supabaseKey);
    
    if (!client) return;
    
    const { data: status, error } = await client
      .from('academy_status')
      .select('is_locked, lock_reason')
      .eq('academy_id', academyId)
      .maybeSingle();
    
    if (status && status.is_locked) {
      // الأكاديمية مقفولة - حذف البيانات وأرجعه للتسجيل
      console.warn('[LOCK-CHECK] Academy is locked, clearing session');
      localStorage.clear();
      sessionStorage.clear();
      
      alert(`الأكاديمية مقفولة حالياً.\nالسبب: ${status.lock_reason || 'لم يتم تحديد السبب'}`);
      
      // أرجع للتسجيل
      window.location.href = 'index.html';
    }
  } catch (error) {
    console.error('[LOCK-CHECK] Error checking academy status:', error);
  }
})();
