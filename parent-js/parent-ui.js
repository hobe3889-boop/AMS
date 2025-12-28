// ============================================================================
// Parent Portal - UI & Message Functions
// ============================================================================

async function handleSendMessage(event) {
    event.preventDefault();

    if (!GUARDIAN_ID || !SELECTED_STUDENT_ID) {
        showError('يرجى اختيار طالب أولاً');
        return;
    }

    try {
        const subject = document.getElementById('messageSubject').value;
        const content = document.getElementById('messageContent').value;
        const messageType = document.getElementById('messageType').value;

        if (!subject.trim() || !content.trim()) {
            showError('يرجى ملء جميع الحقول المطلوبة');
            return;
        }

        const { data, error } = await supabaseClient
            .from('guardian_messages')
            .insert({
                academy_id: ACADEMY_ID,
                guardian_id: GUARDIAN_ID,
                student_id: SELECTED_STUDENT_ID,
                subject: subject,
                message: content,
                message_type: messageType,
                status: 'pending'
            });

        if (error) throw error;

        // Clear form and close modal
        document.getElementById('messageForm').reset();
        closeMessageModal();
        
        // Reload messages
        loadMessages();
        
        showSuccess('تم إرسال الرسالة بنجاح');

    } catch (error) {
        console.error('Error sending message:', error);
        showError('خطأ في إرسال الرسالة');
    }
}

// ============================================================================
// Utility Functions
// ============================================================================

function formatDate(date) {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

function formatCurrency(amount) {
    if (!amount) return '٠٫٠٠ ج.م';
    return new Intl.NumberFormat('ar-EG', {
        style: 'currency',
        currency: 'EGP',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

function getStatusColor(status) {
    const colors = {
        'present': 'var(--secondary)',
        'absent': 'var(--danger)',
        'late': 'var(--warning)',
        'paid': 'var(--secondary)',
        'pending': 'var(--warning)',
        'active': 'var(--secondary)',
        'inactive': 'var(--danger)',
        'completed': 'var(--secondary)'
    };
    return colors[status] || 'var(--text-muted)';
}

function getStatusText(status) {
    const texts = {
        'present': 'حاضر',
        'absent': 'غائب',
        'late': 'متأخر',
        'paid': 'مدفوع',
        'pending': 'قيد الانتظار',
        'active': 'نشط',
        'inactive': 'ملغى',
        'completed': 'مكتمل'
    };
    return texts[status] || status;
}

// ============================================================================
// Export Functions for Reports (Optional)
// ============================================================================

function exportDashboardAsJSON() {
    if (!SELECTED_STUDENT_ID) {
        showError('يرجى اختيار طالب أولاً');
        return;
    }

    const exportData = {
        student: STUDENTS.find(s => s.id === SELECTED_STUDENT_ID),
        exportDate: new Date().toISOString(),
        guardian: GUARDIAN_INFO
    };

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `student-report-${SELECTED_STUDENT_ID}-${Date.now()}.json`;
    link.click();

    showSuccess('تم تنزيل التقرير بنجاح');
}

// ============================================================================
// Print Functions
// ============================================================================

function printDashboard() {
    window.print();
}

// ============================================================================
// Theme Management (Optional)
// ============================================================================

function toggleDarkMode() {
    const isDark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('parentPortalDarkMode', isDark);
}

// Load saved preferences
if (localStorage.getItem('parentPortalDarkMode') === 'true') {
    document.body.classList.add('dark-mode');
}

// ============================================================================
// Accessibility Functions
// ============================================================================

// Add keyboard shortcuts
document.addEventListener('keydown', (event) => {
    // Ctrl/Cmd + N: New message
    if ((event.ctrlKey || event.metaKey) && event.key === 'n') {
        event.preventDefault();
        openMessageModal();
    }

    // Ctrl/Cmd + Shift + R: Refresh
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'R') {
        event.preventDefault();
        location.reload();
    }
});

// ============================================================================
// Notification Sound (Optional)
// ============================================================================

function playNotificationSound() {
    // Create a simple beep sound
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = 800;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
}

// ============================================================================
// Analytics & Tracking (Optional)
// ============================================================================

function trackPageView(pageName) {
    // Log to analytics service
    console.log('Page view:', pageName, new Date().toISOString());
}

function trackEvent(eventName, eventData) {
    // Log event to analytics
    console.log('Event:', eventName, eventData, new Date().toISOString());
}

// ============================================================================
// Session Management
// ============================================================================

let lastActivityTime = Date.now();
const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes

document.addEventListener('mousemove', () => {
    lastActivityTime = Date.now();
});

document.addEventListener('keypress', () => {
    lastActivityTime = Date.now();
});

// Check for session timeout
setInterval(() => {
    const timeSinceLastActivity = Date.now() - lastActivityTime;
    if (timeSinceLastActivity > SESSION_TIMEOUT) {
        showError('انتهت جلسة الدخول الخاصة بك');
        logout();
    }
}, 60000); // Check every minute

// ============================================================================
// Helper Functions for Common Tasks
// ============================================================================

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showSuccess('تم نسخ النص');
    }).catch(() => {
        showError('فشل نسخ النص');
    });
}

