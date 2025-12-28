// ============================================================================
// TREASURY TAB - Treasury management and transactions
// ============================================================================

let treasuryData = null;
let treasuryTransactions = [];
// Make treasuryTransactions available globally for badge updates
window.treasuryTransactions = window.treasuryTransactions || [];

/**
 * Load treasury data
 */
async function loadTreasuryTab() {
  try {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    if (!academyId) {
      console.error('❌ Academy ID not set');
      return;
    }

    // Load treasury balance - use limit(1) to handle duplicate entries
    // Force fresh load by not using cache for treasury data
    const { data: treasuryList, error: treasuryError } = await window.supabaseClient
      .from('treasury')
      .select('*')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })
      .limit(1);

    // Get first treasury if exists
    const treasury = treasuryList && treasuryList.length > 0 ? treasuryList[0] : null;
    if (treasuryError) {
      console.error('❌ Treasury error:', treasuryError);
      // Don't show error if it's just "not found"
      if (treasuryError.code !== 'PGRST116') {
        showStatus('خطأ في تحميل بيانات الخزينة', 'error');
      }
    }

    // If treasury doesn't exist, create it
    if (!treasury || treasuryError?.code === 'PGRST116') {
      const { data: newTreasury, error: createError } = await window.supabaseClient
        .from('treasury')
        .insert([{
          academy_id: academyId,
          balance: 0,
          total_deposited: 0,
          total_withdrawn: 0
        }])
        .select()
        .maybeSingle();

      if (createError) {
        console.error('❌ Create treasury error:', createError);
        // If creation fails due to RLS, try to use trigger or show helpful message
        if (createError.code === '42501') {
          showStatus('⚠️ لا توجد صلاحيات لإنشاء الخزينة. يرجى تطبيق ملف SQL أولاً', 'warning');
          // Set default empty treasury data
          treasuryData = {
            id: null,
            academy_id: academyId,
            balance: 0,
            total_deposited: 0,
            total_withdrawn: 0
          };
        } else {
          showStatus('خطأ في إنشاء الخزينة: ' + createError.message, 'error');
          return;
        }
      } else if (newTreasury) {
        treasuryData = newTreasury;
      } else {
        // Fallback: set empty data
        treasuryData = {
          id: null,
          academy_id: academyId,
          balance: 0,
          total_deposited: 0,
          total_withdrawn: 0
        };
      }
    } else {
      treasuryData = treasury;
    }

    // Update UI
    updateTreasuryBalance();

    // Load transactions
    await loadTreasuryTransactions();

    // تحديث البادج
    updateTreasuryWithdrawalBadge();
    
    // استعادة حالة الإخفاء من localStorage
    const isTreasuryTableHidden = localStorage.getItem('treasuryTransactionsVisible') === 'false';
    const treasuryContent = document.getElementById('treasuryContent');
    const toggleBtn = document.getElementById('toggleTreasuryTableBtn');
    
    if (treasuryContent && toggleBtn) {
      if (isTreasuryTableHidden) {
        treasuryContent.classList.add('treasury-transactions-hidden');
        toggleBtn.innerHTML = '<i class="fas fa-eye"></i> <span>إظهار السجل</span>';
      } else {
        treasuryContent.classList.remove('treasury-transactions-hidden');
        toggleBtn.innerHTML = '<i class="fas fa-eye-slash"></i> <span>إخفاء السجل</span>';
      }
    }
  } catch (error) {
    console.error('❌ Error loading treasury:', error);
    showStatus('خطأ في تحميل بيانات الخزينة', 'error');
  }
}

/**
 * Update treasury balance display
 */
function updateTreasuryBalance() {
  if (!treasuryData) return;

  const balanceEl = document.getElementById('treasuryBalance');
  const depositedEl = document.getElementById('treasuryTotalDeposited');
  const withdrawnEl = document.getElementById('treasuryTotalWithdrawn');

  if (balanceEl) {
    balanceEl.textContent = formatCurrency(treasuryData.balance || 0);
  }
  if (depositedEl) {
    depositedEl.textContent = formatCurrency(treasuryData.total_deposited || 0);
  }
  if (withdrawnEl) {
    withdrawnEl.textContent = formatCurrency(treasuryData.total_withdrawn || 0);
  }
}

