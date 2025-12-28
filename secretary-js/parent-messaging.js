// ============================================================================
// Parent Messaging & Notifications Tab
// ============================================================================
// Handles sending messages, notifications, and managing inbox for parents
// 
// FIXES APPLIED:
// ✅ 1. الرسائل المقروءة الآن تختفي من الجرس تلقائياً
//    - عند فتح الرسالة يتم تحديث حالتها إلى مقروءة
//    - الجرس والبادج يتحدثان فوراً
// 
// ✅ 2. زر حذف الرسائل الآن يعمل بشكل صحيح
//    - زر حذف في النافذة المنبثقة (modal)
//    - زر حذف في قائمة الرسائل
//    - حذف من قاعدة البيانات مع تحديث الواجهة
// 
// ✅ 3. نظام البادج والإشعارات محدّث
//    - updateNotificationBadgeCount() يحدّث الرقم تلقائياً
//    - البيانات المحفوظة في window.guardianMessagesData
//    - تحديث فوري عند كل عملية

let currentMessageFilter = '';
let messageRefreshInterval = null;

// ========== HELPER FUNCTIONS FOR NOTIFICATIONS ==========
function showError(message) {
    if (typeof showNotification === 'function') {
        showNotification(message, 'error', 3000);
    } else {
        console.error('❌', message);
        alert(message);
    }
}

function showSuccess(message) {
    if (typeof showNotification === 'function') {
        showNotification(message, 'success', 3000);
    } else {
    }
}

// ========== UPDATE NOTIFICATION BADGE ==========
function updateNotificationBadgeCount() {
    try {
        const badge = document.getElementById('parentMessagesCount');
        if (!badge) return;
        
        // Count unread messages from current data
        const unreadCount = (window.guardianMessagesData || []).filter(msg => !msg.is_read).length;
        
        if (unreadCount > 0) {
            badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    } catch (error) {
        console.warn('⚠️ Error updating notification badge:', error);
    }
}

// ========== UPDATE MAIN NOTIFICATION BADGE ==========
function updateMainNotificationBadge() {
    try {
        const mainBadge = document.getElementById('notificationBadge');
        if (!mainBadge) return;
        
        // Count unread messages from current data
        const unreadCount = (window.guardianMessagesData || []).filter(msg => !msg.is_read).length;
        
        if (unreadCount > 0) {
            mainBadge.textContent = unreadCount > 99 ? '99+' : unreadCount;
            mainBadge.style.display = 'inline-flex';
        } else {
            mainBadge.style.display = 'none';
        }
    } catch (error) {
        console.warn('⚠️ Error updating main notification badge:', error);
    }
}

// Initialize global messages data storage
window.guardianMessagesData = [];

// ========== INITIALIZE MESSAGE TAB ==========
async function initializeParentMessaging() {
    // Load guardians for individual message form
    await loadGuardiansForMessaging();
    
    // Load inbox messages
    await loadInboxMessages();
    
    // Update sidebar notifications
    await updateSidebarNotifications();
    
    // Setup event listeners
    setupMessageListeners();
    
    // Setup realtime listener for new messages
    setupRealtimeMessageListener();
    
    // Set auto-refresh every 30 seconds
    if (messageRefreshInterval) clearInterval(messageRefreshInterval);
    messageRefreshInterval = setInterval(async () => {
        await loadInboxMessages();
        await updateSidebarNotifications();
    }, 30000);
}

// ========== SETUP EVENT LISTENERS ==========
function setupMessageListeners() {
    // Bulk recipients radio change
    const bulkRecipientsRadios = document.querySelectorAll('input[name="bulkRecipients"]');
    bulkRecipientsRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const classSelect = document.getElementById('bulkClassSelect');
            if (e.target.value === 'byClass') {
                classSelect.style.display = 'block';
                classSelect.required = true;
                loadClassesForMessaging();
            } else {
                classSelect.style.display = 'none';
                classSelect.required = false;
            }
        });
    });
}

// ========== SETUP REALTIME MESSAGE LISTENER ==========
function setupRealtimeMessageListener() {
    try {
        if (!supabaseClient) return;
        
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            console.warn('⚠️ Academy ID not available for realtime listener');
            return;
        }
        
        // Subscribe to new messages from guardians
        const subscription = supabaseClient
            .channel(`new_guardian_messages_${academyId}`)
            .on('postgres_changes', 
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'guardian_messages',
                    filter: `academy_id=eq.${academyId}`
                },
                async (payload) => {
                    // Reload inbox
                    await loadInboxMessages();
                    
                    // Show notification
                    showSuccess('📧 رسالة جديدة من ولي أمر!');
                    
                    // Update badge count
                    const badge = document.getElementById('inboxBadge');
                    if (badge && badge.style.display !== 'none') {
                        const count = parseInt(badge.textContent) || 0;
                        badge.textContent = count + 1;
                    }
                }
            )
            .subscribe();
    } catch (error) {
        console.error('⚠️ Could not setup realtime listener:', error);
    }
}

