// ============================================================================
// Parent Portal - Notifications Module
// ============================================================================
// Handles loading, displaying and managing notifications

async function loadNotifications() {
    if (!GUARDIAN_ID) {
        console.warn('⚠️ GUARDIAN_ID not available');
        return;
    }

    try {
        const listContainer = document.getElementById('notificationsList');
        if (!listContainer) {
            console.error('❌ notificationsList container not found');
            return;
        }
        
        listContainer.innerHTML = '<div class="loading"><div class="spinner"></div>جاري التحميل...</div>';

        // Load notifications
        console.log('📬 Loading notifications for guardian:', GUARDIAN_ID);
        
        const { data, error } = await supabaseClient
            .from('guardian_notifications')
            .select(`
                id,
                notification_type,
                action_type,
                title,
                message,
                priority,
                is_read,
                created_at
            `)
            .eq('guardian_id', GUARDIAN_ID)
            .order('created_at', { ascending: false })
            .limit(50);

        if (error) {
            console.error('❌ Error loading notifications:', error);
            console.error('Error details:', {
                code: error.code,
                message: error.message,
                hint: error.hint
            });
            throw error;
        }

        console.log('✅ Loaded', data?.length || 0, 'notifications');

        if (!data || data.length === 0) {
            listContainer.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon"><i class="fas fa-inbox"></i></div>
                    <p>لا توجد إشعارات</p>
                </div>
            `;
            updateNotificationBadge(0);
            return;
        }

        // Add delete all button
        const header = document.createElement('div');
        header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 2px solid var(--border);';
        header.innerHTML = `
            <h3 style="margin: 0; color: var(--primary); font-size: 1.1rem;">الإشعارات (${data.length})</h3>
            <div style="display: flex; gap: 8px;">
                <button class="btn btn-small btn-primary" onclick="markAllNotificationsAsRead()" title="تحديد الكل كمقروء">
                    <i class="fas fa-check-double"></i> تحديد الكل
                </button>
                <button class="btn btn-small btn-danger" onclick="deleteAllNotifications()" title="حذف جميع الإشعارات">
                    <i class="fas fa-trash-alt"></i> حذف الكل
                </button>
            </div>
        `;
        listContainer.appendChild(header);

        // Add notifications
        data.forEach(notification => {
            const notificationEl = createNotificationElement(notification);
            listContainer.appendChild(notificationEl);
        });

        // Update unread count
        const unreadCount = data.filter(n => !n.is_read).length;
        console.log('📊 Unread notifications:', unreadCount);
        updateNotificationBadge(unreadCount);

    } catch (error) {
        console.error('❌ Error in loadNotifications:', error);
        
        const listContainer = document.getElementById('notificationsList');
        if (listContainer) {
            listContainer.innerHTML = `
                <div class="empty-state" style="color: var(--danger);">
                    <div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div>
                    <p>خطأ في تحميل الإشعارات</p>
                    <small style="color: var(--text-light);">الرجاء تحديث الصفحة</small>
                </div>
            `;
        }
    }
}

function createNotificationElement(notification) {
    const element = document.createElement('div');
    element.className = `notification-item ${!notification.is_read ? 'unread' : ''}`;
    element.style.cssText = `
        background: linear-gradient(135deg, var(--bg-card) 0%, var(--bg-secondary) 100%);
        border: 1.5px solid var(--border);
        border-radius: var(--radius-md);
        padding: 16px;
        margin-bottom: 12px;
        transition: all 0.3s ease;
        cursor: pointer;
        position: relative;
        overflow: hidden;
    `;

    // Get icon based on notification type
    const iconInfo = getNotificationIcon(notification.notification_type);
    const timeAgo = formatTimeAgo(notification.created_at);
    const priorityColor = getPriorityColor(notification.priority);

    element.innerHTML = `
        <div style="display: flex; gap: 12px; align-items: flex-start;">
            <!-- Icon -->
            <div style="
                width: 48px;
                height: 48px;
                border-radius: 12px;
                background: ${priorityColor};
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
                font-size: 1.4rem;
                color: white;
            ">
                <i class="${iconInfo.icon}"></i>
            </div>

            <!-- Content -->
            <div style="flex: 1; min-width: 0;">
                <!-- Title (عنوان) -->
                <div style="
                    font-size: 0.95rem;
                    font-weight: 800;
                    color: var(--primary);
                    margin-bottom: 4px;
                    letter-spacing: -0.3px;
                ">
                    ${notification.title}
                </div>

                <!-- Message (الموضوع) -->
                <div style="
                    font-size: 0.9rem;
                    color: var(--text-secondary);
                    margin-bottom: 8px;
                    line-height: 1.5;
                    word-break: break-word;
                ">
                    ${notification.message || ''}
                </div>

                <!-- Footer (الوقت والحالة) -->
                <div style="
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding-top: 8px;
                    border-top: 1px solid var(--border-light);
                    font-size: 0.8rem;
                ">
                    <span style="color: var(--text-light);">
                        <i class="fas fa-clock"></i> ${timeAgo}
                    </span>
                    ${!notification.is_read ? `
                        <span style="
                            background: var(--primary);
                            color: white;
                            padding: 3px 10px;
                            border-radius: 12px;
                            font-weight: 700;
                        ">
                            جديد
                        </span>
                    ` : ''}
                </div>
            </div>

            <!-- Action Buttons -->
            <div style="display: flex; flex-direction: column; gap: 6px; flex-shrink: 0;">
                ${!notification.is_read ? `
                    <button 
                        class="btn btn-small btn-secondary" 
                        onclick="event.stopPropagation(); markNotificationAsRead('${notification.id}')"
                        title="تحديد كمقروء"
                        style="padding: 8px; min-width: 38px; min-height: 38px;">
                        <i class="fas fa-check"></i>
                    </button>
                ` : ''}
                <button 
                    class="btn btn-small btn-danger" 
                    onclick="event.stopPropagation(); deleteNotification('${notification.id}')"
                    title="حذف"
                    style="padding: 8px; min-width: 38px; min-height: 38px;">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </div>
        </div>
    `;

    element.addEventListener('mouseenter', function() {
        this.style.borderColor = 'var(--primary)';
        this.style.boxShadow = 'var(--shadow-md)';
        this.style.transform = 'translateX(-4px)';
    });

    element.addEventListener('mouseleave', function() {
        this.style.borderColor = 'var(--border)';
        this.style.boxShadow = 'none';
        this.style.transform = 'translateX(0)';
    });

    return element;
}

function getPriorityColor(priority) {
    const colors = {
        'high': 'linear-gradient(135deg, var(--danger) 0%, #DC2626 100%)',
        'medium': 'linear-gradient(135deg, var(--warning) 0%, #D97706 100%)',
        'low': 'linear-gradient(135deg, var(--success) 0%, #0891B2 100%)',
        'normal': 'linear-gradient(135deg, var(--primary) 0%, #2563EB 100%)'
    };
    return colors[priority] || colors['normal'];
}

function getNotificationIcon(type) {
    const icons = {
        'payment': { icon: 'fas fa-credit-card', class: 'icon-payment' },
        'attendance': { icon: 'fas fa-calendar-check', class: 'icon-attendance' },
        'subscription': { icon: 'fas fa-bookmark', class: 'icon-subscription' },
        'exam': { icon: 'fas fa-pen-fancy', class: 'icon-exam' },
        'grade': { icon: 'fas fa-star', class: 'icon-exam' },
        'course': { icon: 'fas fa-book', class: 'icon-subscription' },
        'message': { icon: 'fas fa-envelope', class: 'icon-message' },
        'reply': { icon: 'fas fa-reply', class: 'icon-message' },
        'alert': { icon: 'fas fa-exclamation-circle', class: 'icon-alert' },
        'announcement': { icon: 'fas fa-megaphone', class: 'icon-announcement' },
        'general': { icon: 'fas fa-bell', class: 'icon-message' }
    };

    return icons[type] || icons['general'];
}

function formatTimeAgo(timestamp) {
    if (!timestamp) return 'الآن';
    
    const date = new Date(timestamp);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'الآن';
    if (seconds < 3600) return `منذ ${Math.floor(seconds / 60)} دقيقة`;
    if (seconds < 86400) return `منذ ${Math.floor(seconds / 3600)} ساعة`;
    if (seconds < 604800) return `منذ ${Math.floor(seconds / 86400)} يوم`;

    return date.toLocaleDateString('ar-SA');
}

async function markNotificationAsRead(notificationId) {
    try {
        console.log('✏️ Marking notification as read:', notificationId);
        
        const { error } = await supabaseClient
            .from('guardian_notifications')
            .update({ 
                is_read: true, 
                read_at: new Date().toISOString() 
            })
            .eq('id', notificationId);

        if (error) {
            console.error('❌ Error marking notification as read:', error);
            throw error;
        }

        console.log('✅ Notification marked as read');
        // Refresh notifications
        await loadNotifications();

    } catch (error) {
        console.error('❌ Error in markNotificationAsRead:', error);
        showError('خطأ في تحديث الإشعار');
    }
}

async function archiveNotification(notificationId) {
    try {
        // Just delete it since we don't have is_archived column
        console.log('🗑️ Deleting notification:', notificationId);
        
        const { error } = await supabaseClient
            .from('guardian_notifications')
            .delete()
            .eq('id', notificationId);

        if (error) {
            console.error('❌ Error deleting notification:', error);
            throw error;
        }

        console.log('✅ Notification deleted');
        await loadNotifications();

    } catch (error) {
        console.error('❌ Error in archiveNotification:', error);
        showError('خطأ في حذف الإشعار');
    }
}

async function markAllNotificationsAsRead() {
    try {
        console.log('✏️ Marking all notifications as read for guardian:', GUARDIAN_ID);
        
        const { error } = await supabaseClient
            .from('guardian_notifications')
            .update({ 
                is_read: true, 
                read_at: new Date().toISOString() 
            })
            .eq('guardian_id', GUARDIAN_ID)
            .eq('is_read', false);

        if (error) {
            console.error('❌ Error marking all as read:', error);
            throw error;
        }

        console.log('✅ All notifications marked as read');
        await loadNotifications();
        showSuccess('تم تحديد جميع الإشعارات كمقروءة');

    } catch (error) {
        console.error('❌ Error in markAllNotificationsAsRead:', error);
        showError('خطأ في تحديث الإشعارات');
    }
}

async function deleteNotification(notificationId) {
    if (!confirm('هل تريد حذف هذا الإشعار؟')) return;

    try {
        console.log('🗑️ Deleting notification:', notificationId);
        console.log('👤 Guardian ID:', GUARDIAN_ID);
        
        // Check if notification exists
        const { data: checkData, error: checkError } = await supabaseClient
            .from('guardian_notifications')
            .select('id, guardian_id, title')
            .eq('id', notificationId)
            .single();

        if (checkError) {
            console.warn('⚠️ Notification not found:', checkError);
        } else {
            console.log('📋 Found notification:', checkData);
            console.log('  - Guardian ID matches:', checkData?.guardian_id === GUARDIAN_ID);
        }

        // Delete the notification
        const { error, count } = await supabaseClient
            .from('guardian_notifications')
            .delete()
            .eq('id', notificationId);

        if (error) {
            console.error('❌ Error deleting notification:', error);
            console.error('Error code:', error.code);
            console.error('Error message:', error.message);
            showError('خطأ في حذف الإشعار: ' + error.message);
            return;
        }

        console.log('✅ Notification deleted successfully');
        console.log('📊 Deleted count:', count);
        showSuccess('تم حذف الإشعار');
        
        // Add a small delay before reloading
        await new Promise(resolve => setTimeout(resolve, 300));
        await loadNotifications();
    } catch (error) {
        console.error('❌ Error in deleteNotification:', error);
        console.error('Error details:', error);
        showError('خطأ في حذف الإشعار');
    }
}

async function deleteAllNotifications() {
    if (!confirm('هل تريد حذف جميع الإشعارات؟')) return;

    try {
        console.log('🗑️ Deleting all notifications for guardian:', GUARDIAN_ID);
        console.log('🔍 Current guardian_id:', GUARDIAN_ID);
        
        // First, let's see what we're about to delete
        const { data: checkData, error: checkError } = await supabaseClient
            .from('guardian_notifications')
            .select('id, guardian_id, title')
            .eq('guardian_id', GUARDIAN_ID);

        if (!checkError) {
            console.log('📊 Found notifications to delete:', checkData?.length || 0);
            checkData?.forEach(n => console.log('  -', n.id, n.title));
        }

        // Now delete
        const { error, count } = await supabaseClient
            .from('guardian_notifications')
            .delete()
            .eq('guardian_id', GUARDIAN_ID);

        if (error) {
            console.error('❌ Error deleting all notifications:', error);
            console.error('Error code:', error.code);
            console.error('Error message:', error.message);
            console.error('Error hint:', error.hint);
            showError('خطأ في حذف الإشعارات: ' + error.message);
            return;
        }

        console.log('✅ All notifications deleted successfully');
        console.log('📊 Deleted count:', count);
        showSuccess('تم حذف جميع الإشعارات (' + (count || 0) + ')');
        
        // Add a small delay before reloading
        await new Promise(resolve => setTimeout(resolve, 500));
        await loadNotifications();
    } catch (error) {
        console.error('❌ Error in deleteAllNotifications:', error);
        console.error('Error details:', error);
        showError('خطأ في حذف الإشعارات');
    }
}

function updateNotificationBadge(count) {
    try {
        const badge = document.getElementById('notificationCount');
        if (!badge) {
            console.warn('⚠️ Notification badge element not found');
            return;
        }

        if (count > 0) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.style.display = 'flex';
            console.log('📊 Updated notification badge:', count);
        } else {
            badge.style.display = 'none';
            console.log('📊 Cleared notification badge');
        }
    } catch (error) {
        console.error('❌ Error updating badge:', error);
    }
}

// ============================================================================
// Notification Type Handlers
// ============================================================================

function handlePaymentNotification(notification) {
    // TODO: Handle payment-specific actions
    console.log('Payment notification:', notification);
}

function handleAttendanceNotification(notification) {
    // TODO: Handle attendance-specific actions
    console.log('Attendance notification:', notification);
}

function handleSubscriptionNotification(notification) {
    // TODO: Handle subscription-specific actions
    console.log('Subscription notification:', notification);
}

function handleExamNotification(notification) {
    // TODO: Handle exam-specific actions
    console.log('Exam notification:', notification);
}
