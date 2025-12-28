// ============================================================================
// DASHBOARD TAB - Complete dashboard with statistics, charts, and activity
// ============================================================================

// === Global State ===
let dashboardCharts = {
  revenue: null,
  students: null,
  courses: null,
  subscriptionStatus: null,
  paymentTrend: null
};

let dashboardRefreshInterval = null;

/**
 * Main function to load all dashboard data
 */
async function loadDashboardData() {
  try {
    // Normalize academy id from multiple possible sources.
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id') || window.ACADEMYID || null;
    if (!academyId) {
      console.error('❌ Academy ID not set');
      return;
    }

    // Ensure a consistent global name for other modules
    window.currentAcademyId = academyId;

    // Load data only if not cached
    const now = Date.now();
    const needsRefresh = !window.students || window.students.length === 0 ||
                         !window.courses || window.courses.length === 0 ||
                         (window.dataCache.students && (now - window.dataCache.students.timestamp) > CACHE_DURATION);
    
    if (needsRefresh) {
      await loadAllDataForDashboard();
    }
    
    await loadDashboardStats();
    initCharts();

    // Load recent activity
    await loadRecentActivity();
    
    // Load and monitor admin messages
    await loadAdminMessages();
    
    // Setup realtime listener for admin messages (new messages from admin)
    setupAdminMessagesListener();

    // Setup auto-refresh (every 5 minutes - reduced frequency to prevent excessive requests)
    if (dashboardRefreshInterval) clearInterval(dashboardRefreshInterval);
    dashboardRefreshInterval = setInterval(() => {
      // Only refresh activity, not all data
      if (typeof loadRecentActivity === 'function') {
        loadRecentActivity();
      }
    }, 5 * 60 * 1000); // 5 minutes instead of 60 seconds
  } catch (error) {
    console.error('❌ Error loading dashboard:', error);
    showStatus('خطأ في تحميل لوحة التحكم', 'error');
  }
}

/**
 * Load all academy data for dashboard calculations
 */
async function loadAllDataForDashboard() {
  try {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    
    if (!academyId) {
      console.error('❌ Academy ID not found!');
      showStatus('خطأ: لم يتم تحديد الأكاديمية', 'error');
      return;
    }

    console.log('🔄 Loading all data for academy:', academyId);
    
    // Use existing data loading functions which handle cache automatically
    // These functions check cache internally and only load if needed
    const loadPromises = [];
    
    if (typeof loadStudents === 'function') {
      loadPromises.push(loadStudents(false).then(() => ({ type: 'students', success: true })));
    }
    if (typeof loadCourses === 'function') {
      loadPromises.push(loadCourses(false).then(() => ({ type: 'courses', success: true })));
    }
    if (typeof loadSubscriptions === 'function') {
      loadPromises.push(loadSubscriptions(false).then(() => ({ type: 'subscriptions', success: true })));
    }
    if (typeof loadPayments === 'function') {
      loadPromises.push(loadPayments(false).then(() => ({ type: 'payments', success: true })));
    }
    if (typeof loadAttendance === 'function') {
      loadPromises.push(loadAttendance(false).then(() => ({ type: 'attendances', success: true })));
    }
    
    // Wait for all loads to complete
    await Promise.all(loadPromises);
    
    // Load teachers separately (no cache for teachers)
    if (typeof loadTeachers === 'function') {
      await loadTeachers();
    }
    
    console.log('✅ Dashboard data loaded');
  } catch (error) {
    console.error('❌ Error loading dashboard data:', error);
    showStatus('خطأ في تحميل بيانات لوحة التحكم', 'error');
  }
}

// Helper function to check if data needs refresh (used by switchTab)
function needsDataRefresh(dataType) {
  const cache = window.dataCache[dataType];
  if (!cache) return true;
  
  const now = Date.now();
  const isStale = (now - cache.timestamp) > CACHE_DURATION;
  const isEmpty = !window[dataType] || window[dataType].length === 0;
  
  return isEmpty || isStale;
}

