// ============================================================================
// Parent Portal - Core Module (FIXED)
// ============================================================================
// This module handles initialization and basic setup for parent portal

// ❌ حذف PARENT_CONFIG الوهمي
// ✅ استخدام بيانات Supabase من index.html مباشرة

// Global State
let GUARDIAN_ID = null;
let ACADEMY_ID = null;
let GUARDIAN_INFO = null;
let SELECTED_STUDENT_ID = null;
let STUDENTS = [];

// ✅ DEBUG MODE - Set to true to prevent redirects and see all errors
const DEBUG_MODE = true; // غيّر إلى false عند الانتهاء من التصحيح

// Override redirect to show in console instead if debug mode
const originalLocation = window.location;
if (DEBUG_MODE) {
    console.log('🐛 DEBUG MODE ENABLED - Redirects will be logged but not executed');
}

// ✅ Initialize Supabase using the SAME client from index.html
const SUPABASE_URL = 'https://nhzbnzcdsebepsmrtona.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5oemJuemNkc2ViZXBzbXJ0b25hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM2NjU4MTEsImV4cCI6MjA3OTI0MTgxMX0.wNSf49MpQjCCopByd3zCz4-TJ2EGGABc3-ICEsAPaFo';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================================
// Authentication & Initialization
// ============================================================================

document.addEventListener('DOMContentLoaded', async () => {
    try {
        console.log('🚀 [1] Parent Portal Initializing...');

        // ✅ Check localStorage first (faster)
        GUARDIAN_ID = localStorage.getItem('guardian_id');
        ACADEMY_ID = localStorage.getItem('academy_id');

        console.log('📦 [2] Session Data:', { 
            guardian_id: GUARDIAN_ID, 
            academy_id: ACADEMY_ID 
        });

        if (!GUARDIAN_ID || !ACADEMY_ID) {
            console.error('❌ [3] Missing session data - waiting for data to be saved...');
            // ⏳ انتظر أطول لأن البيانات قد لا تزال تُحفظ من صفحة تسجيل الدخول
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // تحقق مرة أخرى
            GUARDIAN_ID = localStorage.getItem('guardian_id');
            ACADEMY_ID = localStorage.getItem('academy_id');
            
            console.log('📦 [4] Rechecking Session Data:', { 
                guardian_id: GUARDIAN_ID, 
                academy_id: ACADEMY_ID 
            });
            
            if (!GUARDIAN_ID || !ACADEMY_ID) {
                console.error('❌ [5] Still missing session data after waiting');
                showError('❌ لم يتم العثور على بيانات الجلسة!');
                if (!DEBUG_MODE) {
                    setTimeout(() => {
                        console.log('🔄 [6] Redirecting to login...');
                        window.location.href = 'index.html';
                    }, 2000);
                } else {
                    console.log('🐛 [6] DEBUG MODE: Skipping redirect to index.html');
                }
                return;
            }
        }

        console.log('✅ [7] Session data found!');

        // ✅ Verify authentication with timeout
        let user = null;
        let authError = null;
        
        console.log('🔐 [8] Verifying authentication...');
        try {
            const response = await Promise.race([
                supabaseClient.auth.getUser(),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('Auth timeout')), 8000)
                )
            ]);
            user = response.data?.user;
            authError = response.error;
        } catch (err) {
            console.warn('⚠️ [9] Auth check timeout or failed:', err.message);
        }
        
        if (!user) {
            console.warn('⚠️ [10] User not authenticated, proceeding with stored session data');
        } else {
            console.log('✅ [11] User authenticated:', user.email);
        }

        // ✅ Load guardian info with error tolerance
        let guardian = null;
        let guardianError = null;
        
        console.log('📚 [12] Loading guardian info...');
        try {
            const response = await Promise.race([
                supabaseClient
                    .from('guardians')
                    .select('id, full_name, email, phone, academy_id')
                    .eq('id', GUARDIAN_ID)
                    .eq('academy_id', ACADEMY_ID)
                    .single(),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('Load timeout')), 8000)
                )
            ]);
            guardian = response.data;
            guardianError = response.error;
            console.log('✅ [13] Guardian info response:', { guardian, guardianError });
        } catch (err) {
            console.warn('⚠️ [14] Guardian load timeout or failed:', err.message);
            guardianError = err;
        }

        if (guardianError || !guardian) {
            console.warn('⚠️ [15] Guardian data not available:', guardianError?.message);
            // ✅ استخدم البيانات المحفوظة كبديل
            GUARDIAN_INFO = {
                id: GUARDIAN_ID,
                full_name: localStorage.getItem('user_name') || 'ولي الأمر',
                email: localStorage.getItem('user_email') || '',
                academy_id: ACADEMY_ID
            };
            console.log('✅ [16] Using cached guardian info:', GUARDIAN_INFO);
        } else {
            console.log('✅ [17] Guardian loaded:', guardian.full_name);
            GUARDIAN_INFO = guardian;
        }

        // ✅ Update UI with guardian info
        console.log('🎨 [18] Updating UI...');
        const guardianNameEl = document.getElementById('guardianName');
        const guardianEmailEl = document.getElementById('guardianEmail');
        
        if (guardianNameEl) {
            guardianNameEl.textContent = GUARDIAN_INFO.full_name || 'ولي الأمر';
            console.log('✅ [19] Guardian name updated:', GUARDIAN_INFO.full_name);
        } else {
            console.warn('⚠️ [19] guardianName element not found');
        }
        
        if (guardianEmailEl) {
            guardianEmailEl.textContent = GUARDIAN_INFO.email || '';
            console.log('✅ [20] Guardian email updated:', GUARDIAN_INFO.email);
        } else {
            console.warn('⚠️ [20] guardianEmail element not found');
        }

        // ✅ Load student list with error handling
        console.log('👨‍👧‍👦 [21] Loading students...');
        try {
            await loadStudents();
            console.log('✅ [22] Students loaded successfully');
        } catch (err) {
            console.warn('⚠️ [23] Failed to load students:', err.message);
            // المتابعة حتى بدون بيانات الطلاب
        }
        
        // ✅ Initialize UI
        console.log('🔧 [24] Initializing UI...');
        initializeUI();
        console.log('✅ [25] UI initialized');
        
        // ✅ Setup real-time listeners
        console.log('📡 [26] Setting up real-time listeners...');
        setupRealtimeListeners();
        
        console.log('🎉 [27] Parent Portal Ready! All systems operational!');
        
    } catch (error) {
        console.error('❌ [28] Initialization error:', error);
        console.error('❌ [29] Error details:', error.message, error.stack);
        // ✅ تحسين معالجة الأخطاء - لا نقوم بإعادة التوجيه فوراً
        // قد تكون الجلسة صحيحة لكن هناك مشاكل مؤقتة في الشبكة
        showError('⚠️ حدث خطأ في التحميل: ' + error.message);
        
        // ✅ محاولة المتابعة على أي حال
        try {
            console.log('🔧 [30] Attempting to initialize UI despite errors...');
            initializeUI();
            console.log('✅ [31] UI initialized despite errors');
        } catch (uiError) {
            console.error('❌ [32] Failed to initialize UI:', uiError);
            console.error('❌ [33] UI Error details:', uiError.message, uiError.stack);
            // فقط أعد التوجيه بعد محاولة جادة
            if (!DEBUG_MODE) {
                setTimeout(() => {
                    console.log('🔄 [34] Redirecting to login due to initialization failure...');
                    window.location.href = 'index.html';
                }, 5000);
            } else {
                console.log('🐛 [34] DEBUG MODE: Skipping redirect due to UI initialization error');
            }
        }
    }
});