/**
 * Load treasury transactions
 */
async function loadTreasuryTransactions() {
  try {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    if (!academyId) return;

    const container = document.getElementById('treasuryTransactionsContainer');
    if (!container) return;

    container.innerHTML = '<div class="loading"><div class="loading-spinner"></div><p>جاري تحميل سجل المعاملات...</p></div>';

    // Force fresh load without cache
    const { data: transactions, error } = await window.supabaseClient
      .from('treasury_transactions')
      .select('*')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    treasuryTransactions = transactions || [];
    window.treasuryTransactions = treasuryTransactions; // Update global variable
    treasuryTransactions.forEach(t => {
    });
    
    // تحديث عدد السحوبات في البادج
    updateTreasuryWithdrawalBadge();
    
    renderTreasuryTransactions();
    
    // Set up real-time listener for treasury_transactions
    setupTreasuryRealtimeListener(academyId);
  } catch (error) {
    console.error('❌ Error loading transactions:', error);
    const container = document.getElementById('treasuryTransactionsContainer');
    if (container) {
      container.innerHTML = `<p style="text-align: center; color: var(--danger); padding: 20px;">خطأ في تحميل سجل المعاملات: ${error.message}</p>`;
    }
  }
}

/**
 * Set up real-time listener for treasury transactions
 */
function setupTreasuryRealtimeListener(academyId) {
  try {
    if (!window.supabaseClient) return;
    
    // لا تعطل التطبيق إذا فشل Real-time
    // Real-time هي ميزة إضافية وليست حتمية
    
    // Unsubscribe from old subscription if exists
    if (window.treasuryRealtimeSubscription) {
      try {
        window.treasuryRealtimeSubscription.unsubscribe();
      } catch (e) {
        console.warn('⚠️ Could not unsubscribe from old subscription');
      }
    }
    
    // Subscribe to treasury_transactions changes
    try {
      const subscription = window.supabaseClient
        .channel(`treasury_${academyId}`)
        .on('postgres_changes', 
          { 
            event: '*', 
            schema: 'public', 
            table: 'treasury_transactions',
            filter: `academy_id=eq.${academyId}`
          }, 
          (payload) => {
            console.log('🔄 Treasury update received:', payload);
            // Reload treasury data
            if (treasuryData) {
              loadTreasuryTab();
            }
          }
        )
        .subscribe((status, error) => {
          if (status === 'SUBSCRIBED') {
            console.log('✅ Real-time subscription active');
          } else if (status === 'CLOSED') {
            console.log('⚠️ Real-time subscription closed');
          } else if (status === 'CHANNEL_ERROR') {
            console.warn('⚠️ Real-time channel error - this is optional');
          }
        });
      
      // Store subscription reference
      window.treasuryRealtimeSubscription = subscription;
    } catch (subscriptionError) {
      console.warn('⚠️ Real-time subscription not available (not critical):', subscriptionError.message);
      // لا نرمي الخطأ - Real-time ليست حتمية
    }
  } catch (error) {
    console.warn('⚠️ Real-time listener setup failed (non-critical):', error.message);
    // لا نرمي الخطأ - التطبيق يعمل بدونها
  }
}

/**
 * Render treasury transactions
 */