/*
// OLD CODE - removed to reduce requests
async function loadAllDataForDashboard_OLD() {
  try {
    const [studentsRes, coursesRes, subscriptionsRes, paymentsRes, attendancesRes, teachersRes] = await Promise.all([
      window.supabaseClient
        .from('students')
        .select('*')
        .eq('academy_id', academyId),
      window.supabaseClient
        .from('courses')
        .select('*')
        .eq('academy_id', academyId),
      window.supabaseClient
        .from('subscriptions')
        .select('*')
        .eq('academy_id', academyId),
      window.supabaseClient
        .from('payments')
        .select('*')
        .eq('academy_id', academyId),
      window.supabaseClient
        .from('attendances')
        .select('*')
        .eq('academy_id', academyId)
        .gte('date', new Date(new Date().setDate(new Date().getDate() - 30)).toISOString()),
      window.supabaseClient
        .from('profiles')
        .select('*')
        .eq('academy_id', academyId)
        .eq('role', 'teacher')
    ]);

    // Store data globally with error handling
    // Use new data if available, otherwise keep existing
    if (studentsRes.data && studentsRes.data.length > 0) {
      window.students = studentsRes.data;
    } else if (!window.students || window.students.length === 0) {
      window.students = [];
    }
    
    // Handle courses data with detailed logging
    if (coursesRes.error) {
      console.error('❌ Courses query error:', coursesRes.error);
      console.error('❌ Error code:', coursesRes.error.code);
      console.error('❌ Error message:', coursesRes.error.message);
      console.error('❌ Error details:', coursesRes.error.details);
      console.error('❌ Error hint:', coursesRes.error.hint);
      
      // Try to use existing data if available
      if (window.courses && window.courses.length > 0) {
        console.log('⚠️ Using existing courses data due to error:', window.courses.length);
      } else {
        // Try to load using secretary-core.js function
        console.log('🔄 Trying loadCoursesData from secretary-core.js...');
        if (typeof loadCoursesData === 'function') {
          try {
            await loadCoursesData();
            if (window.courses && window.courses.length > 0) {
              console.log('✅ Courses loaded from secretary-core.js:', window.courses.length);
            } else {
              window.courses = [];
              console.log('❌ loadCoursesData also returned empty');
            }
          } catch (e) {
            console.error('❌ Error in loadCoursesData:', e);
            window.courses = [];
          }
        } else {
          window.courses = [];
          console.log('❌ No courses data available and loadCoursesData not found');
        }
      }
    } else if (coursesRes.data) {
      if (coursesRes.data.length > 0) {
        window.courses = coursesRes.data;
        console.log('✅ Courses loaded from query:', coursesRes.data.length);
        console.log('✅ Courses data sample:', coursesRes.data.slice(0, 2));
      } else {
        // Empty result - try to use existing data or loadCoursesData
        if (window.courses && window.courses.length > 0) {
          console.log('⚠️ Query returned empty, keeping existing courses data:', window.courses.length);
        } else {
          // Try loadCoursesData
          console.log('🔄 Query returned empty, trying loadCoursesData...');
          if (typeof loadCoursesData === 'function') {
            try {
              await loadCoursesData();
              if (window.courses && window.courses.length > 0) {
                console.log('✅ Courses loaded from secretary-core.js:', window.courses.length);
              } else {
                window.courses = [];
                console.log('⚠️ Query returned empty array and loadCoursesData also empty');
              }
            } catch (e) {
              console.error('❌ Error in loadCoursesData:', e);
              window.courses = [];
            }
          } else {
            window.courses = [];
            console.log('⚠️ Query returned empty array and no existing data');
          }
        }
      }
    } else {
      // Null/undefined result - try loadCoursesData
      if (window.courses && window.courses.length > 0) {
        console.log('⚠️ Query returned null, keeping existing courses data:', window.courses.length);
      } else {
        console.log('🔄 Query returned null, trying loadCoursesData...');
        if (typeof loadCoursesData === 'function') {
          try {
            await loadCoursesData();
            if (window.courses && window.courses.length > 0) {
              console.log('✅ Courses loaded from secretary-core.js:', window.courses.length);
            } else {
              window.courses = [];
              console.log('⚠️ Courses query returned null/undefined and loadCoursesData empty');
            }
          } catch (e) {
            console.error('❌ Error in loadCoursesData:', e);
            window.courses = [];
          }
        } else {
          window.courses = [];
          console.log('⚠️ Courses query returned null/undefined');
        }
      }
    }
    
    if (subscriptionsRes.data && subscriptionsRes.data.length > 0) {
      window.subscriptions = subscriptionsRes.data;
    } else if (!window.subscriptions || window.subscriptions.length === 0) {
      window.subscriptions = subscriptionsRes.data || [];
    }
    
    if (paymentsRes.data) {
      window.payments = paymentsRes.data;
    } else if (!window.payments) {
      window.payments = [];
    }
    
    if (attendancesRes.data) {
      window.attendances = attendancesRes.data;
    } else if (!window.attendances) {
      window.attendances = [];
    }
    
    if (teachersRes.data) {
      window.teachers = teachersRes.data;
    } else if (!window.teachers) {
      window.teachers = [];
    }

    // Log errors if any with full details
    if (studentsRes.error) {
      console.error('❌ Error loading students:', studentsRes.error);
      console.error('❌ Students error details:', JSON.stringify(studentsRes.error, null, 2));
      showStatus('خطأ في تحميل الطلاب', 'error');
    }
    if (coursesRes.error) {
      console.error('❌ Error loading courses:', coursesRes.error);
      console.error('❌ Courses error details:', JSON.stringify(coursesRes.error, null, 2));
      console.error('❌ Courses error code:', coursesRes.error?.code);
      console.error('❌ Courses error message:', coursesRes.error?.message);
      console.error('❌ Courses error hint:', coursesRes.error?.hint);
      showStatus('خطأ في تحميل الكورسات', 'error');
    } else {
      console.log('✅ Courses query successful, data:', coursesRes.data);
    }
    if (subscriptionsRes.error) {
      console.error('❌ Error loading subscriptions:', subscriptionsRes.error);
    }
    if (paymentsRes.error) {
      console.error('❌ Error loading payments:', paymentsRes.error);
    }
    if (attendancesRes.error) {
      console.error('❌ Error loading attendances:', attendancesRes.error);
    }
    if (teachersRes.error) {
      console.error('❌ Error loading teachers:', teachersRes.error);
    }

    console.log('✅ All data loaded:', {
      students: window.students.length,
      courses: window.courses.length,
      subscriptions: window.subscriptions.length,
      payments: window.payments.length,
      attendances: window.attendances.length,
      teachers: window.teachers.length
    });
    
    // Log actual data for debugging
    console.log('📊 Actual courses data:', window.courses);
    console.log('📊 Actual students data:', window.students);
    console.log('📊 Actual subscriptions data:', window.subscriptions);
  } catch (error) {
    console.error('❌ Error loading dashboard data:', error);
    showStatus('خطأ في تحميل بيانات لوحة التحكم', 'error');
  }
}

/**
 * Load and calculate dashboard statistics
 */