function downloadFile(url, filename) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'download';
    link.click();
}

function sendSMS(phone, message) {
    // Integration with SMS service
    console.log('Sending SMS to:', phone, 'Message:', message);
    // TODO: Implement SMS sending
}

function sendEmail(email, subject, body) {
    // Integration with email service
    console.log('Sending email to:', email, 'Subject:', subject);
    // TODO: Implement email sending
}

// ============================================================================
// Advanced Features (Optional)
// ============================================================================

// Generate Student Report
async function generateStudentReport() {
    if (!SELECTED_STUDENT_ID) {
        showError('يرجى اختيار طالب أولاً');
        return;
    }

    try {
        // This would call a backend function to generate a PDF report
        console.log('Generating report for student:', SELECTED_STUDENT_ID);
        showSuccess('جاري إنشاء التقرير...');
        
        // TODO: Implement report generation
    } catch (error) {
        console.error('Error generating report:', error);
        showError('خطأ في إنشاء التقرير');
    }
}

// Compare students (if multiple students)
function compareStudents() {
    if (STUDENTS.length < 2) {
        showError('يرجى اختيار طالبين على الأقل للمقارنة');
        return;
    }

    // TODO: Implement student comparison feature
    console.log('Comparing students');
}

// Schedule meeting with teacher
function scheduleTeacherMeeting() {
    // TODO: Implement meeting scheduling
    console.log('Scheduling teacher meeting');
    showSuccess('يرجى الاتصال بالمدرسة مباشرة لجدولة الاجتماع');
}

// Request teacher feedback
function requestTeacherFeedback() {
    if (!SELECTED_STUDENT_ID) {
        showError('يرجى اختيار طالب أولاً');
        return;
    }

    openMessageModal();
    document.getElementById('messageSubject').value = 'طلب تعليقات حول أداء الطالب';
    document.getElementById('messageType').value = 'inquiry';
}

// ============================================================================
// Mobile Optimizations
// ============================================================================

// Detect if running on mobile
const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

if (isMobile) {
    document.body.classList.add('mobile-view');
    
    // Adjust tap targets for touch devices
    document.querySelectorAll('button, a, .clickable').forEach(element => {
        element.style.minWidth = '44px';
        element.style.minHeight = '44px';
    });
}

// Handle orientation change
window.addEventListener('orientationchange', () => {
    console.log('Orientation changed');
    // Adjust layout if needed
});

// ============================================================================
// Error Handling & Logging
// ============================================================================

window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
    // Could send to error tracking service
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
    // Could send to error tracking service
});

// Log system information
console.log('Parent Portal Loaded');
console.log('Browser:', navigator.userAgent);
console.log('Timestamp:', new Date().toISOString());
