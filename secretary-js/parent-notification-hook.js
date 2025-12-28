// ============================================================================
// Parent Notifications Integration Module
// ============================================================================
// This module handles sending notifications to parents when actions occur
// It should be included in secretary-core.js and teacher dashboard

// ============================================================================
// Initialize Parent Notification System
// ============================================================================

async function initializeParentNotifications() {}

// ============================================================================
// Send Notifications on Payment Creation/Update
// ============================================================================

async function notifyParentOnPayment(paymentId) {
    try {
        const { data: payment, error: fetchError } = await supabaseClient
            .from('payments')
            .select('*, students(full_name, id)')
            .eq('id', paymentId)
            .single();

        if (fetchError) throw fetchError;

        // Notify all guardians of this student
        const { error: notifyError } = await supabaseClient
            .rpc('notify_student_guardians', {
                p_student_id: payment.student_id,
                p_notification_type: 'payment',
                p_action_type: payment.status === 'paid' ? 'completed' : 'updated',
                p_title: 'تحديث الدفعة',
                p_message: `تم ${payment.status === 'paid' ? 'استقبال' : 'تحديث'} دفعة بقيمة ${payment.amount} د.أ`,
                p_related_id: paymentId,
                p_related_type: 'payment',
                p_metadata: jsonb_build_object(
                    'amount', payment.amount,
                    'status', payment.status,
                    'payment_method', payment.payment_method,
                    'payment_date', payment.payment_date
                ),
                p_priority: payment.status === 'pending' ? 'high' : 'normal'
            });

        if (notifyError) {
            console.warn('⚠️ Failed to notify parents on payment:', notifyError);
        } else {        }

    } catch (error) {
        console.error('❌ Error notifying parent on payment:', error);
    }
}

// ============================================================================
// Send Notifications on Subscription Creation/Update
// ============================================================================

async function notifyParentOnSubscription(subscriptionId) {
    try {
        const { data: subscription, error: fetchError } = await supabaseClient
            .from('subscriptions')
            .select('*, courses(name), students(full_name)')
            .eq('id', subscriptionId)
            .single();

        if (fetchError) throw fetchError;

        const { error: notifyError } = await supabaseClient
            .rpc('notify_student_guardians', {
                p_student_id: subscription.student_id,
                p_notification_type: 'subscription',
                p_action_type: subscription.status === 'active' ? 'created' : 'updated',
                p_title: 'تحديث الاشتراك',
                p_message: `تم ${subscription.status === 'active' ? 'تسجيل' : 'تعديل'} الطالب في الدورة: ${subscription.courses?.name}`,
                p_related_id: subscriptionId,
                p_related_type: 'subscription',
                p_metadata: jsonb_build_object(
                    'course_name', subscription.courses?.name,
                    'status', subscription.status,
                    'subscribed_at', subscription.subscribed_at
                ),
                p_priority: 'normal'
            });

        if (notifyError) {
            console.warn('⚠️ Failed to notify parents on subscription:', notifyError);
        } else {        }

    } catch (error) {
        console.error('❌ Error notifying parent on subscription:', error);
    }
}

// ============================================================================
// Send Notifications on Attendance Creation/Update
// ============================================================================

async function notifyParentOnAttendance(attendanceId, source = 'attendance') {
    try {
        let query;
        
        if (source === 'attendances') {
            query = supabaseClient
                .from('attendances')
                .select('*, students(full_name), courses(name)')
                .eq('id', attendanceId);
        } else {
            query = supabaseClient
                .from('attendance')
                .select('*, students(full_name), courses(name)')
                .eq('id', attendanceId);
        }

        const { data: attendance, error: fetchError } = await query.single();

        if (fetchError) throw fetchError;

        const statusText = attendance.status === 'present' ? 'حاضر' :
                          attendance.status === 'absent' ? 'غائب' : 'متأخر';

        const { error: notifyError } = await supabaseClient
            .rpc('notify_student_guardians', {
                p_student_id: attendance.student_id,
                p_notification_type: 'attendance',
                p_action_type: 'updated',
                p_title: 'تحديث الحضور',
                p_message: `تم تسجيل الطالب كـ ${statusText} في ${new Date(attendance.date || attendance.attendance_date).toLocaleDateString('ar-SA')}`,
                p_related_id: attendanceId,
                p_related_type: 'attendance',
                p_metadata: jsonb_build_object(
                    'status', attendance.status,
                    'date', attendance.date || attendance.attendance_date,
                    'course_name', attendance.courses?.name,
                    'notes', attendance.notes
                ),
                p_priority: attendance.status === 'absent' ? 'high' : 'normal'
            });

        if (notifyError) {
            console.warn('⚠️ Failed to notify parents on attendance:', notifyError);
        } else {        }

    } catch (error) {
        console.error('❌ Error notifying parent on attendance:', error);
    }
}