async function loadDashboardStats() {
  try {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    if (!academyId) {
      console.error('❌ Academy ID not set for stats');
      return;
    }

    console.log('📊 Loading dashboard stats for academy:', academyId);
    console.log('📊 Current data state:', {
      students: window.students?.length || 0,
      courses: window.courses?.length || 0,
      subscriptions: window.subscriptions?.length || 0
    });

    // Check if courses already loaded from secretary-core.js
    if (window.courses && window.courses.length > 0) {
      console.log('✅ Using courses from secretary-core.js:', window.courses.length);
      console.log('📊 Courses data:', window.courses);
    } else {
      // Try to load using secretary-core.js function first
      console.log('🔄 Courses not found, trying loadCoursesData...');
      if (typeof loadCoursesData === 'function') {
        try {
          await loadCoursesData();
          if (window.courses && window.courses.length > 0) {
            console.log('✅ Courses loaded from loadCoursesData:', window.courses.length);
          }
        } catch (e) {
          console.error('❌ Error in loadCoursesData:', e);
        }
      }
    }
    
    // Only reload if data is missing or stale
    const now = Date.now();
    const needsRefresh = !window.students || window.students.length === 0 ||
                         !window.courses || window.courses.length === 0 ||
                         (window.dataCache.students && (now - window.dataCache.students.timestamp) > CACHE_DURATION);
    
    if (needsRefresh) {
      console.log('🔄 Reloading data for stats...');
      await loadAllDataForDashboard();
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Final check: if still empty, try one more time with different approaches
    if ((!window.courses || window.courses.length === 0) && academyId) {
      console.log('🔄 Courses still empty, trying alternative queries...');
      console.log('🔍 Academy ID being used:', academyId);
      console.log('🔍 Academy ID type:', typeof academyId);
      
      // Try 1: Simple query with just id and name
      console.log('🔄 Try 1: Simple query with id, name, academy_id...');
      let { data: coursesData, error: coursesError } = await window.supabaseClient
        .from('courses')
        .select('id, name, academy_id')
        .eq('academy_id', academyId);
      
      console.log('📊 Try 1 result:', { data: coursesData, error: coursesError });
      
      if (coursesError) {
        console.error('❌ Error in simple query:', coursesError);
        console.error('❌ Error code:', coursesError.code);
        console.error('❌ Error message:', coursesError.message);
        console.error('❌ Error details:', coursesError.details);
        console.error('❌ Error hint:', coursesError.hint);
        
        // Try 2: Query without academy_id filter (if RLS allows)
        console.log('🔄 Try 2: Query without academy_id filter...');
        const { data: allCourses, error: allError } = await window.supabaseClient
          .from('courses')
          .select('id, name, academy_id');
        
        console.log('📊 Try 2 result:', { data: allCourses, error: allError });
        
        if (!allError && allCourses) {
          // Filter manually
          console.log('🔍 All courses before filtering:', allCourses.length);
          console.log('🔍 All courses data:', allCourses);
          coursesData = allCourses.filter(c => {
            const match = c.academy_id === academyId || String(c.academy_id) === String(academyId);
            if (!match) {
              console.log('🔍 Course filtered out:', { course_id: c.id, course_academy: c.academy_id, target_academy: academyId });
            }
            return match;
          });
          console.log('✅ Courses loaded by manual filtering:', coursesData.length);
        } else if (allError) {
          console.error('❌ Error in fallback query:', allError);
          console.error('❌ Fallback error code:', allError.code);
          console.error('❌ Fallback error message:', allError.message);
        }
      }
      
      if (coursesData && coursesData.length > 0) {
        window.courses = coursesData;
      } else {
        if (typeof loadCoursesData === 'function') {
          try {
            await loadCoursesData();
          } catch (e) {
            console.error('❌ Error loading courses:', e);
          }
        }
      }
    }
    
    if ((!window.students || window.students.length === 0) && academyId) {
      const { data: studentsData, error: studentsError } = await window.supabaseClient
        .from('students')
        .select('*')
        .eq('academy_id', academyId);
      
      if (!studentsError) {
        window.students = studentsData || [];
      }
    }
    
    if ((!window.subscriptions || window.subscriptions.length === 0) && academyId) {
      const { data: subscriptionsData, error: subscriptionsError } = await window.supabaseClient
        .from('subscriptions')
        .select('*')
        .eq('academy_id', academyId);
      
      if (!subscriptionsError) {
        window.subscriptions = subscriptionsData || [];
      }
    }

    if ((!window.courses || window.courses.length === 0) && typeof loadCoursesData === 'function') {
      try {
        await loadCoursesData();
      } catch (e) {
        console.error('❌ Error loading courses:', e);
      }
    }
    
    // Calculate totals
    const totalStudents = Array.isArray(window.students) ? window.students.length : 0;
    const totalCourses = Array.isArray(window.courses) ? window.courses.length : 0;
    const totalSubscriptions = Array.isArray(window.subscriptions) ? window.subscriptions.length : 0;

    console.log('📊 Final data check:', {
      studentsIsArray: Array.isArray(window.students),
      coursesIsArray: Array.isArray(window.courses),
      subscriptionsIsArray: Array.isArray(window.subscriptions),
      studentsCount: totalStudents,
      coursesCount: totalCourses,
      subscriptionsCount: totalSubscriptions,
      studentsSample: window.students?.slice(0, 2),
      coursesSample: window.courses?.slice(0, 2),
      subscriptionsSample: window.subscriptions?.slice(0, 2)
    });

    // Calculate revenue
    const paidPayments = (window.payments || []).filter(p => p.status === 'paid');
    const totalRevenue = paidPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    // Calculate today's attendance
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = (window.attendances || []).filter(a => {
      const attendanceDate = a.date || a.attendance_date;
      return attendanceDate && attendanceDate.includes(today) && a.status === 'present';
    });
    const totalTodayAttendance = todayAttendance.length;

    // Update stat cards
    const statsMapping = {
      'totalStudents': totalStudents,
      'totalCourses': totalCourses,
      'totalSubscriptions': totalSubscriptions,
      'totalRevenue': totalTodayAttendance
    };

    // Update stat cards with multiple attempts
    Object.entries(statsMapping).forEach(([id, value]) => {
      let element = document.getElementById(id);
      
      // Try multiple methods to find and update element
      if (!element) {
        element = document.querySelector(`#${id}`);
      }
      if (!element) {
        element = document.querySelector(`[id="${id}"]`);
      }
      
      if (element) {
        element.textContent = String(value);
        element.innerText = String(value);
        element.innerHTML = String(value);
        console.log(`✅ Updated ${id}: ${value}`);
      } else {
        console.error(`❌ Element ${id} not found in DOM!`);
        // Try again after a short delay
        setTimeout(() => {
          const retryElement = document.getElementById(id);
          if (retryElement) {
            retryElement.textContent = String(value);
            retryElement.innerText = String(value);
            console.log(`✅ Updated ${id} (retry): ${value}`);
          }
        }, 200);
      }
    });
    
    // Force a re-render
    window.dispatchEvent(new Event('resize'));
    
    // Also trigger a custom event
    window.dispatchEvent(new CustomEvent('statsUpdated', { 
      detail: statsMapping 
    }));

    console.log('✅ Dashboard stats updated:', {
      totalStudents,
      totalCourses,
      totalSubscriptions,
      totalRevenue,
      totalTodayAttendance
    });

    return {
      totalStudents,
      totalCourses,
      totalSubscriptions,
      totalRevenue,
      totalTodayAttendance,
      paidPayments
    };
  } catch (error) {
    console.error('❌ Error calculating dashboard stats:', error);
  }
}

/**
 * Initialize all charts with real data
 */
function initCharts() {
  try {
    // 1. Monthly Revenue Chart (Bar Chart)
    initRevenueChart();

    // 2. Students Distribution Chart (Doughnut)
    initStudentsDistributionChart();

  } catch (error) {
    console.error('❌ Error initializing charts:', error);
  }
}

/**
 * Initialize Monthly Revenue Chart
 */
function initRevenueChart() {
  const ctx = document.getElementById('revenueChart');
  if (!ctx) return;

  // Destroy existing chart if any
  if (dashboardCharts.revenue) {
    dashboardCharts.revenue.destroy();
  }

  // Calculate monthly revenue
  const monthlyData = calculateMonthlyRevenue();

  dashboardCharts.revenue = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: monthlyData.labels,
      datasets: [
        {
          label: 'الإيرادات (ج.م)',
          data: monthlyData.values,
          backgroundColor: [
            '#667eea',
            '#764ba2',
            '#f093fb',
            '#4facfe',
            '#00f2fe',
            '#43e97b',
            '#fa709a',
            '#fee140',
            '#30b0c8',
            '#ec008c',
            '#a8edea',
            '#fed6e3'
          ],
          borderColor: '#667eea',
          borderWidth: 2,
          borderRadius: 8,
          hoverBackgroundColor: '#764ba2',
          hoverBorderColor: '#000',
          hoverBorderWidth: 3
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
            usePointStyle: true,
            padding: 15,
            font: { size: 12, weight: 'bold' },
            color: '#ffffff'
          }
        },
        tooltip: {
          backgroundColor: 'rgba(0,0,0,0.8)',
          padding: 12,
          titleFont: { size: 13, weight: 'bold' },
          bodyFont: { size: 12 },
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          callbacks: {
            label: function(context) {
              return `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`;
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: function(value) {
              return formatCurrency(value);
            },
            font: { size: 11 },
            color: '#cbd5e1'
          },
          grid: { color: 'rgba(255,255,255,0.03)' }
        },
        x: {
          ticks: { font: { size: 11 }, color: '#cbd5e1' },
          grid: { display: false }
        }
      }
    }
  });

  console.log('✅ Revenue chart initialized');
}