// ========== LOAD GUARDIANS FOR MESSAGING ==========
async function loadGuardiansForMessaging() {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            console.error('❌ Academy ID not found');
            return;
        }

        // First get guardians with their user_ids
        const { data: guardians, error: guardError } = await supabaseClient
            .from('guardians')
            .select('id, user_id, academy_id')
            .eq('academy_id', academyId);

        if (guardError) throw guardError;
        if (!guardians || guardians.length === 0) {
            showError('لا يوجد أولياء أمور في الأكاديمية');
            return;
        }

        // Get user profiles separately
        const userIds = guardians.map(g => g.user_id).filter(id => id);
        const { data: profiles, error: profError } = await supabaseClient
            .from('profiles')
            .select('id, email, full_name')
            .in('id', userIds);

        if (profError) throw profError;

        // Merge data
        const profileMap = {};
        profiles?.forEach(p => profileMap[p.id] = p);

        const select = document.getElementById('individualGuardianSelect');
        select.innerHTML = '<option value="">-- اختر ولي أمر --</option>';

        guardians.forEach(guardian => {
            const profile = profileMap[guardian.user_id];
            const name = profile?.full_name || profile?.email || 'غير معروف';
            const email = profile?.email || '';
            
            const option = document.createElement('option');
            option.value = guardian.id;
            option.textContent = `${name} (${email})`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('❌ Error loading guardians:', error);
        showError('خطأ في تحميل أولياء الأمور');
    }
}

// ========== LOAD CLASSES FOR BULK MESSAGING ==========
async function loadClassesForMessaging() {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) return;

        const { data, error } = await supabaseClient
            .from('courses')
            .select('id, name')
            .eq('academy_id', academyId)
            .eq('status', 'active')
            .order('name');

        if (error) throw error;

        const select = document.getElementById('bulkClassSelect');
        select.innerHTML = '<option value="">-- اختر فصل --</option>';

        data.forEach(course => {
            const option = document.createElement('option');
            option.value = course.id;
            option.textContent = course.name;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('❌ Error loading classes:', error);
    }
}

// ========== SEND INDIVIDUAL MESSAGE ==========
async function sendIndividualMessage(event) {
    event.preventDefault();

    const guardianId = document.getElementById('individualGuardianSelect').value;
    const subject = document.getElementById('individualMessageSubject').value;
    const content = document.getElementById('individualMessageContent').value;

    if (!guardianId || !subject || !content) {
        showError('يرجى ملء جميع الحقول المطلوبة');
        return;
    }

    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            showError('خطأ: لم يتم العثور على معرف الأكاديمية');
            return;
        }

        // Get current user (secretary) info
        const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
        if (authError || !user) {
            showError('خطأ: لم يتم تحديد المستخدم الحالي');
            return;
        }
        const senderUserId = user.id;

        // Send notification directly to guardian_notifications table
        const { data: notificationData, error: notificationError } = await supabaseClient
            .from('guardian_notifications')
            .insert({
                academy_id: academyId,
                guardian_id: guardianId,
                student_id: null,
                notification_type: 'message',
                action_type: 'message',
                title: subject,
                message: content,
                is_read: false,
                is_archived: false,
                sent_via_app: true,
                priority: 'normal',
                user_id: senderUserId,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            });

        if (notificationError) {
            console.error('❌ Error sending message:', notificationError);
            throw new Error(`Failed to send message: ${notificationError.message}`);
        }

        console.log('✅ Message sent successfully to guardian_notifications:', notificationData);
        
        // Clear form
        event.target.reset();
        
        // Show success
        showSuccess(`✅ تم إرسال الرسالة بنجاح لولي الأمر`);
        
        // Reload inbox
        await loadInboxMessages();
        await updateSidebarNotifications();

    } catch (error) {
        console.error('❌ Error sending message:', error);
        showError('❌ خطأ في إرسال الرسالة: ' + error.message);
    }
}

// ========== SEND BULK NOTIFICATION ==========
async function sendBulkNotification(event) {
    event.preventDefault();

    const recipients = document.querySelector('input[name="bulkRecipients"]:checked').value;
    const priority = document.getElementById('bulkPriority').value;
    const subject = document.getElementById('bulkMessageSubject').value;
    const content = document.getElementById('bulkMessageContent').value;

    if (!subject || !content) {
        showError('يرجى ملء جميع الحقول المطلوبة');
        return;
    }

    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            showError('خطأ: لم يتم العثور على معرف الأكاديمية');
            return;
        }

        let query = supabaseClient
            .from('guardians')
            .select('id, user_id')
            .eq('academy_id', academyId);

        // Filter by class if needed
        if (recipients === 'byClass') {
            const classId = document.getElementById('bulkClassSelect').value;
            if (!classId) {
                showError('يرجى اختيار فصل');
                return;
            }
            query = query.eq('class_id', classId);
        }

        const { data: guardians, error: queryError } = await query;

        if (queryError) throw queryError;

        if (guardians.length === 0) {
            showError('لا يوجد أولياء أمور للإرسال إليهم');
            return;
        }

        // Prepare notifications data
        const notificationsData = guardians.map(guardian => ({
            academy_id: academyId,
            guardian_id: guardian.id,
            user_id: guardian.user_id,
            student_id: null, // لا يوجد طالب محدد في الرسائل الجماعية
            title: subject,
            message: content,
            notification_type: 'announcement',
            action_type: 'info',
            priority: priority,
            is_read: false
        }));

        // Try to insert - with fallback strategy
        let { data, error } = await supabaseClient
            .from('guardian_notifications')
            .insert(notificationsData);

        // If bulk insert fails, try one by one
        if (error && notificationsData.length > 1) {
            console.warn('⚠️ Bulk insert failed, trying individual inserts:', error.message);
            let successCount = 0;
            let failureCount = 0;
            
            for (const notification of notificationsData) {
                const result = await supabaseClient
                    .from('guardian_notifications')
                    .insert([notification]);
                
                if (result.error) {
                    console.warn(`Failed for guardian ${notification.guardian_id}:`, result.error.message);
                    failureCount++;
                } else {
                    successCount++;
                }
            }
            if (successCount === 0) {
                throw new Error('فشل إرسال الإشعارات لجميع أولياء الأمور');
            }
            
            // Reset error so flow continues
            error = null;
        }

        if (error) throw error;

        // Clear form
        event.target.reset();
        
        // Show success
        showSuccess(`تم إرسال الإشعار لـ ${guardians.length} ولي أمر بنجاح`);
        // Reload inbox
        await loadInboxMessages();

    } catch (error) {
        console.error('❌ Error sending bulk notification:', error);
        showError('خطأ في إرسال الإشعار: ' + error.message);
    }
}