function renderTreasuryTransactions(filter = '') {
  const container = document.getElementById('treasuryTransactionsContainer');
  if (!container) return;

  let filteredTransactions = treasuryTransactions;

  if (filter) {
    filteredTransactions = treasuryTransactions.filter(t => t.transaction_type === filter);
  }

  if (filteredTransactions.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
        <i class="fas fa-inbox" style="font-size: 3rem; margin-bottom: 15px; display: block; opacity: 0.5;"></i>
        <p>لا توجد معاملات</p>
      </div>
    `;
    return;
  }

  let html = `
    <div class="table-responsive">
      <table class="attendance-table" style="min-width: 700px;">
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>النوع</th>
            <th>المبلغ</th>
            <th>الوصف</th>
            <th>المسؤول</th>
            <th>الحالة</th>
          </tr>
        </thead>
        <tbody>
  `;

  filteredTransactions.forEach(transaction => {
    const date = new Date(transaction.created_at).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const typeClass = transaction.transaction_type === 'deposit' ? 'success' : 'danger';
    const typeIcon = transaction.transaction_type === 'deposit' ? 'fa-arrow-down' : 'fa-arrow-up';
    const typeText = transaction.transaction_type === 'deposit' ? 'إيداع' : 'سحب';

    // حدد من قام بالعملية الأخيرة
    let responsiblePerson = transaction.created_by || 'السكرتير';
    
    // فقط للسحوبات: إذا كانت معتمدة أو مرفوضة من المدير، اعرض بيانات المدير
    if (transaction.transaction_type === 'withdrawal') {
      if (transaction.status === 'completed' && transaction.approved_by) {
        responsiblePerson = transaction.approved_by || 'المدير';
      } else if (transaction.status === 'rejected' && transaction.approved_by) {
        responsiblePerson = transaction.approved_by || 'المدير';
      }
    }
    // الإيداعات دائماً تعرض اسم السكرتاري الأصلي

    // حدد نص وألوان الحالة
    let statusText = '';
    let statusColor = '';
    
    // الإيداعات دائماً مكتملة فوراً
    if (transaction.transaction_type === 'deposit') {
      statusText = '✅ مكتملة';
      statusColor = 'var(--success)';
    } else if (transaction.status === 'completed') {
      statusText = '✅ مكتملة';
      statusColor = 'var(--success)';
    } else if (transaction.status === 'pending') {
      statusText = '⏳ قيد الانتظار';
      statusColor = 'var(--warning)';
    } else if (transaction.status === 'rejected') {
      statusText = '❌ مرفوضة';
      statusColor = 'var(--danger)';
    }

    html += `
      <tr>
        <td data-label="التاريخ">${date}</td>
        <td data-label="النوع">
          <span class="status-badge ${typeClass}">
            <i class="fas ${typeIcon}"></i> ${typeText}
          </span>
        </td>
        <td data-label="المبلغ" style="font-weight: 700; color: ${transaction.transaction_type === 'deposit' ? 'var(--success)' : 'var(--danger)'};">
          ${transaction.transaction_type === 'deposit' ? '+' : '-'}${formatCurrency(transaction.amount)}
        </td>
        <td data-label="الوصف">${transaction.description || '-'}</td>
        <td data-label="المسؤول">${responsiblePerson}</td>
        <td data-label="الحالة" style="color: ${statusColor}; font-weight: 600;">${statusText}</td>
      </tr>
    `;
  });

  html += `
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = html;
  
  // تحديث البادج عند عرض المعاملات
  updateTreasuryWithdrawalBadge();
}

/**
 * Filter treasury transactions
 */
function filterTreasuryTransactions() {
  const filter = document.getElementById('treasuryFilter')?.value || '';
  renderTreasuryTransactions(filter);
}

/**
 * Export treasury to Excel
 */
async function exportTreasuryExcel() {
  try {
    if (!window.XLSX) {
      showStatus('مكتبة Excel غير محملة', 'error');
      return;
    }

    const data = treasuryTransactions.map(t => ({
      'التاريخ': new Date(t.created_at).toLocaleDateString('ar-EG'),
      'النوع': t.transaction_type === 'deposit' ? 'إيداع' : 'سحب',
      'المبلغ': t.amount,
      'الوصف': t.description || '',
      'المسؤول': t.created_by ? 'المدير' : 'نظام'
    }));

    const ws = window.XLSX.utils.json_to_sheet(data);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'سجل المعاملات');

    const fileName = `خزينة_${new Date().toISOString().split('T')[0]}.xlsx`;
    window.XLSX.writeFile(wb, fileName);

    showStatus('✅ تم تصدير البيانات بنجاح', 'success');
  } catch (error) {
    console.error('❌ Export error:', error);
    showStatus('خطأ في تصدير البيانات', 'error');
  }
}