/**
 * Initialize Students Distribution Chart (by Courses)
 */
function initStudentsDistributionChart() {
  const ctx = document.getElementById('studentsChart');
  if (!ctx) {
    console.warn('⚠️ studentsChart canvas not found');
    return;
  }

  // Destroy existing chart if any
  if (dashboardCharts.students) {
    dashboardCharts.students.destroy();
  }

  // Calculate students per course
  const courseDistribution = calculateStudentsPerCourse();
  
  console.log('📊 Course distribution data:', courseDistribution);
  console.log('📊 Courses data:', window.courses);
  console.log('📊 Subscriptions data:', window.subscriptions);

  // Ensure we have valid data
  const labels = courseDistribution.labels || ['لا توجد بيانات'];
  const values = courseDistribution.values || [0];
  
  // Generate enough colors for all courses
  const colors = [
    '#667eea', '#764ba2', '#f093fb', '#4facfe', '#00f2fe',
    '#43e97b', '#fa709a', '#fee140', '#30b0c8', '#ec008c',
    '#a8edea', '#fed6e3', '#ff6b6b', '#4ecdc4', '#45b7d1',
    '#f9ca24', '#f0932b', '#eb4d4b', '#6c5ce7', '#a29bfe'
  ];
  const backgroundColor = labels.map((_, i) => colors[i % colors.length]);

  dashboardCharts.students = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [
        {
          data: values,
          backgroundColor: backgroundColor,
          borderColor: '#fff',
          borderWidth: 3,
          hoverBorderColor: '#333',
          hoverBorderWidth: 2,
          text: '#ece2e2ff'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: {
            usePointStyle: true,
            padding: 15,
            font: { size: 11 },
            color: '#ffffff',
            generateLabels: function(chart) {
              const data = chart.data;
              return data.labels.map((label, i) => ({
                text: `${label} (${data.datasets[0].data[i]})`,
                fillStyle: data.datasets[0].backgroundColor[i],
                hidden: false,
                index: i
              }));
            }
          }
        },
        tooltip: {
          backgroundColor: 'rgba(0,0,0,0.8)',
          padding: 12,
          callbacks: {
            label: function(context) {
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const percentage = ((context.parsed / total) * 100).toFixed(1);
              return `${context.label}: ${context.parsed} طالب (${percentage}%)`;
            }
          }
        }
      }
    }
  });

  console.log('✅ Students chart initialized');
}

/**
 * Calculate monthly revenue data
 */
