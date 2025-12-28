// ============================================================================
// Parent Portal - Data Loading Module
// ============================================================================
// Handles loading all student-related data

async function loadDashboard() {
    if (!GUARDIAN_ID || !SELECTED_STUDENT_ID) return;

    try {
        const container = document.getElementById('dashboardCards');
        container.innerHTML = '<div class="loading"><div class="spinner"></div>جاري التحميل...</div>';

        // Fetch all dashboard data in parallel
        const [
            { data: student },
            { data: attendance },
            { data: payments },
            { data: subscriptions },
            { data: exams }
        ] = await Promise.all([
            supabaseClient
                .from('students')
                .select('*')
                .eq('id', SELECTED_STUDENT_ID)
                .single(),
            
            supabaseClient
                .from('attendance')
                .select('*')
                .eq('student_id', SELECTED_STUDENT_ID)
                .order('attendance_date', { ascending: false })
                .limit(1),
            
            supabaseClient
                .from('payments')
                .select('*')
                .eq('student_id', SELECTED_STUDENT_ID)
                .order('created_at', { ascending: false })
                .limit(1),
            
            supabaseClient
                .from('subscriptions')
                .select('*, courses(name)')
                .eq('student_id', SELECTED_STUDENT_ID)
                .eq('status', 'active'),
            
            supabaseClient
                .from('exam_scores')
                .select('*, exams(title, max_score)')
                .eq('student_id', SELECTED_STUDENT_ID)
                .order('exam_date', { ascending: false })
                .limit(1)
        ]);

        // Count unread notifications
        const { count: unreadCount } = await supabaseClient
            .from('guardian_notifications')
            .select('id', { count: 'exact' })
            .eq('guardian_id', GUARDIAN_ID)
            .eq('is_read', false)
            .eq('is_archived', false);

        container.innerHTML = '';

        // Student Info Card
        container.appendChild(createDashboardCard({
            title: 'معلومات الطالب',
            icon: 'fas fa-user-graduate',
            content: `
                <p><strong>الاسم:</strong> ${student?.full_name || 'N/A'}</p>
                <p><strong>البريد الإلكتروني:</strong> ${student?.email || 'N/A'}</p>
                <p><strong>رقم الهاتف:</strong> ${student?.phone || 'N/A'}</p>
                <p><strong>تاريخ الميلاد:</strong> ${student?.birthdate ? new Date(student.birthdate).toLocaleDateString('ar-SA') : 'N/A'}</p>
            `
        }));

        // Attendance Status Card
        const attendanceStatus = attendance?.[0]?.status || 'N/A';
        container.appendChild(createDashboardCard({
            title: 'آخر حضور',
            icon: 'fas fa-calendar-check',
            content: `
                <div class="card-stats">
                    <div class="stat">
                        <div class="stat-value">${attendanceStatus === 'present' ? '✓' : '✗'}</div>
                        <div class="stat-label">${
                            attendanceStatus === 'present' ? 'حاضر' : 
                            attendanceStatus === 'absent' ? 'غائب' :
                            attendanceStatus === 'late' ? 'متأخر' : 'N/A'
                        }</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${attendance?.[0]?.attendance_date ? new Date(attendance[0].attendance_date).toLocaleDateString('ar-SA') : '-'}</div>
                        <div class="stat-label">التاريخ</div>
                    </div>
                </div>
            `,
            badge: {
                text: attendanceStatus === 'present' ? 'حاضر' : attendanceStatus === 'absent' ? 'غائب' : 'متأخر',
                class: attendanceStatus === 'present' ? 'badge-success' : attendanceStatus === 'absent' ? 'badge-danger' : 'badge-warning'
            }
        }));

        // Payment Status Card
        const paymentStatus = payments?.[0]?.status || 'N/A';
        container.appendChild(createDashboardCard({
            title: 'آخر دفعة',
            icon: 'fas fa-credit-card',
            content: `
                <div class="card-stats">
                    <div class="stat">
                        <div class="stat-value">${formatCurrency(payments?.[0]?.amount) || '٠٫٠٠ ج.م'}</div>
                        <div class="stat-label">المبلغ</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${payments?.[0]?.payment_date ? new Date(payments[0].payment_date).toLocaleDateString('ar-SA') : '-'}</div>
                        <div class="stat-label">التاريخ</div>
                    </div>
                </div>
            `,
            badge: {
                text: paymentStatus === 'paid' ? 'مدفوع' : paymentStatus === 'pending' ? 'قيد الانتظار' : 'مرفوض',
                class: paymentStatus === 'paid' ? 'badge-success' : paymentStatus === 'pending' ? 'badge-warning' : 'badge-danger'
            }
        }));

        // Subscriptions Card
        container.appendChild(createDashboardCard({
            title: 'الاشتراكات النشطة',
            icon: 'fas fa-bookmark',
            content: `
                <div class="card-stats">
                    <div class="stat">
                        <div class="stat-value">${subscriptions?.length || 0}</div>
                        <div class="stat-label">دورات مشترك فيها</div>
                    </div>
                </div>
                ${subscriptions && subscriptions.length > 0 ? `
                    <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid var(--border);">
                        ${subscriptions.slice(0, 3).map(sub => `
                            <div style="padding: 5px 0; font-size: 0.9rem; color: var(--text-muted);">
                                • ${sub.courses?.name || 'دورة'}
                            </div>
                        `).join('')}
                    </div>
                ` : ''}
            `,
            badge: {
                text: `${subscriptions?.length || 0} اشتراك`,
                class: 'badge-info'
            }
        }));

        // Exam Performance Card
        const examScore = exams?.[0]?.score || 0;
        const maxScore = exams?.[0]?.exams?.max_score || 100;
        const percentage = Math.round((examScore / maxScore) * 100);

        container.appendChild(createDashboardCard({
            title: 'آخر امتحان',
            icon: 'fas fa-pen-fancy',
            content: `
                <div class="card-stats">
                    <div class="stat">
                        <div class="stat-value">${examScore}/${maxScore}</div>
                        <div class="stat-label">الدرجة</div>
                    </div>
                    <div class="stat">
                        <div class="stat-value">${percentage}%</div>
                        <div class="stat-label">النسبة</div>
                    </div>
                </div>
            `,
            badge: {
                text: percentage >= 80 ? 'ممتاز' : percentage >= 70 ? 'جيد جداً' : percentage >= 60 ? 'جيد' : 'ضعيف',
                class: percentage >= 80 ? 'badge-success' : percentage >= 70 ? 'badge-info' : percentage >= 60 ? 'badge-warning' : 'badge-danger'
            }
        }));

        // Notifications Card
        container.appendChild(createDashboardCard({
            title: 'الإشعارات',
            icon: 'fas fa-bell',
            content: `
                <div class="card-stats">
                    <div class="stat">
                        <div class="stat-value">${unreadCount || 0}</div>
                        <div class="stat-label">إشعارات جديدة</div>
                    </div>
                </div>
                <button class="btn btn-primary" style="width: 100%; margin-top: 15px;" onclick="switchTab('notifications')">
                    عرض الإشعارات
                </button>
            `,
            badge: {
                text: unreadCount > 0 ? 'جديد' : 'محدثة',
                class: unreadCount > 0 ? 'badge-danger' : 'badge-info'
            }
        }));

    } catch (error) {
        console.error('Error loading dashboard:', error);
        showError('خطأ في تحميل لوحة التحكم');
    }
}