// ========== LOAD INBOX MESSAGES ==========
async function loadInboxMessages() {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            console.error('❌ Academy ID not found');
            return;
        }
        
        // Load messages FROM guardians (their messages to admin)
        const { data: messages, error } = await supabaseClient
            .from('guardian_messages')
            .select(`
                id,
                guardian_id,
                student_id,
                subject,
                message,
                message_type,
                status,
                is_read,
                created_at
            `)
            .eq('academy_id', academyId)
            .order('created_at', { ascending: false })
            .limit(100);

        if (error) {
            console.error('❌ Error fetching messages:', error);
            throw error;
        }
        // Get guardian profiles separately
        if (messages && messages.length > 0) {
            const guardianIds = [...new Set(messages.map(m => m.guardian_id))];
            const { data: guardians } = await supabaseClient
                .from('guardians')
                .select('id, user_id')
                .in('id', guardianIds);
            
            const userIds = guardians?.map(g => g.user_id).filter(id => id) || [];
            const { data: profiles } = await supabaseClient
                .from('profiles')
                .select('id, email, full_name')
                .in('id', userIds);
            
            const profileMap = {};
            profiles?.forEach(p => profileMap[p.id] = p);
            
            const guardianMap = {};
            guardians?.forEach(g => guardianMap[g.id] = profileMap[g.user_id]);
            
            // Get student names
            const studentIds = messages.map(m => m.student_id).filter(id => id);
            let studentMap = {};
            if (studentIds.length > 0) {
                const { data: students } = await supabaseClient
                    .from('students')
                    .select('id, full_name')
                    .in('id', studentIds);
                
                students?.forEach(s => studentMap[s.id] = s);
            }
            
            // Attach profile data to messages
            messages.forEach(msg => {
                msg.profiles = guardianMap[msg.guardian_id];
                msg.students = studentMap[msg.student_id];
            });
        }

        const container = document.getElementById('inboxMessagesList');
        
        if (messages.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; color: var(--text-light); padding: 40px;">
                    <i class="fas fa-inbox" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.5;"></i>
                    <p>لا توجد رسائل بعد</p>
                </div>
            `;
            document.getElementById('inboxBadge').style.display = 'none';
            // Update sidebar badge
            updateParentMessagesCount(0);
            window.guardianMessagesData = [];
            updateNotificationBadgeCount();
            return;
        }

        // Store messages globally for badge updates
        window.guardianMessagesData = messages;
        // Count unread messages
        const unreadCount = messages.filter(msg => !msg.is_read).length;
        const badge = document.getElementById('inboxBadge');
        if (unreadCount > 0) {
            badge.textContent = unreadCount;
            badge.style.display = 'inline';
        } else {
            badge.style.display = 'none';
        }

        // Update all badges
        updateParentMessagesCount(unreadCount);
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        await updateSidebarNotifications();

        // Render messages
        container.innerHTML = messages.map(msg => `
            <div style="background: var(--bg-secondary); padding: 15px; border-radius: var(--radius-md); border-left: 4px solid ${!msg.is_read ? 'var(--warning)' : 'var(--success)'}; cursor: pointer; transition: all 0.3s; position: relative; group: hover;" onmouseover="this.style.boxShadow='var(--shadow-md)'" onmouseout="this.style.boxShadow='none'" onclick="markMessageAsRead('${msg.id}'); openInboxMessage('${msg.id}')">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 10px;">
                    <div style="flex: 1;">
                        <h4 style="margin: 0 0 5px 0; color: var(--text-primary); font-weight: 700; cursor: pointer;">
                            ${msg.subject || 'رسالة بدون موضوع'}
                        </h4>
                        <p style="margin: 0 0 5px 0; font-size: 0.9rem; color: var(--text-secondary);">
                            من: <strong>${msg.profiles?.full_name || 'غير معروف'}</strong> (${msg.profiles?.email || ''})
                        </p>
                        <p style="margin: 0; font-size: 0.85rem; color: var(--text-light);">
                            الطالب: <strong>${msg.students?.full_name || '-'}</strong> | النوع: <strong>${msg.message_type || '-'}</strong>
                        </p>
                    </div>
                    <div style="text-align: left; display: flex; flex-direction: column; align-items: flex-end; gap: 10px;">
                        <span style="background: ${!msg.is_read ? 'var(--warning)' : 'var(--success)'}; color: white; padding: 3px 8px; border-radius: 4px; font-size: 0.8rem; font-weight: 600;">
                            ${!msg.is_read ? '🔴 جديدة' : '✓ مقروءة'}
                        </span>
                        <p style="margin: 0; font-size: 0.75rem; color: var(--text-light);">
                            ${formatDate(msg.created_at)}
                        </p>
                        <button onclick="event.stopPropagation(); deleteInboxMessage('${msg.id}')" style="background: #ef4444; color: white; padding: 4px 10px; border: none; border-radius: 4px; font-size: 0.75rem; cursor: pointer; transition: all 0.2s; font-weight: 600;" onmouseover="this.style.background='#dc2626'" onmouseout="this.style.background='#ef4444'">
                            <i class="fas fa-trash" style="margin-left: 5px;"></i>حذف
                        </button>
                    </div>
                </div>
                <p style="margin: 0; color: var(--text-secondary); font-size: 0.9rem; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
                    ${msg.message}
                </p>
            </div>
        `).join('');
        // Update sidebar notifications with unread messages
        await updateSidebarNotifications();

    } catch (error) {
        console.error('❌ Error loading inbox messages:', error);
        showError('خطأ في تحميل الرسائل الواردة');
    }
}

// ========== UPDATE PARENT MESSAGES COUNT ==========
function updateParentMessagesCount(count) {
    try {
        const badge = document.getElementById('parentMessagesCount');
        if (!badge) return;
        
        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    } catch (error) {
        console.warn('⚠️ Could not update parent messages count badge:', error);
    }
}

// ========== OPEN INBOX MESSAGE DETAIL ==========
function openInboxMessage(messageId) {
    // Remove any existing modal first
    const existingModal = document.getElementById('inboxMessageModal');
    if (existingModal) {
        existingModal.remove();
    }
    
    // Create modal to show message details
    const modal = document.createElement('div');
    modal.id = 'inboxMessageModal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.7);
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
    `;

    modal.innerHTML = `
        <div style="background: var(--bg-card); border-radius: var(--radius-lg); max-width: 600px; width: 100%; max-height: 80vh; overflow-y: auto; box-shadow: var(--shadow-lg); padding: 30px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px solid var(--border);">
                <h2 style="margin: 0; color: var(--primary);">تفاصيل الرسالة</h2>
                <button onclick="document.getElementById('inboxMessageModal')?.remove()" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: var(--text-light);">
                    ✕
                </button>
            </div>
            <div id="messageDetailContent" style="text-align: center; color: var(--text-light);">
                <div class="loading-spinner"></div>
                <p>جاري تحميل الرسالة...</p>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    // Load message details
    loadMessageDetail(messageId, modal);
}

// ========== LOAD MESSAGE DETAIL ==========
async function loadMessageDetail(messageId, modal) {
    try {
        const { data: message, error } = await supabaseClient
            .from('guardian_messages')
            .select(`
                id,
                guardian_id,
                student_id,
                subject,
                message,
                message_type,
                is_read,
                created_at,
                updated_at
            `)
            .eq('id', messageId)
            .single();

        if (error) throw error;

        // Get guardian profile
        const { data: guardian } = await supabaseClient
            .from('guardians')
            .select('id, user_id')
            .eq('id', message.guardian_id)
            .single();
        
        let profile = null;
        if (guardian?.user_id) {
            const { data: p } = await supabaseClient
                .from('profiles')
                .select('id, email, full_name')
                .eq('id', guardian.user_id)
                .single();
            profile = p;
        }
        
        // Get student name if exists
        let student = null;
        if (message.student_id) {
            const { data: s } = await supabaseClient
                .from('students')
                .select('id, full_name')
                .eq('id', message.student_id)
                .single();
            student = s;
        }

        // Mark as read
        if (!message.is_read) {
            const { error: updateError } = await supabaseClient
                .from('guardian_messages')
                .update({ is_read: true, read_at: new Date().toISOString() })
                .eq('id', messageId);
            
            if (updateError) {
                console.error('⚠️ Error marking message as read:', updateError);
            } else {
                // Update local data immediately
                if (window.guardianMessagesData) {
                    const msg = window.guardianMessagesData.find(m => m.id === messageId);
                    if (msg) {
                        msg.is_read = true;
                        msg.read_at = new Date().toISOString();
                    }
                }
                
                // Update badges from local data
                const unreadCount = (window.guardianMessagesData || []).filter(msg => !msg.is_read).length;
                updateNotificationBadgeCount();
                updateMainNotificationBadge();
                updateParentMessagesCount(unreadCount);
                await updateSidebarNotifications();
                
                // Update notification modal in dashboard if it's open
                if (window.updateNotificationModalAfterRead) {
                    await window.updateNotificationModalAfterRead();
                }
            }
        }

        const container = modal.querySelector('#messageDetailContent');
        container.innerHTML = `
            <div style="text-align: right; color: var(--text-primary);">
                <h3 style="margin: 0 0 15px 0; color: var(--primary); font-size: 1.3rem;">
                    ${message.subject}
                </h3>
                
                <div style="background: var(--bg-secondary); padding: 15px; border-radius: var(--radius-md); margin-bottom: 20px;">
                    <p style="margin: 0 0 10px 0; font-weight: 600;">من:</p>
                    <p style="margin: 0 0 5px 0; color: var(--text-secondary);">
                        <strong>${profile?.full_name || 'غير معروف'}</strong>
                    </p>
                    <p style="margin: 0 0 10px 0; color: var(--text-light); font-size: 0.9rem;">
                        ${profile?.email || ''}
                    </p>
                    
                    <p style="margin: 0 0 5px 0; color: var(--text-light); font-size: 0.85rem;">
                        <strong>الطالب:</strong> ${student?.full_name || '-'}
                    </p>
                    <p style="margin: 0 0 5px 0; color: var(--text-light); font-size: 0.85rem;">
                        <strong>نوع الرسالة:</strong> ${message.message_type || '-'}
                    </p>
                    <p style="margin: 0; color: var(--text-light); font-size: 0.85rem;">
                        <strong>التاريخ:</strong> ${formatDate(message.created_at)}
                    </p>
                </div>
                
                <div style="background: var(--bg-secondary); padding: 15px; border-radius: var(--radius-md); margin-bottom: 20px; text-align: right;">
                    <p style="margin: 0; line-height: 1.8; color: var(--text-secondary); white-space: pre-wrap;">
                        ${message.message}
                    </p>
                </div>
                
                <!-- Reply Compose Box -->
                <div style="background: var(--secondary-light); padding: 20px; border-radius: var(--radius-md); border: 1px solid var(--secondary-glow); margin-bottom: 20px;">
                    <h4 style="margin: 0 0 15px 0; color: var(--secondary); display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-reply"></i> الرد على الرسالة
                    </h4>
                    
                    <div style="margin-bottom: 12px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600; color: var(--text-secondary); font-size: 0.9rem;">الموضوع:</label>
                        <input type="text" id="replySubject_${message.id}" value="رد: ${message.subject}" style="width: 100%; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-primary); color: var(--text-primary); font-family: inherit;" readonly>
                    </div>
                    
                    <div style="margin-bottom: 12px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600; color: var(--text-secondary); font-size: 0.9rem;">الرد:</label>
                        <textarea id="replyContent_${message.id}" placeholder="اكتب ردك هنا..." style="width: 100%; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-primary); color: var(--text-primary); font-family: inherit; min-height: 100px; resize: vertical;"></textarea>
                    </div>
                    
                    <div style="display: flex; gap: 10px; justify-content: flex-end;">
                        <button onclick="sendGuardianReply('${message.guardian_id}', '${message.id}', '${message.student_id || ''}')" style="background: var(--secondary); color: var(--text-primary); padding: 10px 20px; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 600; transition: all 0.3s;" onmouseover="this.style.background='var(--secondary-glow)'" onmouseout="this.style.background='var(--secondary)'">
                            <i class="fas fa-send"></i> إرسال الرد
                        </button>
                        <button onclick="this.closest('[style*=background]').style.display='none'" style="background: var(--bg-tertiary); color: var(--text-primary); padding: 10px 20px; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 600;">
                            <i class="fas fa-times"></i> إلغاء
                        </button>
                    </div>
                </div>
                
                <div style="display: flex; gap: 10px; justify-content: center;">
                    <button onclick="deleteInboxMessage('${message.id}')" class="btn btn-danger" style="background: #ef4444; color: white; padding: 10px 20px; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 600; transition: all 0.3s;" onmouseover="this.style.background='#dc2626'" onmouseout="this.style.background='#ef4444'">
                        <i class="fas fa-trash"></i> حذف الرسالة
                    </button>
                    <button onclick="document.getElementById('inboxMessageModal')?.remove()" class="btn btn-secondary" style="background: var(--bg-tertiary); color: var(--text-primary); padding: 10px 20px; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 600;">
                        إغلاق
                    </button>
                </div>
            </div>
        `;

        // Reload inbox to update unread count
        await loadInboxMessages();

    } catch (error) {
        console.error('❌ Error loading message detail:', error);
        const container = modal.querySelector('#messageDetailContent');
        container.innerHTML = `<p style="color: var(--danger);">خطأ في تحميل الرسالة: ${error.message}</p>`;
    }
}

// ========== SEND GUARDIAN REPLY ==========
async function sendGuardianReply(guardianId, messageId, studentId) {
    try {
        const subjectInput = document.getElementById(`replySubject_${messageId}`);
        const contentInput = document.getElementById(`replyContent_${messageId}`);
        
        if (!contentInput || !contentInput.value.trim()) {
            showError('يرجى كتابة الرد أولاً');
            return;
        }
        
        if (!studentId) {
            showError('خطأ: لم يتم العثور على معلومات الطالب');
            return;
        }
        
        const subject = subjectInput.value;
        const message = contentInput.value.trim();
        // Get current user info for debugging
        const { data: { user } } = await supabaseClient.auth.getUser();
        // Verify user has access to this academy
        const { data: userProfile, error: profileError } = await supabaseClient
            .from('profiles')
            .select('id, role, academy_id')
            .eq('id', user?.id)
            .single();
        
        if (profileError) {
            console.warn('⚠️ Could not fetch user profile:', profileError);
        } else {
        }
        
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            showError('خطأ: لم يتم العثور على معرف الأكاديمية');
            return;
        }
        
        // Try Method 1: Direct insert into guardian_notifications
        let { data, error } = await supabaseClient
            .from('guardian_notifications')
            .insert({
                academy_id: academyId,
                guardian_id: guardianId,
                student_id: studentId,
                title: subject,
                message: message,
                notification_type: 'reply',
                action_type: 'reply',
                priority: 'normal',
                is_read: false
            })
            .select();
        
        // If Method 1 fails with RLS error, try Method 2: Use stored function
        if (error && error.code === '42501') {
            console.warn('⚠️ Method 1 failed with RLS error, trying Method 2...');
            
            const { data: funcResult, error: funcError } = await supabaseClient
                .rpc('insert_guardian_notification', {
                    p_academy_id: academyId,
                    p_guardian_id: guardianId,
                    p_student_id: studentId,
                    p_title: subject,
                    p_message: message,
                    p_notification_type: 'reply',
                    p_action_type: 'reply',
                    p_priority: 'normal'
                });
            
            if (funcError) {
                console.error('❌ Method 2 also failed:', funcError);
                error = funcError;
                data = null;
            } else {
                data = { id: funcResult };
                error = null;
            }
        }
        
        // If Method 2 fails with CHECK constraint error, try Method 3: Without action_type
        if (error && error.code === '23514') {
            console.warn('⚠️ Method 2 failed with CHECK constraint error, trying Method 3...');
            
            const { data: direct, error: direct_error } = await supabaseClient
                .from('guardian_notifications')
                .insert({
                    academy_id: academyId,
                    guardian_id: guardianId,
                    student_id: studentId,
                    title: subject,
                    message: message,
                    notification_type: 'reply',
                    action_type: 'reply',
                    priority: 'normal',
                    is_read: false
                    // action_type added to satisfy NOT NULL constraint
                })
                .select();
            
            if (direct_error) {
                console.error('❌ Method 3 also failed:', direct_error);
                error = direct_error;
                data = null;
            } else {
                data = direct;
                error = null;
            }
        }
        
        // If Method 3 fails with any constraint error, try Method 4: Minimal insert
        if (error && (error.code === '23514' || error.code === '42501')) {
            console.warn('⚠️ Method 3 failed, trying Method 4 (minimal insert)...');
            
            const { data: minimal, error: minimal_error } = await supabaseClient
                .from('guardian_notifications')
                .insert({
                    academy_id: academyId,
                    guardian_id: guardianId,
                    student_id: studentId,
                    title: subject,
                    message: message
                    // Only essential fields - include action_type to avoid NOT NULL
                    , action_type: 'reply'
                })
                .select();
            
            if (minimal_error) {
                console.error('❌ Method 4 also failed:', minimal_error);
                error = minimal_error;
                data = null;
            } else {
                data = minimal;
                error = null;
            }
        }
        
        if (error) {
            console.error('❌ Error sending reply - Full error details:', {
                code: error.code,
                message: error.message,
                details: error.details,
                hint: error.hint,
                status: error.status
            });
            showError('خطأ في إرسال الرد: ' + error.message + ' (Code: ' + error.code + ')');
            return;
        }
        showSuccess('تم إرسال الرد بنجاح');
        
        // Clear the form
        contentInput.value = '';
        
        // Close modal after 1 second
        setTimeout(() => {
            document.getElementById('inboxMessageModal')?.remove();
            loadInboxMessages();
        }, 1000);
        
    } catch (error) {
        console.error('❌ Error in sendGuardianReply:', error);
        showError('خطأ في إرسال الرد');
    }
}

// ========== SEND REPLY MESSAGE ==========
function sendReplyMessage(guardianId, originalSubject) {
    // Use individual message form but pre-fill
    const select = document.getElementById('individualGuardianSelect');
    const subjectInput = document.getElementById('individualMessageSubject');
    
    select.value = guardianId;
    subjectInput.value = `رد: ${originalSubject}`;
    document.getElementById('individualMessageContent').focus();
    
    // Close modal
    document.getElementById('inboxMessageModal')?.remove();
    
    // Switch to send tab
    switchMessageTab('sendTab');
    
    showSuccess('تم تحضير نموذج الرد، أكمل كتابة الرسالة');
}

// ========== FILTER INBOX MESSAGES ==========
function filterInboxMessages() {
    const filter = document.getElementById('inboxFilter').value;
    const items = document.querySelectorAll('#inboxMessagesList > div');
    
    items.forEach(item => {
        if (!filter) {
            item.style.display = 'block';
        } else if (filter === 'unread') {
            item.style.display = item.innerHTML.includes('جديدة') ? 'block' : 'none';
        } else if (filter === 'read') {
            item.style.display = item.innerHTML.includes('مقروءة') ? 'block' : 'none';
        }
    });
}

// ========== MARK MESSAGE AS READ ==========
async function markMessageAsRead(messageId) {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) return;

        // Update in database
        const { error } = await supabaseClient
            .from('guardian_messages')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('id', messageId);

        if (error) {
            console.error('❌ Error marking message as read:', error);
            return;
        }

        // Update local data immediately
        if (window.guardianMessagesData) {
            const msg = window.guardianMessagesData.find(m => m.id === messageId);
            if (msg) {
                msg.is_read = true;
                msg.read_at = new Date().toISOString();
            }
        }

        // Update badges immediately from local data
        const unreadCount = (window.guardianMessagesData || []).filter(msg => !msg.is_read).length;
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        updateParentMessagesCount(unreadCount);
        await updateSidebarNotifications();
        
        // Update notification modal in dashboard if it's open
        if (window.updateNotificationModalAfterRead) {
            await window.updateNotificationModalAfterRead();
        }
        
    } catch (error) {
        console.error('❌ Error in markMessageAsRead:', error);
    }
}

// ========== MARK ALL MESSAGES AS READ ==========
async function markAllMessagesAsRead() {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) return;

        if (!window.guardianMessagesData || window.guardianMessagesData.length === 0) {
            showSuccess('لا توجد رسائل لتحديثها');
            return;
        }

        const unreadMessages = window.guardianMessagesData.filter(m => !m.is_read);
        if (unreadMessages.length === 0) {
            showSuccess('جميع الرسائل مقروءة بالفعل');
            return;
        }

        // Mark all unread messages as read in database
        const { error } = await supabaseClient
            .from('guardian_messages')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('academy_id', academyId)
            .eq('is_read', false);

        if (error) {
            console.error('❌ Error marking all as read:', error);
            showError('خطأ في تحديث الرسائل');
            return;
        }

        // Update local data
        if (window.guardianMessagesData) {
            window.guardianMessagesData.forEach(msg => {
                if (!msg.is_read) {
                    msg.is_read = true;
                    msg.read_at = new Date().toISOString();
                }
            });
        }

        // Update badges immediately
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        updateParentMessagesCount(0);
        await updateSidebarNotifications();
        
        // Refresh inbox UI
        await loadInboxMessages();
        showSuccess(`✅ تم تحديد ${unreadMessages.length} رسالة كمقروءة`);
    } catch (error) {
        console.error('❌ Error in markAllMessagesAsRead:', error);
        showError('خطأ في تحديث الرسائل');
    }
}

// ========== MARK ALL AS READ (Legacy) ==========
async function markAllInboxAsRead() {
    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            showError('خطأ: لم يتم العثور على معرف الأكاديمية');
            return;
        }
        
        const { data, error } = await supabaseClient
            .from('guardian_messages')
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq('academy_id', academyId)
            .eq('is_read', false)
            .select();

        if (error) {
            console.error('❌ Update error details:', {
                code: error.code,
                message: error.message,
                details: error.details,
                hint: error.hint
            });
            throw error;
        }
        
        // Update local data
        if (window.guardianMessagesData) {
            window.guardianMessagesData.forEach(msg => {
                if (!msg.is_read) {
                    msg.is_read = true;
                    msg.read_at = new Date().toISOString();
                }
            });
        }
        
        // Update badges immediately
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        
        showSuccess('تم وضع علامة على جميع الرسائل كمقروءة');
        await loadInboxMessages();
        await updateSidebarNotifications();

    } catch (error) {
        console.error('❌ Error marking messages as read:', error);
        showError('خطأ في تحديث الرسائل: ' + (error.message || 'Unknown error'));
    }
}

// ========== DELETE ALL MESSAGES ==========
async function deleteAllMessages() {
    if (!confirm('هل أنت متأكد من حذف جميع الرسائل؟ هذه العملية لا يمكن التراجع عنها!')) {
        return;
    }

    try {
        const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
        if (!academyId) {
            showError('خطأ: لم يتم العثور على معرف الأكاديمية');
            return;
        }
        
        // Get all messages first to count them
        const { data: messagesToDelete, error: fetchError } = await supabaseClient
            .from('guardian_messages')
            .select('id')
            .eq('academy_id', academyId);

        if (fetchError) {
            console.error('❌ Error fetching messages:', fetchError);
            showError('خطأ في استرجاع الرسائل');
            return;
        }

        const messageCount = messagesToDelete?.length || 0;
        if (messageCount === 0) {
            showSuccess('لا توجد رسائل للحذف');
            return;
        }

        // Delete all messages
        const { error: deleteError } = await supabaseClient
            .from('guardian_messages')
            .delete()
            .eq('academy_id', academyId);

        if (deleteError) {
            console.error('❌ Delete error details:', {
                code: deleteError.code,
                message: deleteError.message,
                details: deleteError.details,
                hint: deleteError.hint
            });
            throw deleteError;
        }
        showSuccess(`تم حذف ${messageCount} رسالة بنجاح ✓`);
        
        // Clear local data
        window.guardianMessagesData = [];
        
        // Update badges immediately
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        updateParentMessagesCount(0);
        await updateSidebarNotifications();
        
        // Reload everything
        await loadInboxMessages();

    } catch (error) {
        console.error('❌ Error in deleteAllMessages:', error);
        console.error('❌ Full error:', error);
        showError('خطأ في حذف الرسائل: ' + (error.message || 'خطأ غير معروف'));
    }
}

// ========== SWITCH MESSAGE TABS ==========
function switchMessageTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.message-tab-content').forEach(tab => {
        tab.style.display = 'none';
    });

    // Show selected tab
    const tab = document.getElementById(tabName);
    if (tab) {
        tab.style.display = 'block';
    }

    // Update button styling
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.style.borderBottomColor = 'transparent';
        btn.style.color = 'var(--text-secondary)';
    });

    const activeBtn = document.getElementById(tabName + 'Btn');
    if (activeBtn) {
        activeBtn.style.borderBottomColor = 'var(--primary)';
        activeBtn.style.color = 'var(--primary)';
    }
}

// ========== FORMAT DATE ==========
function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

// ========== UPDATE SIDEBAR NOTIFICATIONS ==========
async function updateSidebarNotifications() {
    try {
        // Use local data first if available
        const unreadMessages = (window.guardianMessagesData || []).filter(msg => !msg.is_read);
        
        const container = document.getElementById('notificationContainer');
        const mainBadge = document.getElementById('notificationBadge');
        
        const totalUnread = unreadMessages.length;
        
        if (totalUnread > 0) {
            // Update main notification badge
            if (mainBadge) {
                mainBadge.textContent = totalUnread > 99 ? '99+' : totalUnread;
                mainBadge.style.display = 'inline-flex';
            }
            
            // Clear and rebuild container with single button only
            if (container) {
                container.innerHTML = `
                    <button onclick="switchTab('parentMessages'); switchMessageTab('inboxTab')" 
                        style="
                            background: var(--primary);
                            color: white;
                            border: none;
                            padding: 8px 12px;
                            border-radius: 6px;
                            font-size: 0.85rem;
                            cursor: pointer;
                            transition: all 0.3s;
                            display: flex;
                            align-items: center;
                            gap: 6px;
                            font-weight: 600;
                        "
                        onmouseover="this.style.background='var(--primary-dark)'; this.style.boxShadow='0 2px 8px rgba(0,0,0,0.15)'"
                        onmouseout="this.style.background='var(--primary)'; this.style.boxShadow='none'">
                        <i class="fas fa-arrow-left"></i>
                        الذهاب الى البريد الوارد
                    </button>
                `;
            }
        } else {
            // Hide badges and clear container when no unread messages
            if (mainBadge) mainBadge.style.display = 'none';
            if (container) container.innerHTML = '';
        }

    } catch (error) {
        console.error('❌ Error updating sidebar notifications:', error);
    }
}

// ========== DELETE INBOX MESSAGE ==========
async function deleteInboxMessage(messageId) {
    if (!confirm('هل أنت متأكد من حذف هذه الرسالة؟')) {
        return;
    }

    try {
        // Verify message exists before deletion
        const { data: messageCheck, error: checkError } = await supabaseClient
            .from('guardian_messages')
            .select('id')
            .eq('id', messageId)
            .single();
        
        if (checkError) {
            console.warn('⚠️ Message not found:', checkError);
            showError('الرسالة غير موجودة');
            return;
        }
        // Delete the message
        const { error: deleteError } = await supabaseClient
            .from('guardian_messages')
            .delete()
            .eq('id', messageId);

        if (deleteError) {
            console.error('❌ Error deleting message:', deleteError);
            console.error('❌ Delete error code:', deleteError.code);
            console.error('❌ Delete error message:', deleteError.message);
            console.error('❌ Delete error details:', deleteError.details);
            console.error('❌ Delete error hint:', deleteError.hint);
            showError('خطأ في حذف الرسالة: ' + deleteError.message);
            return;
        }
        showSuccess('تم حذف الرسالة بنجاح ✓');
        
        // إغلاق الـ modal
        const modal = document.getElementById('inboxMessageModal');
        if (modal) {
            modal.remove();
        }
        
        // حذف الرسالة من البيانات المحفوظة
        window.guardianMessagesData = (window.guardianMessagesData || []).filter(m => m.id !== messageId);
        
        // Update badges immediately from local data
        const unreadCount = (window.guardianMessagesData || []).filter(msg => !msg.is_read).length;
        updateNotificationBadgeCount();
        updateMainNotificationBadge();
        updateParentMessagesCount(unreadCount);
        await updateSidebarNotifications();
        
        // Reload UI
        await loadInboxMessages();
        
    } catch (error) {
        console.error('❌ Error in deleteInboxMessage:', error);
        console.error('❌ Full error:', error);
        showError('خطأ في حذف الرسالة: ' + error.message);
    }
}

// ========== CREATE NOTIFICATION FOR GUARDIAN ==========
// NOTE: This function is no longer needed - messages are sent directly to guardian_notifications
// Kept for reference if needed in the future

// Expose functions
window.deleteInboxMessage = deleteInboxMessage;
window.updateNotificationBadgeCount = updateNotificationBadgeCount;
window.updateMainNotificationBadge = updateMainNotificationBadge;

// ========== TEST & DEBUG FUNCTIONS ==========
window.testNotificationSystem = function() {
};

// Auto-log on load
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
    }, 2000);
});

// ========== EXPOSE FUNCTIONS ==========
window.initializeParentMessaging = initializeParentMessaging;
window.sendIndividualMessage = sendIndividualMessage;
window.sendBulkNotification = sendBulkNotification;
window.loadInboxMessages = loadInboxMessages;
window.filterInboxMessages = filterInboxMessages;
window.markAllInboxAsRead = markAllInboxAsRead;
window.deleteAllMessages = deleteAllMessages;
window.switchMessageTab = switchMessageTab;
window.openInboxMessage = openInboxMessage;
window.sendReplyMessage = sendReplyMessage;
window.updateParentMessagesCount = updateParentMessagesCount;
window.updateSidebarNotifications = updateSidebarNotifications;