function calculateMonthlyRevenue() {
  const currentDate = new Date();
  const monthlyData = {};

  // Initialize last 12 months
  for (let i = 11; i >= 0; i--) {
    const date = new Date(currentDate);
    date.setMonth(date.getMonth() - i);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthlyData[monthKey] = 0;
  }

  // Sum payments by month
  (window.payments || [])
    .filter(p => p.status === 'paid')
    .forEach(p => {
      const paymentDate = new Date(p.created_at);
      const monthKey = `${paymentDate.getFullYear()}-${String(paymentDate.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyData[monthKey] !== undefined) {
        monthlyData[monthKey] += p.amount || 0;
      }
    });

  const labels = Object.keys(monthlyData).map(key => {
    const [year, month] = key.split('-');
    const date = new Date(year, parseInt(month) - 1);
    return date.toLocaleString('ar-EG', { month: 'short', year: 'numeric' });
  });

  const values = Object.values(monthlyData);

  return { labels, values };
}

/**
 * Calculate students per course
 */
function calculateStudentsPerCourse() {
  const courseDistribution = {};

  // If no courses, show all courses with 0 students
  if (!window.courses || window.courses.length === 0) {
    return {
      labels: ['لا توجد كورسات'],
      values: [0]
    };
  }

  // Count students per course from subscriptions
  (window.subscriptions || []).forEach(sub => {
    const course = (window.courses || []).find(c => c.id === sub.course_id);
    if (course) {
      courseDistribution[course.name] = (courseDistribution[course.name] || 0) + 1;
    }
  });

  // Add courses with 0 students
  (window.courses || []).forEach(course => {
    if (!courseDistribution[course.name]) {
      courseDistribution[course.name] = 0;
    }
  });

  const labels = Object.keys(courseDistribution);
  const values = Object.values(courseDistribution);

  // If no data, return default
  if (labels.length === 0) {
    return {
      labels: ['لا توجد بيانات'],
      values: [0]
    };
  }

  return { labels, values };
}

/**
 * Load recent activity
 */
async function loadRecentActivity() {
  try {
    const academyId = window.currentAcademyId;
    const activityList = document.getElementById('activityList');

    if (!activityList) return;

    // Get recent activities
    const [recentStudents, recentSubscriptions, recentPayments, recentAttendance] = await Promise.all([
      safeSupabaseQuery(
        () => window.supabaseClient
          .from('students')
          .select('id, full_name, created_at')
          .eq('academy_id', academyId)
          .order('created_at', { ascending: false })
          .limit(5),
        'خطأ في تحميل آخر الطلاب',
        false
      ),
      safeSupabaseQuery(
        () => window.supabaseClient
          .from('subscriptions')
          .select('id, student_id, course_id, created_at')
          .eq('academy_id', academyId)
          .order('created_at', { ascending: false })
          .limit(5),
        'خطأ في تحميل آخر الاشتراكات',
        false
      ),
      safeSupabaseQuery(
        () => window.supabaseClient
          .from('payments')
          .select('id, student_id, amount, created_at, status')
          .eq('academy_id', academyId)
          .order('created_at', { ascending: false })
          .limit(5),
        'خطأ في تحميل آخر المدفوعات',
        false
      ),
      safeSupabaseQuery(
        () => window.supabaseClient
          .from('attendances')
          .select('id, student_id, status, created_at')
          .eq('academy_id', academyId)
          .order('created_at', { ascending: false })
          .limit(5),
        'خطأ في تحميل آخر الحضور',
        false
      )
    ]);

    // Combine and sort all activities
    const activities = [];

    // Add recent students
    (recentStudents.data || []).forEach(student => {
      if (student.created_at) {
        const date = new Date(student.created_at);
        if (!isNaN(date.getTime())) {
          activities.push({
            type: 'student',
            title: '📚 طالب جديد',
            description: `تم تسجيل ${student.full_name || 'طالب'}`,
            time: date,
            icon: '👤',
            color: '#667eea'
          });
        }
      }
    });

    // Add recent subscriptions
    (recentSubscriptions.data || []).forEach(sub => {
      if (sub.created_at) {
        const date = new Date(sub.created_at);
        if (!isNaN(date.getTime())) {
          const student = window.students?.find(s => s.id === sub.student_id);
          const course = window.courses?.find(c => c.id === sub.course_id);
          activities.push({
            type: 'subscription',
            title: '📖 اشتراك جديد',
            description: `${student?.full_name || 'طالب'} اشترك في ${course?.name || course?.course_name || 'كورس'}`,
            time: date,
            icon: '📝',
            color: '#764ba2'
          });
        }
      }
    });

    // Add recent payments
    (recentPayments.data || []).forEach(payment => {
      if (payment.created_at) {
        const date = new Date(payment.created_at);
        if (!isNaN(date.getTime())) {
          const student = window.students?.find(s => s.id === payment.student_id);
          const statusText = payment.status === 'paid' ? '✅ مدفوع' : '⏳ معلق';
          activities.push({
            type: 'payment',
            title: `💰 دفعة ${statusText}`,
            description: `${student?.full_name || 'طالب'} دفع ${formatCurrency(payment.amount || 0)}`,
            time: date,
            icon: '💵',
            color: '#10b981'
          });
        }
      }
    });

    // Add recent attendance
    (recentAttendance.data || []).forEach(att => {
      // Try different date fields
      const attendanceDate = att.date || att.attendance_date || att.created_at;
      if (attendanceDate) {
        const date = new Date(attendanceDate);
        if (!isNaN(date.getTime())) {
          const student = window.students?.find(s => s.id === att.student_id);
          const statusConfig = {
            'present': { label: '✓ حاضر', icon: '✅', color: '#10b981' },
            'absent': { label: '✗ غائب', icon: '❌', color: '#ef4444' },
            'late': { label: '⏰ متأخر', icon: '⏰', color: '#f59e0b' }
          };
          const config = statusConfig[att.status] || { label: att.status || 'غير محدد', icon: '📋', color: '#6b7280' };

          activities.push({
            type: 'attendance',
            title: `📊 حضور: ${config.label}`,
            description: `${student?.full_name || 'طالب'} - ${formatDate(attendanceDate)}`,
            time: date,
            icon: config.icon,
            color: config.color
          });
        }
      }
    });

    // Sort by time (newest first)
    activities.sort((a, b) => b.time - a.time);

    // Render activities
    if (activities.length === 0) {
      activityList.innerHTML = `
        <div style="text-align: center; padding: 40px; color: #999;">
          <i class="fas fa-inbox" style="font-size: 3rem; margin-bottom: 15px; display: block;"></i>
          <p>لا توجد أنشطة حديثة</p>
        </div>
      `;
      return;
    }

    activityList.innerHTML = activities
      .slice(0, 15) // Limit to 15 most recent
      .map((activity, index) => `
        <li style="
          display: flex;
          align-items: center;
          padding: 15px;
          border-bottom: 1px solid #eee;
          transition: background 0.2s;
          background: ${index % 2 === 0 ? '#ffffff' : '#f9f9f9'};
        " class="activity-item" onmouseover="this.style.background='#f0f0f0';" onmouseout="this.style.background='${index % 2 === 0 ? '#ffffff' : '#f9f9f9'}';">
          <div style="
            width: 50px;
            height: 50px;
            background: ${activity.color}22;
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-left: 15px;
            font-size: 1.5em;
            border: 2px solid ${activity.color}44;
          ">
            ${activity.icon}
          </div>
          <div style="flex: 1;">
            <div style="font-weight: 600; color: ${activity.color}; margin-bottom: 3px; font-size: 0.95em;">
              ${activity.title}
            </div>
            <div style="color: #666; font-size: 0.9em;">
              ${activity.description}
            </div>
            <div style="color: #999; font-size: 0.85em; margin-top: 3px;">
              ${getRelativeTime(activity.time)}
            </div>
          </div>
        </li>
      `)
      .join('');

    console.log('✅ Recent activity loaded:', activities.length);
  } catch (error) {
    console.error('❌ Error loading recent activity:', error);
  }
}

/**
 * Helper: Format currency
 */
function formatCurrency(value) {
  if (!value) return '0 ج.م';
  return new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 0
  }).format(value);
}

/**
 * Helper: Format date
 */
function formatDate(dateString) {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch (error) {
    console.warn('⚠️ Error formatting date:', dateString, error);
    return '-';
  }
}

/**
 * Helper: Get relative time
 */
function getRelativeTime(date) {
  if (!date) return '-';
  
  try {
    // Convert to Date object if it's a string
    const dateObj = date instanceof Date ? date : new Date(date);
    
    // Check if date is valid
    if (isNaN(dateObj.getTime())) {
      console.warn('⚠️ Invalid date:', date);
      return '-';
    }
    
    const now = new Date();
    const diffMs = now - dateObj;
    
    // Check if date is in the future (shouldn't happen but handle it)
    if (diffMs < 0) return 'قريباً';
    
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'للتو';
    if (diffMins < 60) return `قبل ${diffMins} دقيقة`;
    if (diffHours < 24) return `قبل ${diffHours} ساعة`;
    if (diffDays < 7) return `قبل ${diffDays} يوم`;

    // Use the date object directly instead of toISOString
    return formatDate(dateObj);
  } catch (error) {
    console.warn('⚠️ Error in getRelativeTime:', date, error);
    return '-';
  }
}

/**
 * Helper: Escape HTML
 */
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Refresh dashboard data manually
 */
window.refreshDashboard = function() {
  console.log('🔄 Manual refresh triggered...');
  
  // Clear existing data to force reload
  window.students = [];
  window.courses = [];
  window.subscriptions = [];
  window.payments = [];
  window.attendances = [];
  
  // Reload everything
  loadDashboardData();
  
  // Show status
  if (typeof showStatus === 'function') {
    showStatus('جاري تحديث البيانات...', 'info');
  }
};

/**
 * Calculate total revenue (backward compatibility)
 */
function calculateTotalRevenue() {
  return (window.payments || [])
    .filter(p => p.status === 'paid')
    .reduce((sum, p) => sum + (p.amount || 0), 0);
}

/**
 * Update charts (backward compatibility)
 */
function updateCharts() {
  initCharts();
}

// Auto-load dashboard when page is ready
document.addEventListener('DOMContentLoaded', function() {
  console.log('📄 DOM Content Loaded');
  
  // Wait a bit for academy ID to be set
  setTimeout(() => {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    console.log('🔍 Academy ID on load:', academyId);
    
    // Ensure notification startup works even if Supabase or academyId are not immediately ready
    if (window.startNotificationSystem) {
      try {
        window.startNotificationSystem();
        console.log('🔔 startNotificationSystem called');
      } catch (e) {
        console.error('❌ Error calling startNotificationSystem:', e);
      }
    } else if (academyId && window.setupAdminActionListeners) {
      // Fallback: call directly if helper not present
      window.setupAdminActionListeners(academyId);
      console.log('🔔 Real-time admin action listeners initialized (fallback)');
    }
    
    // Setup bell icon click to open admin messages modal
    const notificationBell = document.getElementById('notificationBell');
    if (notificationBell) {
      notificationBell.addEventListener('click', async function(e) {
        console.log('🔔 Bell icon clicked - opening admin messages');
        e.preventDefault();
        e.stopPropagation();
        
        // Load and display admin messages (with modal opening)
        await loadAdminMessages(true);
      });
    } else {
      console.warn('⚠️ Notification bell not found');
    }
    
    // Make test function available globally for testing
    window.testNotification = function() {
      const notifications = [
        { emoji: '👥', message: 'تم إضافة طالب جديد' },
        { emoji: '📚', message: 'تم تحديث الكورس' },
        { emoji: '💰', message: 'تم تسجيل دفعة جديدة' }
      ];
      
      // Random notification
      const notif = notifications[Math.floor(Math.random() * notifications.length)];
      
      if (window.showAdminActionNotification) {
        window.showAdminActionNotification(notif.emoji, notif.message, 'test');
        window.unreadNotificationCount++;
        window.updateNotificationBadge();
        console.log('✅ Test notification sent');
      }
    };
    
    console.log('✅ Notification system ready. Test with: window.testNotification()');
    
    // Check if we're on dashboard tab when content loads
    const dashboardContent = document.getElementById('dashboardContent');
    if (dashboardContent && dashboardContent.style.display !== 'none') {
      console.log('📊 Dashboard tab is active, loading data...');
      loadDashboardData();
    } else {
      console.log('📊 Dashboard tab not active, will load when switched');
    }
  }, 500);
});

// Listen for tab switches - use event-based approach to avoid conflicts
if (!window._switchTabHandlers) {
  window._switchTabHandlers = [];
const originalSwitchTab = window.switchTab;
window.switchTab = function(tabName) {
  console.log('🔄 Tab switched to:', tabName);
    
    // Call all registered handlers
    window._switchTabHandlers.forEach(handler => {
      try {
        handler(tabName);
      } catch (error) {
        console.error('Error in switchTab handler:', error);
  }
    });
    
    // Call original if exists
  if (originalSwitchTab) {
    originalSwitchTab(tabName);
  }
};
}

// Register dashboard handler
window._switchTabHandlers.push(function(tabName) {
  if (tabName === 'dashboard') {
    console.log('📊 Loading dashboard data...');
    loadDashboardData();
  }
});

// ============================================================================
// Admin Messages System - Load and display messages from admin
// ============================================================================

let adminMessagesData = [];

/**
 * Load admin messages from notifications table where from_user_id is admin
 */
async function loadAdminMessages(openModal = false) {
  try {
    console.log('🔔 Loading admin messages...');
    
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    const userId = localStorage.getItem('user_id');
    
    console.log('📋 Debug Info:', { academyId, userId });
    
    if (!academyId || !userId) {
      console.error('❌ Academy ID or User ID not set');
      console.log('Debug:', { 
        currentAcademyId: window.currentAcademyId,
        ACADEMY_ID: window.ACADEMY_ID,
        localStorage_academy: localStorage.getItem('current_academy_id'),
        userId: localStorage.getItem('user_id')
      });
      if (openModal) showNotificationMessage('❌ خطأ: لم يتم تحميل بيانات الحساب', 'error');
      return;
    }

    // Fetch all notifications for this user - try different filter approaches
    console.log('🔍 Fetching notifications...');
    
    const { data: notifications, error } = await safeSupabaseQuery(
      () => window.supabaseClient
        .from('notifications')
        .select('*')
        .eq('academy_id', academyId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
      'خطأ في تحميل الرسائل من المدير',
      false
    );

    console.log('📨 Raw notifications result:', { data: notifications, error });

    if (error) throw error;

    adminMessagesData = notifications || [];
    console.log('✅ All notifications count:', adminMessagesData.length);
    
    // Since notifications are already filtered by user_id in the query,
    // all notifications returned are meant for this user
    // We'll show all of them (they're all admin/system messages sent to this secretary)
    const messagesToShow = adminMessagesData;
    
    console.log('🔔 Messages count:', messagesToShow.length);
    console.log('Messages data:', messagesToShow);
    // Load guardian messages as well
    const guardianMessages = await loadGuardianMessagesForModal();
    console.log('📩 Guardian messages count:', guardianMessages.length);
    
    // Display in modal
    let adminHtml = '';
    if (messagesToShow && messagesToShow.length > 0) {
      const tempDiv = document.createElement('div');
      tempDiv.id = 'tempAdminMessages';
      displayAdminMessagesModal(messagesToShow);
      const adminContent = document.getElementById('notificationHistoryContent').innerHTML;
      adminHtml = adminContent;
    }
    
    // Add guardian messages if any
    const guardianHtml = displayGuardianMessagesInModal(guardianMessages);
    
    // Combine both
    if (adminHtml || guardianHtml) {
      const contentDiv = document.getElementById('notificationHistoryContent');
      if (messagesToShow && messagesToShow.length === 0 && (guardianHtml === '' || !guardianMessages || guardianMessages.length === 0)) {
        contentDiv.innerHTML = `
          <div style="text-align: center; padding: 40px 20px; color: var(--text-secondary);">
            <i class="fas fa-bell-slash" style="font-size: 3rem; margin-bottom: 10px; display: block; opacity: 0.5;"></i>
            <p>لا توجد رسائل</p>
          </div>
        `;
      } else {
        contentDiv.innerHTML = adminHtml + guardianHtml;
      }
    } else {
      displayAdminMessagesModal(messagesToShow);
    }
    
    // Update badge count with unread messages
    const unreadCount = (messagesToShow || []).filter(n => !n.is_read).length + 
                       (guardianMessages || []).filter(m => !m.is_read).length;
    updateNotificationBadge(unreadCount);
    console.log('📊 Total unread messages:', unreadCount);
    
    // Open modal if user clicked on bell icon
    if (openModal) {
      const modal = document.getElementById('notificationHistoryModal');
      if (modal) {
        modal.style.display = 'flex';
        console.log('✅ Modal opened');
      } else {
        console.error('❌ Modal element not found');
      }
    }
    
    console.log('✅ Admin messages loaded successfully');
  } catch (error) {
    console.error('❌ Error loading admin messages:', error);
    if (openModal) showNotificationMessage('❌ خطأ في تحميل الرسائل', 'error');
  }
}

/**
 * Display admin messages in modal
 */
function displayAdminMessagesModal(messages) {
  const modal = document.getElementById('notificationHistoryModal');
  const contentDiv = document.getElementById('notificationHistoryContent');
  
  if (!modal || !contentDiv) {
    console.error('❌ Modal elements not found');
    return;
  }
  
  if (!messages || messages.length === 0) {
    contentDiv.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; color: var(--text-secondary);">
        <i class="fas fa-bell-slash" style="font-size: 3rem; margin-bottom: 10px; display: block; opacity: 0.5;"></i>
        <p>لا توجد رسائل</p>
      </div>
    `;
    return;
  }
  
  // Build HTML for messages
  let html = '<div style="display: flex; flex-direction: column; gap: 10px;">';
  
  messages.forEach(msg => {
    const date = new Date(msg.created_at).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    const isRead = msg.is_read ? 'true' : 'false';
    const bgColor = msg.is_read ? 'var(--bg-secondary)' : 'rgba(59, 130, 246, 0.1)';
    const borderColor = msg.is_read ? 'var(--border)' : 'var(--primary)';
    
    html += `
      <div style="
        padding: 15px;
        background: ${bgColor};
        border: 1px solid ${borderColor};
        border-radius: var(--radius-md);
        cursor: pointer;
        transition: all 0.3s ease;
      " 
      onmouseover="this.style.transform='translateX(-5px)'; this.style.boxShadow='var(--shadow-lg)'"
      onmouseout="this.style.transform='translateX(0)'; this.style.boxShadow='none'"
      onclick="markAdminMessageAsRead('${msg.id}')">
        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
          <div style="flex: 1;">
            <h4 style="margin: 0; color: var(--primary); font-weight: 600; font-size: 1rem;">
              ${msg.title || 'رسالة من المدير'}
            </h4>
            <p style="margin: 5px 0 0 0; color: var(--text-secondary); font-size: 0.85rem;">
              ${date}
            </p>
          </div>
          ${!msg.is_read ? '<span style="background: var(--danger); color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: bold;">جديد</span>' : ''}
        </div>
        <p style="margin: 10px 0 0 0; color: var(--text-primary); line-height: 1.5;">
          ${msg.message || ''}
        </p>
      </div>
    `;
  });
  
  html += '</div>';
  contentDiv.innerHTML = html;
}

/**
 * Load and display guardian inbox messages in notifications modal
 */
async function loadGuardianMessagesForModal(openModal = false) {
  try {
    console.log('📨 Loading guardian messages for notifications modal...');
    
    // Use local data if available
    if (window.guardianMessagesData && window.guardianMessagesData.length > 0) {
      console.log('✅ Using cached guardian messages:', window.guardianMessagesData.length);
      return window.guardianMessagesData;
    }
    
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    if (!academyId) {
      console.warn('⚠️ Academy ID not found for loading guardian messages');
      return [];
    }
    
    // Get unread messages from guardians
    const { data: messages, error } = await supabaseClient
      .from('guardian_messages')
      .select('id, subject, message, is_read, created_at')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })
      .limit(20);
    
    if (error) throw error;
    
    return messages || [];
  } catch (error) {
    console.error('❌ Error loading guardian messages:', error);
    return [];
  }
}