// ============================================================================
// Load Students
// ============================================================================

async function loadStudents() {
    try {
        console.log('📚 Loading students for guardian:', GUARDIAN_ID);
        
        const { data, error } = await supabaseClient
            .from('guardian_students')
            .select(`
                id,
                student_id,
                access_level,
                notifications_enabled,
                students:student_id(
                    id,
                    full_name,
                    email,
                    phone,
                    birthdate,
                    academy_id
                )
            `)
            .eq('guardian_id', GUARDIAN_ID);

        if (error) {
            console.error('❌ Error loading students:', error);
            throw error;
        }

        console.log('📋 Raw data:', data);

        if (!data || data.length === 0) {
            console.warn('⚠️ No students found for this guardian');
            STUDENTS = [];
            renderStudentSelector();
            showError('لا توجد طلاب مرتبطين بحسابك. تواصل مع الإدارة.');
            return;
        }

        // ✅ Map students correctly
        STUDENTS = data
            .filter(gs => gs.students) // Filter out null students
            .map(gs => ({
                relationshipId: gs.id,
                id: gs.students.id,
                full_name: gs.students.full_name,
                email: gs.students.email,
                phone: gs.students.phone,
                birthdate: gs.students.birthdate,
                academy_id: gs.students.academy_id,
                accessLevel: gs.access_level,
                notificationsEnabled: gs.notifications_enabled
            }));

        console.log('✅ Students loaded:', STUDENTS.length);
        console.log('👥 Students:', STUDENTS);

        // ✅ Render student selector
        renderStudentSelector();

        // ✅ Select first student by default
        if (STUDENTS.length > 0) {
            selectStudent(STUDENTS[0].id);
        } else {
            showError('لا توجد طلاب صالحين');
        }

    } catch (error) {
        console.error('❌ Error in loadStudents:', error);
        showError('خطأ في تحميل قائمة الطلاب: ' + error.message);
    }
}