function createDashboardCard(options) {
    const card = document.createElement('div');
    card.className = 'card slideIn';

    const header = options.badge ? `
        <div class="card-header">
            <div>
                <i class="${options.icon}"></i>
                <span style="margin-right: 10px;">${options.title}</span>
            </div>
            <span class="card-badge ${options.badge.class}">${options.badge.text}</span>
        </div>
    ` : `
        <div class="card-header">
            <div>
                <i class="${options.icon}"></i>
                <span style="margin-right: 10px;">${options.title}</span>
            </div>
        </div>
    `;

    card.innerHTML = header + `
        <div class="card-content">
            ${options.content}
        </div>
    `;

    return card;
}

// ============================================================================
// Load Attendance Data
// ============================================================================

async function loadAttendance() {
    if (!SELECTED_STUDENT_ID) return;

    try {
        const tbody = document.getElementById('attendanceTableBody');
        tbody.innerHTML = '<tr><td colspan="4" class="loading"><div class="spinner"></div>جاري التحميل...</td></tr>';

        const { data, error } = await supabaseClient
            .from('attendance')
            .select('*, courses(name)')
            .eq('student_id', SELECTED_STUDENT_ID)
            .order('attendance_date', { ascending: false })
            .limit(30);

        if (error) throw error;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 30px; color: var(--text-muted);">لا توجد سجلات حضور</td></tr>';
            return;
        }

        tbody.innerHTML = data.map(record => `
            <tr>
                <td>${new Date(record.attendance_date).toLocaleDateString('ar-SA')}</td>
                <td>
                    <span class="card-badge ${
                        record.status === 'present' ? 'badge-success' :
                        record.status === 'absent' ? 'badge-danger' :
                        'badge-warning'
                    }">
                        ${
                            record.status === 'present' ? 'حاضر' :
                            record.status === 'absent' ? 'غائب' :
                            'متأخر'
                        }
                    </span>
                </td>
                <td>${record.courses?.name || 'N/A'}</td>
                <td>${record.notes || '-'}</td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading attendance:', error);
        showError('خطأ في تحميل سجل الحضور');
    }
}

// ============================================================================
// Load Payments Data
// ============================================================================

async function loadPayments() {
    if (!SELECTED_STUDENT_ID) return;

    try {
        const tbody = document.getElementById('paymentsTableBody');
        tbody.innerHTML = '<tr><td colspan="5" class="loading"><div class="spinner"></div>جاري التحميل...</td></tr>';

        const { data, error } = await supabaseClient
            .from('payments')
            .select('*, courses(name)')
            .eq('student_id', SELECTED_STUDENT_ID)
            .order('created_at', { ascending: false })
            .limit(30);

        if (error) throw error;

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 30px; color: var(--text-muted);">لا توجد دفعات</td></tr>';
            return;
        }

        tbody.innerHTML = data.map(payment => `
            <tr>
                <td>${new Date(payment.payment_date).toLocaleDateString('ar-SA')}</td>
                <td>${formatCurrency(payment.amount)}</td>
                <td>
                    <span class="card-badge ${
                        payment.status === 'paid' ? 'badge-success' :
                        payment.status === 'pending' ? 'badge-warning' :
                        'badge-danger'
                    }">
                        ${
                            payment.status === 'paid' ? 'مدفوع' :
                            payment.status === 'pending' ? 'قيد الانتظار' :
                            'مرفوض'
                        }
                    </span>
                </td>
                <td>${payment.payment_method === 'cash' ? 'نقداً' : payment.payment_method === 'transfer' ? 'تحويل' : 'آخر'}</td>
                <td>${payment.courses?.name || 'N/A'}</td>
            </tr>
        `).join('');

    } catch (error) {
        console.error('Error loading payments:', error);
        showError('خطأ في تحميل الدفعات');
    }
}

// ============================================================================
// Load Subscriptions Data
// ============================================================================

async function loadSubscriptions() {
    if (!SELECTED_STUDENT_ID) return;

    try {
        const container = document.getElementById('subscriptionsList');
        container.innerHTML = '<div class="loading"><div class="spinner"></div>جاري التحميل...</div>';

        const { data, error } = await supabaseClient
            .from('subscriptions')
            .select('*, courses(name, description, price, start_date, end_date)')
            .eq('student_id', SELECTED_STUDENT_ID)
            .order('created_at', { ascending: false });

        if (error) throw error;

        if (data.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon"><i class="fas fa-bookmark"></i></div>
                    <p>لا توجد اشتراكات</p>
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'cards-grid';

        data.forEach(subscription => {
            const card = document.createElement('div');
            card.className = 'card';

            const course = subscription.courses;
            const statusClass = subscription.status === 'active' ? 'badge-success' : 'badge-danger';
            const statusText = subscription.status === 'active' ? 'نشط' : 'ملغى';

            card.innerHTML = `
                <div class="card-header">
                    <div>
                        <div class="card-title">${course?.name || 'دورة'}</div>
                    </div>
                    <span class="card-badge ${statusClass}">${statusText}</span>
                </div>
                <div class="card-content">
                    <p><strong>السعر:</strong> ${formatCurrency(course?.price)}</p>
                    <p><strong>تاريخ الاشتراك:</strong> ${new Date(subscription.subscribed_at).toLocaleDateString('ar-SA')}</p>
                    <p><strong>الحالة:</strong> ${subscription.status === 'active' ? 'مشترك حالياً' : 'غير مشترك'}</p>
                    ${course?.description ? `<p><small>${course.description}</small></p>` : ''}
                </div>
            `;

            grid.appendChild(card);
        });

        container.appendChild(grid);

    } catch (error) {
        console.error('Error loading subscriptions:', error);
        showError('خطأ في تحميل الاشتراكات');
    }
}

// ============================================================================
// Load Exams Data
// ============================================================================

async function loadExams() {
    if (!SELECTED_STUDENT_ID) return;

    try {
        const container = document.getElementById('examsList');
        container.innerHTML = '<div class="loading"><div class="spinner"></div>جاري التحميل...</div>';

        const { data, error } = await supabaseClient
            .from('exam_scores')
            .select('*, exams(title, description, max_score, exam_type)')
            .eq('student_id', SELECTED_STUDENT_ID)
            .order('exam_date', { ascending: false })
            .limit(12);

        if (error) throw error;

        if (data.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon"><i class="fas fa-pen-fancy"></i></div>
                    <p>لا توجد درجات امتحانات</p>
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        data.forEach(score => {
            const exam = score.exams;
            const percentage = Math.round((score.score / exam.max_score) * 100);
            let badgeClass = 'badge-success';
            let badgeText = 'ممتاز';

            if (percentage < 60) {
                badgeClass = 'badge-danger';
                badgeText = 'ضعيف';
            } else if (percentage < 70) {
                badgeClass = 'badge-warning';
                badgeText = 'جيد';
            } else if (percentage < 80) {
                badgeClass = 'badge-info';
                badgeText = 'جيد جداً';
            }

            const card = document.createElement('div');
            card.className = 'card slideIn';
            card.innerHTML = `
                <div class="card-header">
                    <div>
                        <div class="card-title">${exam?.title || 'امتحان'}</div>
                    </div>
                    <span class="card-badge ${badgeClass}">${badgeText}</span>
                </div>
                <div class="card-content">
                    <div class="card-stats">
                        <div class="stat">
                            <div class="stat-value">${score.score}/${exam.max_score}</div>
                            <div class="stat-label">الدرجة</div>
                        </div>
                        <div class="stat">
                            <div class="stat-value">${percentage}%</div>
                            <div class="stat-label">النسبة</div>
                        </div>
                    </div>
                    <p style="margin-top: 15px; padding-top: 15px; border-top: 1px solid var(--border); color: var(--text-muted); font-size: 0.9rem;">
                        <strong>التاريخ:</strong> ${new Date(score.exam_date).toLocaleDateString('ar-SA')}
                    </p>
                </div>
            `;

            container.appendChild(card);
        });

    } catch (error) {
        console.error('Error loading exams:', error);
        showError('خطأ في تحميل الامتحانات');
    }
}

// ============================================================================
// Load Messages Data
// ============================================================================

async function loadMessages() {
    if (!GUARDIAN_ID || !SELECTED_STUDENT_ID) return;

    try {
        const container = document.getElementById('messagesList');
        container.innerHTML = '<div class="loading"><div class="spinner"></div>جاري التحميل...</div>';

        const { data, error } = await supabaseClient
            .from('guardian_messages')
            .select('*')
            .eq('guardian_id', GUARDIAN_ID)
            .eq('student_id', SELECTED_STUDENT_ID)
            .order('created_at', { ascending: false })
            .limit(50);

        if (error) throw error;

        if (data.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon"><i class="fas fa-envelope"></i></div>
                    <p>لا توجد رسائل</p>
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        data.forEach(message => {
            const messageEl = document.createElement('div');
            messageEl.style.cssText = `
                background: var(--bg-card);
                padding: 15px;
                border-radius: 8px;
                margin-bottom: 15px;
                border: 1px solid var(--border);
            `;

            const statusBadge = message.status === 'replied' ? '✓ تمت الإجابة' :
                              message.status === 'resolved' ? '✓✓ تم الحل' :
                              message.status === 'closed' ? '✗ مغلقة' :
                              '⏳ قيد الانتظار';

            messageEl.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <div>
                        <strong>${message.subject || 'بدون موضوع'}</strong>
                        <div style="font-size: 0.85rem; color: var(--text-light); margin-top: 3px;">
                            ${new Date(message.created_at).toLocaleDateString('ar-SA')}
                        </div>
                    </div>
                    <span class="card-badge" style="background: ${
                        message.status === 'replied' ? 'var(--secondary)' :
                        message.status === 'resolved' ? 'var(--secondary)' :
                        message.status === 'closed' ? 'var(--text-muted)' :
                        'var(--warning)'
                    }; color: var(--text-primary);">
                        ${statusBadge}
                    </span>
                </div>
                <div style="color: var(--text-muted); margin-bottom: 10px; padding: 10px; background: var(--bg-secondary); border-radius: 4px;">
                    ${message.message}
                </div>
                ${message.reply_message ? `
                    <div style="background: var(--secondary-light); padding: 10px; border-radius: 4px; border-right: 4px solid var(--secondary); color: var(--secondary-dark);">
                        <strong>الرد:</strong><br>
                        ${message.reply_message}<br>
                        <small style="color: var(--text-muted); margin-top: 8px; display: block;">
                            ${new Date(message.replied_at).toLocaleDateString('ar-SA')}
                        </small>
                    </div>
                ` : ''}
            `;

            container.appendChild(messageEl);
        });

    } catch (error) {
        console.error('Error loading messages:', error);
        showError('خطأ في تحميل الرسائل');
    }
}