/**
 * Display guardian messages in modal
 */
function displayGuardianMessagesInModal(messages) {
  if (!messages || messages.length === 0) return '';
  
  let html = '<div style="margin-top: 20px; padding-top: 20px; border-top: 2px solid var(--border);">';
  html += '<h3 style="margin-top: 0; color: var(--primary); display: flex; align-items: center; gap: 8px;"><i class="fas fa-envelope"></i> رسائل من أولياء الأمور</h3>';
  html += '<div style="display: flex; flex-direction: column; gap: 10px;">';
  
  messages.forEach(msg => {
    const date = new Date(msg.created_at).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    // Use is_read instead of status
    const bgColor = msg.is_read ? 'var(--bg-secondary)' : 'var(--secondary-light)';
    const borderColor = msg.is_read ? 'var(--border)' : 'var(--secondary)';
    
    html += `
      <div style="
        padding: 12px;
        background: ${bgColor};
        border-left: 4px solid ${borderColor};
        border-radius: var(--radius-md);
        cursor: pointer;
        transition: all 0.3s ease;
        font-size: 0.9rem;
      " 
      onmouseover="this.style.transform='translateX(-5px)'; this.style.boxShadow='0 2px 8px rgba(0,0,0,0.1)'"
      onmouseout="this.style.transform='translateX(0)'; this.style.boxShadow='none'"
      onclick="switchTab('parentMessages'); openInboxMessage('${msg.id}')">
        <div style="display: flex; justify-content: space-between; align-items: start;">
          <div style="flex: 1;">
            <h4 style="margin: 0; color: var(--secondary); font-weight: 600; font-size: 0.95rem;">
              📩 ${msg.subject || 'رسالة من ولي أمر'}
            </h4>
            <p style="margin: 5px 0 0 0; color: var(--text-secondary); font-size: 0.8rem;">
              ${date}
            </p>
          </div>
          ${!msg.is_read ? '<span style="background: var(--secondary); color: var(--text-primary); padding: 3px 6px; border-radius: 3px; font-size: 0.7rem; font-weight: bold;">جديدة</span>' : ''}
        </div>
        <p style="margin: 8px 0 0 0; color: var(--text-primary); line-height: 1.4; font-size: 0.85rem;">
          ${msg.message?.substring(0, 100) || ''}${msg.message?.length > 100 ? '...' : ''}
        </p>
      </div>
    `;
  });
  
  html += '</div></div>';
  return html;
}