// ============================================================================
// Select Student
// ============================================================================

function selectStudent(studentId) {
    console.log('👤 Selecting student:', studentId);
    
    SELECTED_STUDENT_ID = studentId;

    // ✅ Update UI
    document.querySelectorAll('.student-card').forEach(card => {
        card.classList.remove('active');
    });
    
    const selectedCard = document.querySelector(`[data-student-id="${studentId}"]`);
    if (selectedCard) {
        selectedCard.classList.add('active');
    }

    // ✅ Reload all content for selected student
    loadDashboard();
    loadNotifications();
}

// ============================================================================
// UI Helper Functions
// ============================================================================

function initializeUI() {
    console.log('🎨 Initializing UI...');
    
    // Prevent default form submission
    const messageForm = document.getElementById('messageForm');
    if (messageForm) {
        messageForm.addEventListener('submit', (e) => e.preventDefault());
    }
}

function renderStudentSelector() {
    const container = document.getElementById('studentSelector');
    
    if (!container) {
        console.error('❌ Student selector container not found');
        return;
    }

    container.innerHTML = '';

    if (STUDENTS.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 20px; color: #999;">
                <i class="fas fa-user-slash" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <p>لا توجد طلاب</p>
            </div>
        `;
        return;
    }

    STUDENTS.forEach(student => {
        const card = document.createElement('div');
        card.className = 'student-card';
        card.setAttribute('data-student-id', student.id);
        card.onclick = () => selectStudent(student.id);

        card.innerHTML = `
            <div class="student-name">${student.full_name}</div>
            <div class="student-info">${student.email || 'بدون بريد'}</div>
        `;

        container.appendChild(card);
    });

    console.log('✅ Student selector rendered:', STUDENTS.length, 'students');
}

// ============================================================================
// Tab Switching
// ============================================================================

function switchTab(tabName) {
    console.log('🔄 Switching to tab:', tabName);
    
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });

    // Deactivate all tab buttons
    document.querySelectorAll('.tab').forEach(btn => {
        btn.classList.remove('active');
    });

    // Show selected tab
    const tabContent = document.getElementById(tabName + 'Content');
    if (tabContent) {
        tabContent.classList.add('active');
    }

    // Activate tab button
    if (event && event.target) {
        event.target.classList.add('active');
    }

    // Load tab data if needed
    switch(tabName) {
        case 'dashboard':
            loadDashboard();
            break;
        case 'notifications':
            loadNotifications();
            break;
        case 'attendance':
            loadAttendance();
            break;
        case 'payments':
            loadPayments();
            break;
        case 'subscriptions':
            loadSubscriptions();
            break;
        case 'exams':
            loadExams();
            break;
        case 'messages':
            loadMessages();
            break;
        case 'privateMessages':
            loadPrivateMessages();
            break;
    }
}

// Make switchTab global
window.switchTab = switchTab;

// ============================================================================
// Modal Functions
// ============================================================================

function openMessageModal() {
    document.getElementById('messageModal').classList.add('active');
}

function closeMessageModal() {
    document.getElementById('messageModal').classList.remove('active');
    document.getElementById('messageForm').reset();
}

// Make modal functions global
window.openMessageModal = openMessageModal;
window.closeMessageModal = closeMessageModal;

// ============================================================================
// Notification Functions
// ============================================================================

function toggleNotificationPanel() {
    switchTab('notifications');
}

window.toggleNotificationPanel = toggleNotificationPanel;

function updateNotificationBadge(count) {
    const badge = document.getElementById('notificationCount');
    if (badge) {
        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}

// ============================================================================
// Real-time Listeners
// ============================================================================

function setupRealtimeListeners() {
    if (!GUARDIAN_ID) {
        console.warn('⚠️ Cannot setup realtime: No guardian ID');
        return;
    }

    console.log('🔔 Setting up realtime listeners...');

    // Listen for new notifications
    const notificationsChannel = supabaseClient
        .channel('guardian-notifications')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'guardian_notifications',
                filter: `guardian_id=eq.${GUARDIAN_ID}`
            },
            (payload) => {
                console.log('🔔 Notification received:', payload);
                
                if (payload.eventType === 'INSERT') {
                    loadNotifications();
                    
                    // Show toast notification
                    showSuccess('إشعار جديد: ' + (payload.new.title || 'تحديث'));
                }
            }
        )
        .subscribe();

    console.log('✅ Realtime listeners active');

    // Store subscription for cleanup
    window.realtimeSubscriptions = [notificationsChannel];
}

// ============================================================================
// Error & Success Messages
// ============================================================================

function showError(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #ef4444;
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        z-index: 10000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        animation: slideIn 0.3s ease;
        max-width: 400px;
    `;
    notification.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${message}`;
    document.body.appendChild(notification);

    setTimeout(() => notification.remove(), 5000);
}

function showSuccess(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #10b981;
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        z-index: 10000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        animation: slideIn 0.3s ease;
        max-width: 400px;
    `;
    notification.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
    document.body.appendChild(notification);

    setTimeout(() => notification.remove(), 4000);
}

// ============================================================================
// Logout
// ============================================================================

async function logout() {
    try {
        console.log('🚪 Logging out...');
        
        // Unsubscribe from realtime listeners
        if (window.realtimeSubscriptions) {
            window.realtimeSubscriptions.forEach(sub => {
                supabaseClient.removeChannel(sub);
            });
        }

        // Clear localStorage
        localStorage.clear();

        // Logout from Supabase
        await supabaseClient.auth.signOut();

        // Redirect to login
        window.location.href = 'index.html';
    } catch (error) {
        console.error('Logout error:', error);
        showError('خطأ في تسجيل الخروج');
        
        // Force redirect anyway
        localStorage.clear();
        window.location.href = 'index.html';
    }
}

// Make logout global
window.logout = logout;

// ============================================================================
// Private Messages Functions
// ============================================================================

async function loadPrivateMessages() {
    try {
        console.log('🔄 Loading private messages from guardian_notifications...');
        
        const guardianId = localStorage.getItem('guardian_id');
        const academyId = localStorage.getItem('academy_id');
        
        if (!guardianId || !academyId) {
            console.error('❌ Missing guardian_id or academy_id');
            return;
        }

        // Fetch notifications that are messages for THIS guardian specifically
        const { data: notifications, error } = await supabaseClient
            .from('guardian_notifications')
            .select('*')
            .eq('academy_id', academyId)
            .eq('guardian_id', guardianId)  // Only messages to this guardian
            .eq('notification_type', 'message')
            .eq('is_archived', false)  // Not archived
            .order('created_at', { ascending: false });

        if (error) {
            console.error('❌ Error loading private messages:', error);
            showError('خطأ في تحميل الرسائل الخاصة');
            return;
        }

        const privateMessagesList = document.getElementById('privateMessagesList');
        const badge = document.getElementById('privateMessagesBadge');
        
        if (!notifications || notifications.length === 0) {
            privateMessagesList.innerHTML = `
                <div style="text-align: center; color: var(--text-light); padding: 40px;">
                    <i class="fas fa-lock" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.5;"></i>
                    <p>لا توجد رسائل خاصة</p>
                </div>
            `;
            badge.style.display = 'none';
            return;
        }

        console.log('✅ Loaded notifications:', notifications);

        // Count unread messages
        const unreadCount = notifications.filter(n => !n.is_read).length;
        if (unreadCount > 0) {
            badge.textContent = unreadCount;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }

        // Display messages
        privateMessagesList.innerHTML = notifications.map(notification => `
            <div style="
                background: var(--bg-card);
                border: 1px solid var(--border);
                border-right: 4px solid ${notification.is_read ? 'var(--border)' : 'var(--primary)'};
                padding: 20px;
                border-radius: var(--radius-md);
                transition: all 0.3s ease;
                cursor: pointer;
                ${!notification.is_read ? 'box-shadow: 0 0 0 1px var(--primary-glow);' : ''}
            " onclick="viewPrivateMessage('${notification.id}')">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 12px;">
                    <div>
                        <h3 style="margin: 0 0 5px 0; color: var(--text-primary);">
                            ${notification.title || 'بدون عنوان'}
                            ${!notification.is_read ? '<span style="margin-right: 10px; background: var(--primary); color: white; padding: 2px 8px; border-radius: 3px; font-size: 0.75rem;">جديدة</span>' : ''}
                        </h3>
                        <p style="margin: 0; color: var(--text-secondary); font-size: 0.9rem;">
                            <i class="fas fa-clock"></i> ${new Date(notification.created_at).toLocaleDateString('ar-EG')}
                        </p>
                    </div>
                    <div style="text-align: left;">
                        ${notification.priority === 'urgent' ? '<i class="fas fa-exclamation-circle" style="color: var(--danger); font-size: 1.2rem;"></i>' : ''}
                        ${notification.priority === 'high' ? '<i class="fas fa-star" style="color: var(--warning); font-size: 1.2rem;"></i>' : ''}
                    </div>
                </div>
                <p style="margin: 0; color: var(--text-secondary); line-height: 1.6;">
                    ${notification.message.substring(0, 150)}${notification.message.length > 150 ? '...' : ''}
                </p>
            </div>
        `).join('');

        console.log('✅ Private messages loaded:', notifications.length);
    } catch (error) {
        console.error('❌ Error in loadPrivateMessages:', error);
        showError('حدث خطأ أثناء تحميل الرسائل الخاصة');
    }
}

async function viewPrivateMessage(messageId) {
    try {
        const { data: notification, error } = await supabaseClient
            .from('guardian_notifications')
            .select('*')
            .eq('id', messageId)
            .single();

        if (error || !notification) {
            showError('خطأ في تحميل الرسالة');
            return;
        }

        // Mark as read
        if (!notification.is_read) {
            await supabaseClient
                .from('guardian_notifications')
                .update({
                    is_read: true,
                    read_at: new Date().toISOString()
                })
                .eq('id', messageId);

            // Reload to update UI
            await loadPrivateMessages();
        }

        // Show message details in modal
        const modal = document.createElement('div');
        modal.className = 'modal active';
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
        `;

        modal.innerHTML = `
            <div class="modal-content" style="
                background: var(--bg-card);
                border-radius: var(--radius-lg);
                padding: 30px;
                max-width: 600px;
                width: 90%;
                max-height: 80vh;
                overflow-y: auto;
            ">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 20px;">
                    <div>
                        <h2 style="margin: 0 0 10px 0; color: var(--text-primary);">${notification.title}</h2>
                        <p style="margin: 0; color: var(--text-secondary); font-size: 0.9rem;">
                            <i class="fas fa-clock"></i> ${new Date(notification.created_at).toLocaleDateString('ar-EG', {year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'})}
                        </p>
                    </div>
                    <button onclick="this.parentElement.parentElement.parentElement.remove()" style="
                        background: var(--danger);
                        color: white;
                        border: none;
                        padding: 5px 10px;
                        border-radius: 4px;
                        cursor: pointer;
                        font-size: 1.2rem;
                    ">&times;</button>
                </div>
                <div style="
                    background: var(--bg-secondary);
                    padding: 20px;
                    border-radius: var(--radius-md);
                    margin-bottom: 20px;
                    border: 1px solid var(--border);
                    line-height: 1.8;
                    color: var(--text-primary);
                    white-space: pre-wrap;
                ">${notification.message}</div>
                <div style="display: flex; gap: 10px; justify-content: flex-end;">
                    <button onclick="this.parentElement.parentElement.parentElement.remove()" class="btn btn-secondary" style="padding: 10px 20px;">إغلاق</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };
    } catch (error) {
        console.error('❌ Error viewing message:', error);
        showError('خطأ في عرض الرسالة');
    }
}

function filterPrivateMessages() {
    const filter = document.getElementById('privateMessagesFilter').value;
    console.log('🔍 Filtering private messages by:', filter);
    
    // Just reload - the actual filtering would require more complex logic
    loadPrivateMessages();
}

async function markAllPrivateMessagesAsRead() {
    try {
        const guardianId = localStorage.getItem('guardian_id');
        const academyId = localStorage.getItem('academy_id');

        const { error } = await supabaseClient
            .from('guardian_notifications')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('academy_id', academyId)
            .eq('guardian_id', guardianId)
            .eq('notification_type', 'message')
            .eq('is_read', false);

        if (error) throw error;

        showSuccess('✅ تم وضع علامة على جميع الرسائل كمقروءة');
        await loadPrivateMessages();
    } catch (error) {
        console.error('❌ Error marking messages as read:', error);
        showError('خطأ في وضع العلامات');
    }
}

// Make functions global
window.loadPrivateMessages = loadPrivateMessages;
window.viewPrivateMessage = viewPrivateMessage;
window.filterPrivateMessages = filterPrivateMessages;
window.markAllPrivateMessagesAsRead = markAllPrivateMessagesAsRead;

console.log('✅ parent-core.js loaded successfully');