// ============================================================================
// Send Notifications on Exam Score
// ============================================================================

async function notifyParentOnExamScore(examScoreId) {
    try {
        const { data: examScore, error: fetchError } = await supabaseClient
            .from('exam_scores')
            .select('*, exams(title, max_score), students(full_name)')
            .eq('id', examScoreId)
            .single();

        if (fetchError) throw fetchError;

        const percentage = Math.round((examScore.score / examScore.exams.max_score) * 100);
        let performanceLevel = 'ممتاز';
        let priority = 'low';

        if (percentage < 60) {
            performanceLevel = 'ضعيف';
            priority = 'high';
        } else if (percentage < 70) {
            performanceLevel = 'جيد';
            priority = 'normal';
        } else if (percentage < 80) {
            performanceLevel = 'جيد جداً';
            priority = 'normal';
        }

        const { error: notifyError } = await supabaseClient
            .rpc('notify_student_guardians', {
                p_student_id: examScore.student_id,
                p_notification_type: 'exam',
                p_action_type: 'created',
                p_title: 'نتائج الامتحان',
                p_message: `حصل الطالب على ${examScore.score}/${examScore.exams.max_score} (${percentage}%) في ${examScore.exams.title}`,
                p_related_id: examScoreId,
                p_related_type: 'exam',
                p_metadata: jsonb_build_object(
                    'score', examScore.score,
                    'max_score', examScore.exams.max_score,
                    'percentage', percentage,
                    'exam_title', examScore.exams.title,
                    'exam_date', examScore.exam_date,
                    'performance_level', performanceLevel
                ),
                p_priority: priority
            });

        if (notifyError) {
            console.warn('⚠️ Failed to notify parents on exam score:', notifyError);
        } else {        }

    } catch (error) {
        console.error('❌ Error notifying parent on exam score:', error);
    }
}

// ============================================================================
// Hook into Existing Save Functions
// ============================================================================

// Override savePayment to include parent notification
const originalSavePayment = window.savePayment || function() {};

window.savePayment = async function() {
    try {
        // Call original save function
        await originalSavePayment.apply(this, arguments);

        // Get the last inserted payment ID from the form
        const studentSelect = document.getElementById('paymentStudentId');
        const amountInput = document.getElementById('paymentAmount');
        
        if (studentSelect && amountInput) {
            // Notify parents
            // The payment ID will be retrieved after the insert        }

    } catch (error) {
        console.error('Error in savePayment:', error);
    }
};

// ============================================================================
// Batch Notification Functions
// ============================================================================

async function notifyParentsOfMultiplePayments(paymentIds) {
    try {
        for (const paymentId of paymentIds) {
            await notifyParentOnPayment(paymentId);
        }    } catch (error) {
        console.error('Error in batch notification:', error);
    }
}

async function notifyParentsOfMultipleAttendances(attendanceIds) {
    try {
        for (const attendanceId of attendanceIds) {
            await notifyParentOnAttendance(attendanceId);
        }    } catch (error) {
        console.error('Error in batch attendance notification:', error);
    }
}

// ============================================================================
// Retrieve Parent Notification Count
// ============================================================================

async function getParentUnreadNotificationCount(guardianId) {
    try {
        const { count, error } = await supabaseClient
            .from('guardian_notifications')
            .select('id', { count: 'exact' })
            .eq('guardian_id', guardianId)
            .eq('is_read', false)
            .eq('is_archived', false);

        if (error) throw error;

        return count || 0;

    } catch (error) {
        console.error('Error retrieving notification count:', error);
        return 0;
    }
}

// ============================================================================
// Real-time Notification Broadcast
// ============================================================================

function setupParentNotificationBroadcast() {
    if (!window.supabaseClient) return;

    // Listen for new notifications created for all guardians
    const subscription = window.supabaseClient
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'guardian_notifications'
        }, (payload) => {            // Could trigger browser notifications here
            if (Notification.permission === 'granted') {
                new Notification('إشعار جديد للأولياء', {
                    body: payload.new.message,
                    icon: '/images/notification-icon.png'
                });
            }
        })
        .subscribe();

    return subscription;
}

// Request notification permission
if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    Notification.requestPermission();
}

// ============================================================================
// Export Functions
// ============================================================================

window.notifyParentOnPayment = notifyParentOnPayment;
window.notifyParentOnSubscription = notifyParentOnSubscription;
window.notifyParentOnAttendance = notifyParentOnAttendance;
window.notifyParentOnExamScore = notifyParentOnExamScore;
window.notifyParentsOfMultiplePayments = notifyParentsOfMultiplePayments;
window.notifyParentsOfMultipleAttendances = notifyParentsOfMultipleAttendances;
window.getParentUnreadNotificationCount = getParentUnreadNotificationCount;
window.setupParentNotificationBroadcast = setupParentNotificationBroadcast;