/**
 * Update notification badge
 */
function updateNotificationBadge(count = 0) {
  const badge = document.getElementById('notificationBadge');
  if (!badge) return;
  
  if (count > 0) {
    badge.textContent = count > 99 ? '99+' : count;
    badge.classList.add('show');
    badge.style.display = 'flex';
  } else {
    badge.classList.remove('show');
    badge.style.display = 'none';
  }
}

/**
 * Mark admin message as read
 */
async function markAdminMessageAsRead(messageId) {
  try {
    const { error } = await safeSupabaseQuery(
      () => window.supabaseClient
        .from('notifications')
        .update({ is_read: true })
        .eq('id', messageId),
      'خطأ في تحديث الرسالة',
      false
    );

    if (!error) {
      // Reload messages
      await loadAdminMessages();
    }
  } catch (error) {
    console.error('❌ Error marking message as read:', error);
  }
}

/**
 * Show notification message
 */
function showNotificationMessage(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 100px;
    right: 20px;
    z-index: 1000;
    animation: slideIn 0.3s ease-out;
  `;
  
  document.body.appendChild(notification);
  setTimeout(() => {
    notification.style.animation = 'fadeOut 0.3s ease-out';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

/**
 * Setup realtime listener for admin messages
 */
function setupAdminMessagesListener() {
  try {
    const academyId = window.currentAcademyId || window.ACADEMY_ID || localStorage.getItem('current_academy_id');
    const userId = localStorage.getItem('user_id');
    
    if (!academyId || !userId || !window.supabaseClient) {
      console.log('⚠️ Realtime listener prerequisites not met');
      return;
    }

    // Cleanup old subscription if exists
    if (window.adminMessagesSubscription) {
      window.adminMessagesSubscription.unsubscribe();
      console.log('🧹 Old subscription cleaned up');
    }

    // Subscribe to new notifications for this user using proper Supabase realtime
    const channel = window.supabaseClient
      .channel(`admin_messages_${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `academy_id=eq.${academyId} AND user_id=eq.${userId}`
        },
        (payload) => {
          console.log('📬 New notification received:', payload.new);
          
          // Since notifications are filtered by user_id in the subscription,
          // all notifications received are meant for this user
          console.log('📨 New notification received:', payload.new);
          
          // Update admin messages data
          adminMessagesData.unshift(payload.new);
          
          // Update badge
          const unreadCount = adminMessagesData.filter(n => !n.is_read).length;
          updateNotificationBadge(unreadCount);
          
          // Show notification
          const messageTitle = payload.new.title || 'رسالة جديدة';
          showNotificationMessage(`📨 ${messageTitle}`, 'info');
        }
      )
      .subscribe((status) => {
        console.log('📡 Realtime subscription status:', status);
      });

    // Store subscription for cleanup later
    window.adminMessagesSubscription = channel;
    console.log('✅ Admin messages realtime listener setup complete');
    
  } catch (error) {
    console.warn('⚠️ Error setting up admin messages listener:', error);
    console.log('Note: This is optional - messages will still load on demand');
  }
}

// ============================================================================
// Update notification modal after message is read
// ============================================================================
window.updateNotificationModalAfterRead = async function() {
  try {
    console.log('🔄 Updating notification modal after message read...');
    await loadAdminMessages(false); // Reload without opening modal
  } catch (error) {
    console.error('❌ Error updating notification modal:', error);
  }
};