// Register the treasury refresh callback with the TabRefreshManager
if (window.tabRefreshManager) {
  window.tabRefreshManager.onRefresh('treasury', async function() {
    await loadTreasuryTab();
  });
}

// Auto-load when tab is switched - use event-based approach
if (!window._switchTabHandlers) {
  window._switchTabHandlers = [];
}

window._switchTabHandlers.push(function(tabName) {
  if (tabName === 'treasury') {
    loadTreasuryTab();
  }
});

// Debug function to check treasury status
window.debugTreasury = async function() {
  const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
  if (!academyId) {
    console.error('❌ No academy ID');
    return;
  }
  // Check treasury
  const { data: treasury } = await window.supabaseClient
    .from('treasury')
    .select('*')
    .eq('academy_id', academyId);
  // Check treasury transactions
  const { data: transactions } = await window.supabaseClient
    .from('treasury_transactions')
    .select('*')
    .eq('academy_id', academyId);
  // Check payments with 'paid' status
  const { data: payments } = await window.supabaseClient
    .from('payments')
    .select('*')
    .eq('academy_id', academyId)
    .eq('status', 'paid');
};

/**
 * تحديث عدد السحوبات في البادج بجانب تاب الخزينة
 */
function updateTreasuryWithdrawalBadge() {
  try {
    const badge = document.getElementById('treasuryWithdrawalCount');
    if (!badge) return;
    
    // استخدام treasuryTransactions من المتغير المحلي أو window
    // تحديث المتغير المحلي من window إذا كان متاحاً
    if (window.treasuryTransactions && window.treasuryTransactions.length > 0) {
      treasuryTransactions = window.treasuryTransactions;
    }
    
    const transactions = treasuryTransactions || window.treasuryTransactions || [];
    if (!transactions || transactions.length === 0) {
      badge.textContent = '0';
      badge.style.display = 'none';
      return;
    }
    
    // عد السحوبات (withdrawal)
    const withdrawalCount = transactions.filter(t => t.transaction_type === 'withdrawal').length;
    
    // تحديث البادج برقم السحوبات
    badge.textContent = withdrawalCount;
    
    // إزالة أي animation
    badge.style.animation = 'none';
    badge.style.transition = 'none';
    
    // إظهار/إخفاء البادج حسب العدد
    if (withdrawalCount > 0) {
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
    
    // تغيير اللون حسب عدد السحوبات
    if (withdrawalCount > 10) {
      badge.style.background = '#ef4444'; // أحمر فاقع للعدد الكبير
      badge.style.fontWeight = 'bold';
    } else if (withdrawalCount > 5) {
      badge.style.background = '#f97316'; // برتقالي للعدد المتوسط
      badge.style.fontWeight = '600';
    } else if (withdrawalCount > 0) {
      badge.style.background = '#10b981'; // أخضر للعدد الصغير
      badge.style.fontWeight = '500';
    } else {
      badge.style.background = '#6b7280'; // رمادي عندما لا توجد سحوبات
    }
  } catch (error) {
    console.error('❌ Error updating treasury badge:', error);
  }
}

/**
 * تبديل ظهور وإخفاء جدول المعاملات
 */
function toggleTreasuryTransactionsTable() {
  try {
    const treasuryContent = document.getElementById('treasuryContent');
    const btn = document.getElementById('toggleTreasuryTableBtn');
    
    if (!treasuryContent || !btn) {
      console.error('❌ Elements not found');
      return;
    }
    
    const isHidden = treasuryContent.classList.toggle('treasury-transactions-hidden');
    
    // تحديث نص الزر والأيقونة
    if (isHidden) {
      btn.innerHTML = '<i class="fas fa-eye"></i> <span>إظهار السجل</span>';
    } else {
      btn.innerHTML = '<i class="fas fa-eye-slash"></i> <span>إخفاء السجل</span>';
    }
    
    // حفظ الحالة في localStorage
    localStorage.setItem('treasuryTransactionsVisible', !isHidden);
  } catch (error) {
    console.error('❌ Error toggling treasury transactions table:', error);
  }
}

/**
 * عرض نمودج إضافة إيداع أو سحب
 */
function showTreasuryModal(type) {
  try {
    const modal = document.getElementById('treasuryModal');
    const typeInput = document.getElementById('transactionType');
    const titleEl = document.getElementById('treasuryModalTitle');
    const btnEl = document.getElementById('treasurySaveBtn');
    const dateInput = document.getElementById('transactionDate');

    if (!modal || !typeInput) {
      console.error('❌ Modal elements not found');
      return;
    }

    // تعيين النوع والعنوان
    typeInput.value = type;
    
    if (type === 'deposit') {
      titleEl.textContent = '➕ إضافة إيداع إلى الخزينة';
      btnEl.innerHTML = '<i class="fas fa-plus-circle"></i> إضافة إيداع';
      btnEl.style.background = 'var(--success)';
    } else {
      titleEl.textContent = '➖ إضافة سحب من الخزينة';
      btnEl.innerHTML = '<i class="fas fa-minus-circle"></i> إضافة سحب';
      btnEl.style.background = 'var(--danger)';
    }

    // تعيين التاريخ الحالي
    const today = new Date().toISOString().split('T')[0];
    if (dateInput) {
      dateInput.value = today;
    }

    // إظهار النمودج
    modal.style.display = 'flex';
  } catch (error) {
    console.error('❌ Error showing treasury modal:', error);
    showStatus('خطأ في فتح النمودج', 'error');
  }
}

/**
 * حفظ معاملة جديدة (إيداع أو سحب)
 */
async function saveTreasuryTransaction(event) {
  event.preventDefault();

  try {
    const type = document.getElementById('transactionType').value;
    const amount = parseFloat(document.getElementById('transactionAmount').value);
    const description = document.getElementById('transactionDescription').value;
    const method = document.getElementById('transactionMethod')?.value || 'cash';
    const date = document.getElementById('transactionDate').value;

    if (!type || !amount || amount <= 0) {
      showStatus('⚠️ يرجى إدخال جميع البيانات المطلوبة', 'warning');
      return;
    }

    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    if (!academyId) {
      showStatus('❌ لم يتم تعيين الأكاديمية', 'error');
      return;
    }

    showStatus('💾 جاري حفظ المعاملة...', 'info');

    // احصل على المستخدم الحالي
    const { data: { user }, error: userError } = await window.supabaseClient.auth.getUser();
    if (userError || !user) {
      showStatus('❌ خطأ في الحصول على بيانات المستخدم', 'error');
      return;
    }

    // احصل على اسم السكرتاري الحالي من الصفحة
    const secretaryName = document.getElementById('userName')?.textContent || 'السكرتير';

    // Prepare transaction data
    const transactionData = {
      academy_id: academyId,
      transaction_type: type,
      amount: amount,
      description: description || `${type === 'deposit' ? 'إيداع' : 'سحب'}`,
      method: method,
      created_at: new Date(date).toISOString(),
      created_by_user_id: user.id,
      created_by: secretaryName,
      // السحب يبقى pending حتى الموافقة من المدير، الإيداعات completed فوراً
      status: type === 'withdrawal' ? 'pending' : 'completed'
    };

    // Insert transaction
    const { data: transaction, error: transactionError } = await window.supabaseClient
      .from('treasury_transactions')
      .insert([transactionData])
      .select();

    if (transactionError) {
      console.error('❌ Insert error:', transactionError);
      throw transactionError;
    }

    // تحديث الرصيد في جدول الخزينة - فقط للإيداعات (السحب ينتظر الموافقة)
    if (treasuryData && treasuryData.id && type === 'deposit') {
      let newBalance = treasuryData.balance || 0;
      let newDeposited = treasuryData.total_deposited || 0;
      let newWithdrawn = treasuryData.total_withdrawn || 0;

      if (type === 'deposit') {
        newBalance += amount;
        newDeposited += amount;
      } else {
        newBalance -= amount;
        newWithdrawn += amount;
      }

      const { error: updateError } = await window.supabaseClient
        .from('treasury')
        .update({
          balance: newBalance,
          total_deposited: newDeposited,
          total_withdrawn: newWithdrawn
        })
        .eq('id', treasuryData.id);

      if (updateError) {
        console.warn('⚠️ Could not update treasury balance manually (triggers will handle it):', updateError);
        // هذا ليس خطأ حرج - قد تكون الـ triggers تتعامل معه
      }
    }

    // تحديث واجهة المستخدم
    await loadTreasuryTab();
    closeModal('treasuryModal');
    
    const typeText = type === 'deposit' ? 'إيداع' : 'سحب';
    if (type === 'withdrawal') {
      showStatus(`✅ تم إرسال طلب ${typeText} بنجاح - في انتظار الموافقة من المدير`, 'success');
    } else {
      showStatus(`✅ تم إضافة ${typeText} بنجاح`, 'success');
    }
  } catch (error) {
    console.error('❌ Error saving transaction:', error);
    showStatus('❌ خطأ في حفظ المعاملة: ' + error.message, 'error');
  }
}

/**
 * طباعة السجل
 */
function printTreasury() {
  try {
    const container = document.getElementById('treasuryTransactionsContainer');
    if (!container) {
      showStatus('❌ لم يتم العثور على السجل', 'error');
      return;
    }

    const printWindow = window.open('', '', 'height=600,width=900');
    
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>سجل الخزينة</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; direction: rtl; }
          h1 { text-align: center; color: #333; margin-bottom: 30px; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { padding: 12px; border: 1px solid #ddd; text-align: right; }
          th { background-color: #f5f5f5; font-weight: bold; }
          tr:nth-child(even) { background-color: #f9f9f9; }
          .summary { margin-top: 30px; padding: 20px; background: #f0f0f0; border-radius: 5px; }
          .summary-item { margin: 10px 0; }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h1>📊 سجل معاملات الخزينة</h1>
        <p style="text-align: center; color: #666;">
          التاريخ: ${new Date().toLocaleDateString('ar-EG')}<br>
          الوقت: ${new Date().toLocaleTimeString('ar-EG')}
        </p>
        ${container.innerHTML}
        <div class="summary">
          <h3>ملخص المعاملات</h3>
          <div class="summary-item"><strong>إجمالي الإيداعات:</strong> ${document.getElementById('treasuryTotalDeposited').textContent}</div>
          <div class="summary-item"><strong>إجمالي السحوبات:</strong> ${document.getElementById('treasuryTotalWithdrawn').textContent}</div>
          <div class="summary-item"><strong>الرصيد الحالي:</strong> ${document.getElementById('treasuryBalance').textContent}</div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    
    setTimeout(() => {
      printWindow.print();
    }, 250);

    showStatus('✅ تم فتح نافذة الطباعة', 'success');
  } catch (error) {
    console.error('❌ Print error:', error);
    showStatus('❌ خطأ في الطباعة', 'error');
  }
}

/**
 * عرض الرسم البياني للمعاملات
 */
function showTreasuryChart() {
  try {
    const container = document.getElementById('treasuryChartContainer');
    if (!container) {
      showStatus('❌ لم يتم العثور على الرسم البياني', 'error');
      return;
    }

    container.style.display = 'block';

    // تحضير البيانات
    const deposits = treasuryTransactions
      .filter(t => t.transaction_type === 'deposit')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    const withdrawals = treasuryTransactions
      .filter(t => t.transaction_type === 'withdrawal')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    // تجميع البيانات حسب التاريخ
    const chartDataByDate = {};
    treasuryTransactions.forEach(transaction => {
      const date = new Date(transaction.created_at).toLocaleDateString('ar-EG');
      if (!chartDataByDate[date]) {
        chartDataByDate[date] = { deposits: 0, withdrawals: 0 };
      }
      if (transaction.transaction_type === 'deposit') {
        chartDataByDate[date].deposits += transaction.amount || 0;
      } else {
        chartDataByDate[date].withdrawals += transaction.amount || 0;
      }
    });

    const dates = Object.keys(chartDataByDate).sort();
    const depositsByDate = dates.map(date => chartDataByDate[date].deposits);
    const withdrawalsByDate = dates.map(date => chartDataByDate[date].withdrawals);

    // حذف الرسم البياني القديم إذا كان موجوداً
    if (window.treasuryChartInstance) {
      window.treasuryChartInstance.destroy();
    }

    const ctx = document.getElementById('treasuryChart');
    if (!ctx) {
      console.error('❌ Canvas element not found');
      return;
    }

    window.treasuryChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: dates,
        datasets: [
          {
            label: 'الإيداعات (ج.م)',
            data: depositsByDate,
            backgroundColor: 'rgba(16, 185, 129, 0.6)',
            borderColor: 'rgba(16, 185, 129, 1)',
            borderWidth: 2,
            borderRadius: 5
          },
          {
            label: 'السحوبات (ج.م)',
            data: withdrawalsByDate,
            backgroundColor: 'rgba(239, 68, 68, 0.6)',
            borderColor: 'rgba(239, 68, 68, 1)',
            borderWidth: 2,
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: {
              color: 'rgba(255, 255, 255, 0.7)',
              font: { size: 12, weight: 'bold' }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: {
              color: 'rgba(255, 255, 255, 0.1)'
            },
            ticks: {
              color: 'rgba(255, 255, 255, 0.7)'
            }
          },
          x: {
            grid: {
              color: 'rgba(255, 255, 255, 0.1)'
            },
            ticks: {
              color: 'rgba(255, 255, 255, 0.7)'
            }
          }
        }
      }
    });

    // التمرير إلى الرسم البياني
    container.scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
    console.error('❌ Chart error:', error);
    showStatus('❌ خطأ في عرض الرسم البياني', 'error');
  }
}

/**
 * إغلاق الرسم البياني
 */
function closeTreasuryChart() {
  try {
    const container = document.getElementById('treasuryChartContainer');
    if (container) {
      container.style.display = 'none';
    }
    if (window.treasuryChartInstance) {
      window.treasuryChartInstance.destroy();
      window.treasuryChartInstance = null;
    }
  } catch (error) {
    console.error('❌ Error closing chart:', error);
  }
}

/**
 * تحسين تصفية المعاملات مع البحث والتاريخ
 */
function filterTreasuryTransactions() {
  try {
    const typeFilter = document.getElementById('treasuryFilter')?.value || '';
    const dateFilter = document.getElementById('treasuryDateFilter')?.value || '';
    const searchFilter = document.getElementById('treasurySearch')?.value.toLowerCase() || '';

    let filtered = treasuryTransactions;

    // فلترة حسب النوع
    if (typeFilter) {
      filtered = filtered.filter(t => t.transaction_type === typeFilter);
    }

    // فلترة حسب التاريخ
    if (dateFilter) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const monthAgo = new Date(now.getFullYear(), now.getMonth(), 1);

      filtered = filtered.filter(t => {
        const transactionDate = new Date(t.created_at);
        const transactionDay = new Date(transactionDate.getFullYear(), transactionDate.getMonth(), transactionDate.getDate());

        if (dateFilter === 'today') {
          return transactionDay.getTime() === today.getTime();
        } else if (dateFilter === 'week') {
          return transactionDate >= weekAgo;
        } else if (dateFilter === 'month') {
          return transactionDate >= monthAgo;
        }
        return true;
      });
    }

    // فلترة حسب البحث
    if (searchFilter) {
      filtered = filtered.filter(t => {
        const description = (t.description || '').toLowerCase();
        const method = (t.method || '').toLowerCase();
        return description.includes(searchFilter) || method.includes(searchFilter);
      });
    }

    // عرض النتائج
    const container = document.getElementById('treasuryTransactionsContainer');
    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
          <i class="fas fa-inbox" style="font-size: 3rem; margin-bottom: 15px; display: block; opacity: 0.5;"></i>
          <p>لا توجد معاملات تطابق البحث</p>
        </div>
      `;
      return;
    }

    renderFilteredTransactions(filtered);
  } catch (error) {
    console.error('❌ Filter error:', error);
  }
}

/**
 * عرض المعاملات المصفاة
 */
function renderFilteredTransactions(transactions) {
  const container = document.getElementById('treasuryTransactionsContainer');
  if (!container) return;

  let html = `
    <div class="table-responsive">
      <table class="attendance-table" style="min-width: 600px;">
        <thead>
          <tr>
            <th>التاريخ</th>
            <th>النوع</th>
            <th>المبلغ</th>
            <th>الطريقة</th>
            <th>الوصف</th>
            <th>الإجراءات</th>
          </tr>
        </thead>
        <tbody>
  `;

  transactions.forEach((transaction, index) => {
    const date = new Date(transaction.created_at).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const typeClass = transaction.transaction_type === 'deposit' ? 'success' : 'danger';
    const typeIcon = transaction.transaction_type === 'deposit' ? 'fa-arrow-down' : 'fa-arrow-up';
    const typeText = transaction.transaction_type === 'deposit' ? 'إيداع' : 'سحب';

    html += `
      <tr>
        <td data-label="التاريخ">${date}</td>
        <td data-label="النوع">
          <span class="status-badge ${typeClass}">
            <i class="fas ${typeIcon}"></i> ${typeText}
          </span>
        </td>
        <td data-label="المبلغ" style="font-weight: 700; color: ${transaction.transaction_type === 'deposit' ? 'var(--success)' : 'var(--danger)'};">
          ${transaction.transaction_type === 'deposit' ? '+' : '-'}${formatCurrency(transaction.amount)}
        </td>
        <td data-label="الطريقة">${transaction.method === 'cash' ? '💵' : transaction.method === 'bank' ? '🏦' : transaction.method === 'check' ? '📝' : '🔄'} ${getMethodText(transaction.method)}</td>
        <td data-label="الوصف">${transaction.description || '-'}</td>
        <td data-label="الإجراءات" style="text-align: center;">
          <button onclick="deleteTreasuryTransaction('${transaction.id}')" class="btn btn-danger" style="padding: 6px 10px; font-size: 0.85rem; background: var(--danger); color: white; border: none; border-radius: 4px; cursor: pointer;">
            <i class="fas fa-trash-alt"></i>
          </button>
        </td>
      </tr>
    `;
  });

  html += `
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = html;
}

/**
 * الحصول على نص طريقة الدفع
 */
function getMethodText(method) {
  const methods = {
    cash: 'نقداً',
    bank: 'تحويل بنكي',
    check: 'شيك',
    other: 'آخر'
  };
  return methods[method] || method;
}

/**
 * حذف معاملة
 */
async function deleteTreasuryTransaction(transactionId) {
  try {
    if (!confirm('هل تريد حذف هذه المعاملة؟')) {
      return;
    }

    showStatus('💾 جاري الحذف...', 'info');

    const { error } = await window.supabaseClient
      .from('treasury_transactions')
      .delete()
      .eq('id', transactionId);

    if (error) throw error;

    // إعادة تحميل البيانات
    await loadTreasuryTab();
    showStatus('✅ تم حذف المعاملة بنجاح', 'success');
  } catch (error) {
    console.error('❌ Error deleting transaction:', error);
    showStatus('❌ خطأ في الحذف: ' + error.message, 'error');
  }
}


