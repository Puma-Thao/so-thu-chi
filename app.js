/* ==================== TRẠNG THÁI TOÀN CỤC ==================== */
const state = {
  pin: '',
  unlocked: false,
  lastHiddenAt: null,
  member: localStorage.getItem('stcg_member') || '',
  hideBalance: localStorage.getItem('stcg_hide_bal') === '1',
  tab: 'dashboard',
  month: getTodayMonth(),
  reportMemberFilter: 'ALL',
  members: ['Chồng', 'Vợ'],
  sheetUrl: '',
  accounts: [],
  categories: [],
  transactions: [],
  budgets: [],
  monthlyChart: [],
  editingTxId: null,
  txType: 'EXPENSE',
  aiDrafts: [],
  billImageBase64: null,
  billMimeType: 'image/jpeg',
  charts: { pie: null, bar: null }
};

/* ==================== TIỆN ÍCH CƠ BẢN ==================== */
function getTodayMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function getTodayDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function getNowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function fmtMoney(n) {
  const val = Math.round(Number(n) || 0);
  return val.toLocaleString('vi-VN') + ' ₫';
}
function fmtDisplayMonth(ym) {
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}
function showToast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), ms);
}

/* ==================== GỌI API GOOGLE APPS SCRIPT ==================== */
async function callApi(action, payload = {}) {
  if (!APP_CONFIG.API_URL || APP_CONFIG.API_URL.includes('DAN_LINK')) {
    throw new Error('Bạn chưa dán đường link Web App vào file config.js!');
  }
  const res = await fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, pin: state.pin, payload })
  });
  const json = await res.json();
  if (!json.ok) {
    if (json.code === 'UNAUTHORIZED') lockApp();
    throw new Error(json.error || 'Lỗi không xác định từ server');
  }
  return json;
}

function applyServerData(data) {
  if (!data) return;
  if (data.month) state.month = data.month;
  if (data.members) state.members = data.members;
  if (data.sheet_url) state.sheetUrl = data.sheet_url;
  if (data.accounts) state.accounts = data.accounts;
  if (data.categories) state.categories = data.categories;
  if (data.transactions) state.transactions = data.transactions;
  if (data.budgets) state.budgets = data.budgets;
  if (data.monthly_chart) state.monthlyChart = data.monthly_chart;
  document.getElementById('monthDisplay').textContent = fmtDisplayMonth(state.month);
}

/* ==================== KHÓA PIN & TỰ KHÓA (6B) ==================== */
let pinBuffer = '';

function updatePinDots() {
  const dots = document.querySelectorAll('#pinDots .pin-dot');
  dots.forEach((d, idx) => d.classList.toggle('filled', idx < pinBuffer.length));
}

function pressPin(digit) {
  if (pinBuffer.length >= 6) return;
  pinBuffer += digit;
  document.getElementById('pinError').textContent = '';
  updatePinDots();
  if (pinBuffer.length === 6) verifyPinAndEnter();
}

function backspacePin() {
  pinBuffer = pinBuffer.slice(0, -1);
  updatePinDots();
}

function clearPin() {
  pinBuffer = '';
  updatePinDots();
}

async function verifyPinAndEnter() {
  const errEl = document.getElementById('pinError');
  errEl.textContent = 'Đang xác thực & đồng bộ...';
  errEl.className = 'text-xs text-blue-600 h-5 text-center font-medium';
  state.pin = pinBuffer;

  try {
    const res = await callApi('verifyPin', { month: state.month });
    applyServerData(res.data);
    state.unlocked = true;
    document.getElementById('pinScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');

    if (!state.member || !state.members.includes(state.member)) {
      openMemberPicker();
    } else {
      document.getElementById('activeMemberBadge').textContent = state.member;
    }
    renderCurrentTab();
  } catch (err) {
    pinBuffer = '';
    state.pin = '';
    updatePinDots();
    errEl.className = 'text-xs text-red-500 h-5 text-center font-medium';
    errEl.textContent = err.message;
  }
}

function lockApp() {
  state.unlocked = false;
  state.pin = '';
  pinBuffer = '';
  updatePinDots();
  document.getElementById('pinError').textContent = '';
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('pinScreen').classList.remove('hidden');
  document.getElementById('pinMemberLabel').textContent = state.member
    ? `Xin chào ${state.member} — Nhập mã PIN 6 số`
    : 'Nhập mã PIN 6 số để mở khóa';
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    state.lastHiddenAt = Date.now();
  } else if (state.unlocked && state.lastHiddenAt) {
    const elapsedMin = (Date.now() - state.lastHiddenAt) / 60000;
    if (elapsedMin >= (APP_CONFIG.LOCK_TIMEOUT_MINUTES || 3)) {
      lockApp();
    }
  }
});

function openMemberPicker() {
  const modal = document.getElementById('memberModal');
  const list = document.getElementById('memberChoiceList');
  list.innerHTML = state.members.map(m => `
    <button onclick="selectMember('${m.replace(/'/g, "\\'")}')" class="w-full py-3 rounded-xl bg-blue-50 text-blue-700 font-semibold active:bg-blue-100">${m}</button>
  `).join('');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function selectMember(name) {
  state.member = name;
  localStorage.setItem('stcg_member', name);
  document.getElementById('activeMemberBadge').textContent = name;
  const modal = document.getElementById('memberModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  renderCurrentTab();
}

/* ==================== ĐIỀU HƯỚNG & ĐỒNG BỘ ==================== */
function switchTab(tabName) {
  state.tab = tabName;
  ['dashboard', 'accounts', 'reports', 'more'].forEach(t => {
    const btn = document.getElementById('nav-' + t);
    btn.classList.toggle('tab-active', t === tabName);
    btn.classList.toggle('text-slate-400', t !== tabName);
  });
  const titles = { dashboard: 'Tổng quan', accounts: 'Tài khoản', reports: 'Báo cáo', more: 'Khác' };
  document.getElementById('headerTitle').textContent = titles[tabName];
  document.getElementById('monthPickerWrap').classList.toggle('hidden', tabName === 'accounts' || tabName === 'more');
  renderCurrentTab();
}

async function changeMonth(delta) {
  const [y, m] = state.month.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  state.month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  document.getElementById('monthDisplay').textContent = fmtDisplayMonth(state.month);
  showToast('Đang tải tháng ' + fmtDisplayMonth(state.month) + '...');
  try {
    const res = await callApi('getMonthData', { month: state.month });
    applyServerData(res.data);
    renderCurrentTab();
  } catch (e) {
    showToast('Lỗi: ' + e.message);
  }
}

async function syncAllData(notify = false) {
  if (notify) showToast('Đang đồng bộ dữ liệu...');
  try {
    const res = await callApi('syncAll', { month: state.month });
    applyServerData(res.data);
    renderCurrentTab();
    if (notify) showToast('Đã đồng bộ xong!');
  } catch (e) {
    showToast('Lỗi đồng bộ: ' + e.message);
  }
}

function toggleHideBalance() {
  state.hideBalance = !state.hideBalance;
  localStorage.setItem('stcg_hide_bal', state.hideBalance ? '1' : '0');
  renderCurrentTab();
}

function renderCurrentTab() {
  const main = document.getElementById('mainContent');
  if (state.tab === 'dashboard') renderDashboard(main);
  else if (state.tab === 'accounts') renderAccounts(main);
  else if (state.tab === 'reports') renderReports(main);
  else renderMore(main);
}

/* ==================== TAB 1: TỔNG QUAN ==================== */
function getCategoryById(id) { return state.categories.find(c => c.id === id); }
function getAccountById(id) { return state.accounts.find(a => a.id === id); }

function getMonthlyTotals(memberFilter = 'ALL') {
  let income = 0, expense = 0;
  state.transactions.forEach(tx => {
    if (memberFilter !== 'ALL' && tx.created_by !== memberFilter) return;
    if (tx.type === 'INCOME') income += Number(tx.amount) || 0;
    if (tx.type === 'EXPENSE') expense += Number(tx.amount) || 0;
  });
  return { income, expense, net: income - expense };
}

function getCategorySpentInMonth(catId) {
  // Gom cả hạng mục cha và toàn bộ hạng mục con của nó
  const childIds = state.categories.filter(c => c.parent_id === catId).map(c => c.id);
  const validIds = new Set([catId, ...childIds]);
  return state.transactions
    .filter(tx => tx.type === 'EXPENSE' && validIds.has(tx.category_id))
    .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
}

function renderDashboard(el) {
  const activeAccs = state.accounts.filter(a => a.is_active);
  const totalAssets = activeAccs.filter(a => a.type !== 'CREDIT').reduce((s, a) => s + a.current_balance, 0);
  const creditDebt = activeAccs.filter(a => a.type === 'CREDIT').reduce((s, a) => s + Math.max(0, -a.current_balance), 0);
  const netWorth = totalAssets - creditDebt;
  const totals = getMonthlyTotals();
  const mask = v => state.hideBalance ? '••••••••' : fmtMoney(v);

  const budgetsHtml = state.budgets.length === 0
    ? `<p class="text-xs text-slate-400">Chưa đặt hạn mức tháng này. Vào mục <b>Khác → Hạn mức chi</b> để thiết lập.</p>`
    : state.budgets.map(b => {
        const cat = getCategoryById(b.category_id);
        const spent = getCategorySpentInMonth(b.category_id);
        const pct = b.limit_amount > 0 ? Math.round((spent / b.limit_amount) * 100) : 0;
        const barColor = pct >= 100 ? 'bg-red-500' : (pct >= b.alert_pct ? 'bg-amber-500' : 'bg-emerald-500');
        return `
          <div class="space-y-1">
            <div class="flex justify-between text-xs">
              <span class="font-medium">${cat ? cat.icon + ' ' + cat.name : 'Hạng mục'}</span>
              <span class="${pct >= 100 ? 'text-red-600 font-bold' : 'text-slate-600'}">${fmtMoney(spent)} / ${fmtMoney(b.limit_amount)} (${pct}%)</span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${barColor}" style="width:${Math.min(pct, 100)}%"></div>
            </div>
          </div>`;
      }).join('');

  const recentTx = state.transactions.slice(0, 15);
  const txHtml = recentTx.length === 0
    ? `<div class="text-center py-8 text-slate-400 text-sm">Chưa có giao dịch nào trong tháng ${fmtDisplayMonth(state.month)}</div>`
    : recentTx.map(renderTxRow).join('');

  el.innerHTML = `
    <!-- Thẻ Tổng tài sản -->
    <div class="rounded-3xl bg-gradient-to-br from-[#0088FF] to-[#005FCC] text-white p-5 shadow-md">
      <div class="flex items-center justify-between">
        <span class="text-xs text-blue-100 font-medium">Tổng tài sản ròng</span>
        <button onclick="toggleHideBalance()" class="text-xs bg-white/15 px-2.5 py-1 rounded-full">${state.hideBalance ? '👁️ Hiện' : '🙈 Ẩn'}</button>
      </div>
      <div class="text-3xl font-bold mt-1 tracking-tight">${mask(netWorth)}</div>
      <div class="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-white/15 text-xs">
        <div>
          <div class="text-blue-100">Tiền đang có</div>
          <div class="font-bold text-sm mt-0.5">${mask(totalAssets)}</div>
        </div>
        <div>
          <div class="text-blue-100">Dư nợ thẻ tín dụng</div>
          <div class="font-bold text-sm mt-0.5 text-amber-200">${mask(creditDebt)}</div>
        </div>
      </div>
    </div>

    <!-- Tình hình Thu Chi tháng -->
    <div class="bg-white rounded-2xl p-4 shadow-sm">
      <div class="flex justify-between items-center mb-3">
        <h3 class="font-bold text-sm text-slate-700">Tình hình thu chi tháng ${fmtDisplayMonth(state.month)}</h3>
        <span class="text-xs font-semibold ${totals.net >= 0 ? 'text-emerald-600' : 'text-red-500'}">${totals.net >= 0 ? '+' : ''}${fmtMoney(totals.net)}</span>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="bg-emerald-50 rounded-xl p-3">
          <div class="text-[11px] text-emerald-700">Tổng Thu</div>
          <div class="text-base font-bold text-emerald-600 mt-0.5">${fmtMoney(totals.income)}</div>
        </div>
        <div class="bg-red-50 rounded-xl p-3">
          <div class="text-[11px] text-red-700">Tổng Chi</div>
          <div class="text-base font-bold text-red-600 mt-0.5">${fmtMoney(totals.expense)}</div>
        </div>
      </div>
    </div>

    <!-- Hạn mức chi tiêu -->
    <div class="bg-white rounded-2xl p-4 shadow-sm space-y-3">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-sm text-slate-700">Hạn mức chi tiêu</h3>
        <button onclick="openBudgetModal()" class="text-xs text-blue-600 font-semibold">+ Đặt hạn mức</button>
      </div>
      ${budgetsHtml}
    </div>

    <!-- Giao dịch gần đây -->
    <div class="bg-white rounded-2xl p-4 shadow-sm">
      <h3 class="font-bold text-sm text-slate-700 mb-2">Giao dịch trong tháng (${state.transactions.length})</h3>
      <div class="divide-y divide-slate-100">${txHtml}</div>
    </div>
  `;
}

function renderTxRow(tx) {
  const cat = getCategoryById(tx.category_id);
  const acc = getAccountById(tx.account_id);
  const toAcc = getAccountById(tx.to_account_id);

  let icon = cat ? cat.icon : '💸';
  let title = cat ? cat.name : 'Giao dịch';
  let colorClass = 'text-red-600';
  let sign = '-';

  if (tx.type === 'INCOME') { colorClass = 'text-emerald-600'; sign = '+'; }
  else if (tx.type === 'TRANSFER') {
    icon = '🔁';
    title = `Chuyển: ${acc ? acc.name : ''} → ${toAcc ? toAcc.name : ''}`;
    colorClass = 'text-blue-600';
    sign = '';
  } else if (tx.type === 'ADJUST') {
    icon = '⚖️';
    title = `Điều chỉnh số dư (${acc ? acc.name : ''})`;
    colorClass = tx.amount >= 0 ? 'text-emerald-600' : 'text-red-600';
    sign = tx.amount >= 0 ? '+' : '';
  }

  return `
    <div onclick="openEditTxModal('${tx.id}')" class="py-3 flex items-center justify-between active:bg-slate-50 cursor-pointer">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-lg shrink-0">${icon}</div>
        <div class="min-w-0">
          <div class="font-semibold text-sm text-slate-800 truncate">${title}</div>
          <div class="text-[11px] text-slate-500 truncate">
            ${tx.date.slice(8,10)}/${tx.date.slice(5,7)} ${tx.time || ''} • ${acc ? acc.name : ''}
            ${tx.note ? ' • ' + tx.note : ''}
          </div>
        </div>
      </div>
      <div class="text-right shrink-0 ml-2">
        <div class="font-bold text-sm ${colorClass}">${sign}${fmtMoney(tx.amount)}</div>
        <div class="text-[10px] text-slate-400">${tx.created_by || ''}</div>
      </div>
    </div>`;
}

/* ==================== TAB 2: TÀI KHOẢN / VÍ ==================== */
function renderAccounts(el) {
  const groups = [
    { type: 'CASH', label: 'Tiền mặt' },
    { type: 'BANK', label: 'Tài khoản ngân hàng' },
    { type: 'EWALLET', label: 'Ví điện tử' },
    { type: 'CREDIT', label: 'Thẻ tín dụng' }
  ];

  const groupsHtml = groups.map(g => {
    const list = state.accounts.filter(a => a.is_active && a.type === g.type);
    if (list.length === 0) return '';
    return `
      <div class="bg-white rounded-2xl p-4 shadow-sm">
        <h3 class="text-xs font-bold uppercase text-slate-400 mb-2">${g.label}</h3>
        <div class="divide-y divide-slate-100">
          ${list.map(a => {
            const isCredit = a.type === 'CREDIT';
            const used = isCredit ? Math.max(0, -a.current_balance) : 0;
            return `
              <div onclick="openAccountModal('${a.id}')" class="py-3 flex items-center justify-between active:bg-slate-50 cursor-pointer">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-xl">${a.icon}</div>
                  <div>
                    <div class="font-semibold text-sm text-slate-800">${a.name}</div>
                    ${isCredit ? `<div class="text-[11px] text-amber-600">Hạn mức: ${fmtMoney(a.credit_limit)}</div>` : `<div class="text-[11px] text-slate-400">${a.note || ''}</div>`}
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-bold text-sm ${isCredit ? 'text-amber-600' : (a.current_balance >= 0 ? 'text-slate-800' : 'text-red-600')}">
                    ${isCredit ? 'Nợ ' + fmtMoney(used) : fmtMoney(a.current_balance)}
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="flex justify-between items-center">
      <span class="text-xs text-slate-500">Chạm vào ví để sửa tên, số dư đầu kỳ hoặc hạn mức</span>
      <button onclick="openAccountModal()" class="px-3 py-1.5 rounded-xl bg-[#0088FF] text-white text-xs font-bold shadow-sm">+ Thêm ví</button>
    </div>
    ${groupsHtml}
  `;
}

/* ==================== TAB 4: BÁO CÁO (CHART.JS) ==================== */
function renderReports(el) {
  const memberBtns = ['ALL', ...state.members].map(m => `
    <button onclick="setReportFilter('${m}')" class="px-3 py-1.5 rounded-full text-xs font-semibold ${state.reportMemberFilter === m ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border'}">
      ${m === 'ALL' ? 'Cả nhà' : m}
    </button>`).join('');

  const totals = getMonthlyTotals(state.reportMemberFilter);

  // Gom chi tiêu theo Hạng mục CHA
  const parentMap = {};
  state.transactions.forEach(tx => {
    if (tx.type !== 'EXPENSE') return;
    if (state.reportMemberFilter !== 'ALL' && tx.created_by !== state.reportMemberFilter) return;
    const cat = getCategoryById(tx.category_id);
    const parent = (cat && cat.parent_id) ? getCategoryById(cat.parent_id) : cat;
    const key = parent ? parent.id : 'other';
    if (!parentMap[key]) {
      parentMap[key] = {
        name: parent ? parent.name : 'Khác',
        icon: parent ? parent.icon : '📦',
        color: parent ? parent.color : '#64748B',
        amount: 0
      };
    }
    parentMap[key].amount += Number(tx.amount) || 0;
  });

  const breakdown = Object.values(parentMap).sort((a, b) => b.amount - a.amount);

  el.innerHTML = `
    <div class="flex gap-2 overflow-x-auto hide-scrollbar">${memberBtns}</div>

    <div class="bg-white rounded-2xl p-4 shadow-sm">
      <h3 class="font-bold text-sm text-slate-700 mb-3">Phân tích chi tiêu (${fmtDisplayMonth(state.month)})</h3>
      ${breakdown.length === 0
        ? '<p class="text-center text-xs text-slate-400 py-8">Chưa có dữ liệu chi tiêu tháng này</p>'
        : `<div class="max-w-[230px] mx-auto mb-4"><canvas id="pieChart"></canvas></div>
           <div class="divide-y divide-slate-100">
             ${breakdown.map(b => {
               const pct = totals.expense > 0 ? ((b.amount / totals.expense) * 100).toFixed(1) : 0;
               return `
                 <div class="py-2.5 flex items-center justify-between text-sm">
                   <div class="flex items-center gap-2">
                     <span>${b.icon}</span>
                     <span class="font-medium text-slate-700">${b.name}</span>
                     <span class="text-xs text-slate-400">(${pct}%)</span>
                   </div>
                   <span class="font-bold text-slate-800">${fmtMoney(b.amount)}</span>
                 </div>`;
             }).join('')}
           </div>`
      }
    </div>

    <div class="bg-white rounded-2xl p-4 shadow-sm">
      <h3 class="font-bold text-sm text-slate-700 mb-3">Thu – Chi 6 tháng gần nhất</h3>
      <canvas id="barChart" height="180"></canvas>
    </div>
  `;

  if (breakdown.length > 0) {
    if (state.charts.pie) state.charts.pie.destroy();
    state.charts.pie = new Chart(document.getElementById('pieChart'), {
      type: 'doughnut',
      data: {
        labels: breakdown.map(b => b.name),
        datasets: [{ data: breakdown.map(b => b.amount), backgroundColor: breakdown.map(b => b.color), borderWidth: 2 }]
      },
      options: { cutout: '62%', plugins: { legend: { display: false } } }
    });
  }

  if (state.charts.bar) state.charts.bar.destroy();
  state.charts.bar = new Chart(document.getElementById('barChart'), {
    type: 'bar',
    data: {
      labels: state.monthlyChart.map(x => x.month.slice(5) + '/' + x.month.slice(2, 4)),
      datasets: [
        { label: 'Thu', data: state.monthlyChart.map(x => x.income), backgroundColor: '#10B981', borderRadius: 6 },
        { label: 'Chi', data: state.monthlyChart.map(x => x.expense), backgroundColor: '#EF4444', borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      scales: { y: { ticks: { callback: v => (v / 1000000).toFixed(1) + 'tr' } } }
    }
  });
}

function setReportFilter(m) {
  state.reportMemberFilter = m;
  renderCurrentTab();
}

/* ==================== TAB 5: KHÁC & CÀI ĐẶT ==================== */
function renderMore(el) {
  el.innerHTML = `
    <div class="bg-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
      <div>
        <div class="text-xs text-slate-400">Đang đăng nhập với tư cách</div>
        <div class="text-base font-bold text-slate-800">${state.member || 'Chưa chọn'}</div>
      </div>
      <button onclick="openMemberPicker()" class="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-600 text-xs font-semibold">Đổi người</button>
    </div>

    <div class="bg-white rounded-2xl divide-y divide-slate-100 shadow-sm overflow-hidden text-sm font-medium">
      <button onclick="openBudgetModal()" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50">
        <span>🎯 Thiết lập Hạn mức chi tiêu tháng</span><span class="text-slate-400">›</span>
      </button>
      <button onclick="openCategoryModal()" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50">
        <span>🏷️ Thêm Hạng mục Thu / Chi mới</span><span class="text-slate-400">›</span>
      </button>
      <button onclick="openEditMembersModal()" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50">
        <span>👨‍👩‍👦 Quản lý tên thành viên gia đình</span><span class="text-slate-400">›</span>
      </button>
      ${state.sheetUrl ? `
        <a href="${state.sheetUrl}" target="_blank" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50 text-emerald-600">
          <span>📗 Mở file Google Sheets gốc (Xuất Excel)</span><span>↗</span>
        </a>` : ''}
      <button onclick="syncAllData(true)" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50">
        <span>🔄 Đồng bộ lại dữ liệu từ Server</span><span class="text-slate-400">›</span>
      </button>
      <button onclick="lockApp()" class="w-full px-4 py-3.5 flex items-center justify-between active:bg-slate-50 text-red-600">
        <span>🔒 Khóa ứng dụng ngay</span><span>›</span>
      </button>
    </div>
  `;
}

/* ==================== MODAL GHI CHÉP (NHẬP TAY / AI CHAT / AI BILL) ==================== */
function openAddModal() {
  state.editingTxId = null;
  document.getElementById('txModalTitle').textContent = 'Ghi chép mới';
  document.getElementById('txDeleteBtn').classList.add('hidden');
  document.getElementById('txSpacer').classList.remove('hidden');
  document.getElementById('txModeTabs').classList.remove('hidden');

  document.getElementById('txAmount').value = '';
  document.getElementById('txNote').value = '';
  document.getElementById('txDate').value = getTodayDate();
  document.getElementById('txTime').value = getNowTime();
  document.getElementById('aiTextInput').value = '';
  document.getElementById('aiTextPreview').innerHTML = '';
  document.getElementById('aiBillPreview').innerHTML = '';
  document.getElementById('aiBillPreviewImg').classList.add('hidden');
  document.getElementById('btnAiBill').classList.add('hidden');

  populateAccountSelects();
  setTxType('EXPENSE');
  switchTxMode('manual');

  const modal = document.getElementById('txModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function openEditTxModal(txId) {
  const tx = state.transactions.find(t => t.id === txId);
  if (!tx) return;
  openAddModal();
  state.editingTxId = tx.id;
  document.getElementById('txModalTitle').textContent = 'Sửa giao dịch';
  document.getElementById('txDeleteBtn').classList.remove('hidden');
  document.getElementById('txSpacer').classList.add('hidden');
  document.getElementById('txModeTabs').classList.add('hidden');

  setTxType(tx.type);
  document.getElementById('txAmount').value = tx.amount;
  document.getElementById('txAccount').value = tx.account_id;
  if (tx.to_account_id) document.getElementById('txToAccount').value = tx.to_account_id;
  if (tx.category_id) document.getElementById('txCategory').value = tx.category_id;
  document.getElementById('txDate').value = tx.date;
  document.getElementById('txTime').value = tx.time || '00:00';
  document.getElementById('txNote').value = tx.note || '';
}

function closeTxModal() {
  const modal = document.getElementById('txModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function switchTxMode(mode) {
  ['manual', 'ai_text', 'ai_bill'].forEach(m => {
    document.getElementById('panel-' + m).classList.toggle('hidden', m !== mode);
    const btn = document.getElementById('mode-' + m);
    if (m === mode) btn.className = 'py-2 rounded-lg bg-white text-blue-600 shadow-sm';
    else btn.className = 'py-2 rounded-lg text-slate-500';
  });
}

function populateAccountSelects() {
  const active = state.accounts.filter(a => a.is_active);
  const opts = active.map(a => `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('');
  document.getElementById('txAccount').innerHTML = opts;
  document.getElementById('txToAccount').innerHTML = opts;
  if (active.length > 1) document.getElementById('txToAccount').selectedIndex = 1;
}

function populateCategorySelect(type) {
  const cats = state.categories.filter(c => c.is_active && c.type === type);
  const parents = cats.filter(c => !c.parent_id).sort((a, b) => a.sort_order - b.sort_order);
  let html = '';
  parents.forEach(p => {
    html += `<option value="${p.id}">${p.icon} ${p.name}</option>`;
    cats.filter(c => c.parent_id === p.id).sort((a, b) => a.sort_order - b.sort_order).forEach(ch => {
      html += `<option value="${ch.id}">&nbsp;&nbsp;↳ ${ch.icon} ${ch.name}</option>`;
    });
  });
  document.getElementById('txCategory').innerHTML = html;
}

function setTxType(type) {
  state.txType = type;
  const styles = {
    EXPENSE: 'border-red-200 bg-red-50 text-red-600',
    INCOME: 'border-emerald-200 bg-emerald-50 text-emerald-600',
    TRANSFER: 'border-blue-200 bg-blue-50 text-blue-600',
    ADJUST: 'border-amber-200 bg-amber-50 text-amber-700'
  };
  ['EXPENSE', 'INCOME', 'TRANSFER', 'ADJUST'].forEach(t => {
    const btn = document.getElementById('type-' + t);
    btn.className = 'py-2 rounded-xl border ' + (t === type ? styles[t] : 'border-slate-200 text-slate-600');
  });

  document.getElementById('accToWrap').classList.toggle('hidden', type !== 'TRANSFER');
  document.getElementById('categoryWrap').classList.toggle('hidden', type === 'TRANSFER' || type === 'ADJUST');
  document.getElementById('accFromLabel').textContent = type === 'TRANSFER' ? 'Từ tài khoản' : 'Tài khoản / Ví';
  document.getElementById('amountLabel').textContent = type === 'ADJUST'
    ? 'Chênh lệch cộng/trừ (vd: 50000 hoặc -20000)'
    : 'Số tiền (VNĐ)';

  if (type === 'EXPENSE' || type === 'INCOME') populateCategorySelect(type);
}

// Máy tính cộng trừ nhanh an toàn
function appendCalc(tok) {
  const inp = document.getElementById('txAmount');
  inp.value = inp.value + tok;
  inp.focus();
}
function safeEvalMath(str) {
  const cleaned = String(str || '').replace(/[^0-9+\-*/.]/g, '');
  if (!cleaned) return 0;
  try { return Function('"use strict";return (' + cleaned + ')')(); } catch { return 0; }
}
function evalCalc() {
  const inp = document.getElementById('txAmount');
  const val = Math.round(safeEvalMath(inp.value));
  inp.value = isNaN(val) ? '' : val;
}

async function submitManualTx() {
  evalCalc();
  const amount = Number(document.getElementById('txAmount').value);
  if (!amount || (state.txType !== 'ADJUST' && amount <= 0)) {
    return showToast('Vui lòng nhập số tiền hợp lệ');
  }
  const account_id = document.getElementById('txAccount').value;
  const to_account_id = state.txType === 'TRANSFER' ? document.getElementById('txToAccount').value : '';
  if (state.txType === 'TRANSFER' && account_id === to_account_id) {
    return showToast('Ví nguồn và ví đích phải khác nhau');
  }

  const txObj = {
    id: state.editingTxId || undefined,
    date: document.getElementById('txDate').value || getTodayDate(),
    time: document.getElementById('txTime').value || getNowTime(),
    type: state.txType,
    amount,
    account_id,
    to_account_id,
    category_id: (state.txType === 'EXPENSE' || state.txType === 'INCOME') ? document.getElementById('txCategory').value : '',
    note: document.getElementById('txNote').value.trim(),
    created_by: state.member || 'Gia đình',
    source: 'MANUAL'
  };

  const btn = document.getElementById('btnSaveManual');
  btn.disabled = true; btn.textContent = 'Đang lưu...';
  try {
    const action = state.editingTxId ? 'updateTransaction' : 'saveTransactions';
    const payload = state.editingTxId ? { ...txObj, returnMonth: state.month } : { transactions: [txObj], returnMonth: state.month };
    const res = await callApi(action, payload);
    applyServerData(res.data);
    closeTxModal();
    renderCurrentTab();
    showToast(state.editingTxId ? 'Đã cập nhật giao dịch!' : 'Đã lưu giao dịch!');
  } catch (e) {
    showToast('Lỗi: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Lưu giao dịch';
  }
}

async function deleteCurrentTx() {
  if (!state.editingTxId || !confirm('Bạn chắc chắn muốn xóa giao dịch này?')) return;
  try {
    const res = await callApi('deleteTransaction', { id: state.editingTxId, returnMonth: state.month });
    applyServerData(res.data);
    closeTxModal();
    renderCurrentTab();
    showToast('Đã xóa giao dịch');
  } catch (e) {
    showToast('Lỗi: ' + e.message);
  }
}

/* ==================== GEMINI AI: CHAT / VOICE & QUÉT BILL ==================== */
async function runAiTextParse() {
  const text = document.getElementById('aiTextInput').value.trim();
  if (!text) return showToast('Hãy nhập hoặc đọc nội dung thu chi trước');
  const btn = document.getElementById('btnAiText');
  btn.disabled = true; btn.textContent = '⏳ Gemini đang phân tích...';
  try {
    const res = await callApi('parseWithAI', { text });
    state.aiDrafts = res.data || [];
    renderAiDraftCards('aiTextPreview', 'AI_TEXT');
  } catch (e) {
    showToast('Lỗi AI: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = '✨ Phân tích bằng Gemini AI';
  }
}

function handleBillFileSelect(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      // Nén ảnh tối đa cạnh 1024px để gửi siêu nhanh trên mạng di động
      const maxDim = 1024;
      let w = img.width, h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
        else { w = Math.round(w * maxDim / h); h = maxDim; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      state.billImageBase64 = dataUrl.split(',')[1];
      state.billMimeType = 'image/jpeg';

      const prev = document.getElementById('aiBillPreviewImg');
      prev.src = dataUrl;
      prev.classList.remove('hidden');
      document.getElementById('btnAiBill').classList.remove('hidden');
      document.getElementById('aiBillPreview').innerHTML = '';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function runAiBillParse() {
  if (!state.billImageBase64) return;
  const btn = document.getElementById('btnAiBill');
  btn.disabled = true; btn.textContent = '⏳ Gemini đang đọc hóa đơn...';
  try {
    const res = await callApi('parseWithAI', {
      imageBase64: state.billImageBase64,
      mimeType: state.billMimeType
    });
    state.aiDrafts = res.data || [];
    renderAiDraftCards('aiBillPreview', 'AI_BILL');
  } catch (e) {
    showToast('Lỗi đọc hóa đơn: ' + e.message);
  } finally {
    btn.disabled = false; btn.textContent = '✨ Đọc hóa đơn bằng Gemini AI';
  }
}

function renderAiDraftCards(containerId, sourceTag) {
  const el = document.getElementById(containerId);
  if (!state.aiDrafts.length) {
    el.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">Không nhận diện được giao dịch nào. Hãy thử mô tả rõ hơn.</p>';
    return;
  }
  const accOpts = (selId) => state.accounts.filter(a => a.is_active)
    .map(a => `<option value="${a.id}" ${a.id === selId ? 'selected' : ''}>${a.icon} ${a.name}</option>`).join('');
  const catOpts = (type, selId) => state.categories.filter(c => c.is_active && c.type === type)
    .map(c => `<option value="${c.id}" ${c.id === selId ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');

  el.innerHTML = `
    <div class="text-xs font-bold text-slate-600">Xem trước ${state.aiDrafts.length} giao dịch AI nhận diện:</div>
    ${state.aiDrafts.map((d, i) => `
      <div class="p-3 rounded-2xl border border-blue-200 bg-blue-50/40 space-y-2 text-xs">
        <div class="flex justify-between items-center">
          <span class="font-bold ${d.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'}">${d.type === 'INCOME' ? 'THU TIỀN' : (d.type === 'TRANSFER' ? 'CHUYỂN KHOẢN' : 'CHI TIỀN')}</span>
          <button onclick="removeAiDraft(${i}, '${containerId}', '${sourceTag}')" class="text-red-500 font-semibold">Xóa dòng</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input type="number" value="${d.amount || 0}" onchange="state.aiDrafts[${i}].amount=Number(this.value)" class="p-2 rounded-lg border bg-white font-bold text-blue-600" />
          <input type="date" value="${d.date || getTodayDate()}" onchange="state.aiDrafts[${i}].date=this.value" class="p-2 rounded-lg border bg-white" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <select onchange="state.aiDrafts[${i}].account_id=this.value" class="p-2 rounded-lg border bg-white">${accOpts(d.account_id)}</select>
          <select onchange="state.aiDrafts[${i}].category_id=this.value" class="p-2 rounded-lg border bg-white">${catOpts(d.type === 'INCOME' ? 'INCOME' : 'EXPENSE', d.category_id)}</select>
        </div>
        <input type="text" value="${(d.note || '').replace(/"/g, '&quot;')}" onchange="state.aiDrafts[${i}].note=this.value" placeholder="Ghi chú" class="w-full p-2 rounded-lg border bg-white" />
      </div>
    `).join('')}
    <button onclick="saveAllAiDrafts('${sourceTag}')" class="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-sm shadow">✅ Xác nhận lưu ${state.aiDrafts.length} giao dịch</button>
  `;
}

function removeAiDraft(idx, containerId, sourceTag) {
  state.aiDrafts.splice(idx, 1);
  renderAiDraftCards(containerId, sourceTag);
}

async function saveAllAiDrafts(sourceTag) {
  if (!state.aiDrafts.length) return;
  const txs = state.aiDrafts.map(d => ({
    ...d,
    created_by: state.member || 'Gia đình',
    source: sourceTag
  }));
  showToast('Đang lưu giao dịch...');
  try {
    const res = await callApi('saveTransactions', { transactions: txs, returnMonth: state.month });
    applyServerData(res.data);
    closeTxModal();
    renderCurrentTab();
    showToast(`Đã lưu thành công ${txs.length} giao dịch!`);
  } catch (e) {
    showToast('Lỗi lưu: ' + e.message);
  }
}

/* ==================== CÁC MODAL QUẢN LÝ (VÍ, HẠN MỨC, HẠNG MỤC, THÀNH VIÊN) ==================== */
function openGenericModal(html) {
  document.getElementById('genericModalBody').innerHTML = html;
  const m = document.getElementById('genericModal');
  m.classList.remove('hidden'); m.classList.add('flex');
}
function closeGenericModal() {
  const m = document.getElementById('genericModal');
  m.classList.add('hidden'); m.classList.remove('flex');
}

function openAccountModal(accId = null) {
  const acc = accId ? getAccountById(accId) : { name: '', type: 'BANK', initial_balance: 0, credit_limit: 0, icon: '🏦', note: '' };
  openGenericModal(`
    <h3 class="font-bold text-base mb-3">${accId ? 'Sửa tài khoản / ví' : 'Thêm tài khoản / ví mới'}</h3>
    <div class="space-y-3 text-sm">
      <div><label class="text-xs text-slate-500">Tên ví</label><input id="mAccName" value="${acc.name}" class="w-full mt-1 p-2.5 border rounded-xl" placeholder="VD: Vietcombank, Tiền mặt..."></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Loại ví</label>
          <select id="mAccType" class="w-full mt-1 p-2.5 border rounded-xl bg-white">
            <option value="CASH" ${acc.type==='CASH'?'selected':''}>💵 Tiền mặt</option>
            <option value="BANK" ${acc.type==='BANK'?'selected':''}>🏦 Ngân hàng</option>
            <option value="EWALLET" ${acc.type==='EWALLET'?'selected':''}>📱 Ví điện tử</option>
            <option value="CREDIT" ${acc.type==='CREDIT'?'selected':''}>💳 Thẻ tín dụng</option>
          </select>
        </div>
        <div><label class="text-xs text-slate-500">Icon (Emoji)</label><input id="mAccIcon" value="${acc.icon}" class="w-full mt-1 p-2.5 border rounded-xl"></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-xs text-slate-500">Số dư ban đầu</label><input id="mAccInit" type="number" value="${acc.initial_balance}" class="w-full mt-1 p-2.5 border rounded-xl"></div>
        <div><label class="text-xs text-slate-500">Hạn mức (nếu là Thẻ)</label><input id="mAccLimit" type="number" value="${acc.credit_limit}" class="w-full mt-1 p-2.5 border rounded-xl"></div>
      </div>
      <div><label class="text-xs text-slate-500">Ghi chú</label><input id="mAccNote" value="${acc.note || ''}" class="w-full mt-1 p-2.5 border rounded-xl"></div>
      <div class="flex gap-2 pt-2">
        <button onclick="closeGenericModal()" class="flex-1 py-3 rounded-xl bg-slate-100 font-semibold">Hủy</button>
        <button onclick="saveAccount('${accId || ''}')" class="flex-1 py-3 rounded-xl bg-blue-600 text-white font-bold">Lưu ví</button>
      </div>
    </div>
  `);
}

async function saveAccount(accId) {
  const payload = {
    id: accId || undefined,
    name: document.getElementById('mAccName').value.trim(),
    type: document.getElementById('mAccType').value,
    icon: document.getElementById('mAccIcon').value.trim() || '💳',
    initial_balance: Number(document.getElementById('mAccInit').value) || 0,
    credit_limit: Number(document.getElementById('mAccLimit').value) || 0,
    note: document.getElementById('mAccNote').value.trim(),
    returnMonth: state.month
  };
  if (!payload.name) return showToast('Vui lòng nhập tên ví');
  try {
    const res = await callApi('upsertAccount', payload);
    applyServerData(res.data);
    closeGenericModal();
    renderCurrentTab();
    showToast('Đã lưu tài khoản!');
  } catch (e) { showToast('Lỗi: ' + e.message); }
}

function openBudgetModal() {
  const expParents = state.categories.filter(c => c.is_active && c.type === 'EXPENSE' && !c.parent_id);
  openGenericModal(`
    <h3 class="font-bold text-base mb-3">Đặt hạn mức chi (${fmtDisplayMonth(state.month)})</h3>
    <div class="space-y-3 text-sm">
      <div><label class="text-xs text-slate-500">Chọn hạng mục chi (Nhóm cha)</label>
        <select id="mBdgCat" class="w-full mt-1 p-2.5 border rounded-xl bg-white">
          ${expParents.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')}
        </select>
      </div>
      <div><label class="text-xs text-slate-500">Số tiền hạn mức tháng (VNĐ)</label><input id="mBdgAmt" type="number" placeholder="VD: 5000000" class="w-full mt-1 p-2.5 border rounded-xl"></div>
      <div class="flex gap-2 pt-2">
        <button onclick="closeGenericModal()" class="flex-1 py-3 rounded-xl bg-slate-100 font-semibold">Hủy</button>
        <button onclick="saveBudget()" class="flex-1 py-3 rounded-xl bg-blue-600 text-white font-bold">Lưu hạn mức</button>
      </div>
    </div>
  `);
}

async function saveBudget() {
  const limit_amount = Number(document.getElementById('mBdgAmt').value);
  if (!limit_amount || limit_amount <= 0) return showToast('Nhập số tiền > 0');
  try {
    const res = await callApi('upsertBudget', {
      month: state.month,
      category_id: document.getElementById('mBdgCat').value,
      limit_amount,
      alert_pct: 80,
      returnMonth: state.month
    });
    applyServerData(res.data);
    closeGenericModal();
    renderCurrentTab();
    showToast('Đã lưu hạn mức!');
  } catch (e) { showToast('Lỗi: ' + e.message); }
}

function openCategoryModal() {
  const expParents = state.categories.filter(c => c.is_active && c.type === 'EXPENSE' && !c.parent_id);
  openGenericModal(`
    <h3 class="font-bold text-base mb-3">Thêm hạng mục mới</h3>
    <div class="space-y-3 text-sm">
      <div><label class="text-xs text-slate-500">Loại</label>
        <select id="mCatType" class="w-full mt-1 p-2.5 border rounded-xl bg-white">
          <option value="EXPENSE">Chi tiền</option>
          <option value="INCOME">Thu tiền</option>
        </select>
      </div>
      <div><label class="text-xs text-slate-500">Thuộc nhóm cha (để trống nếu là nhóm chính)</label>
        <select id="mCatParent" class="w-full mt-1 p-2.5 border rounded-xl bg-white">
          <option value="">-- Là nhóm chính --</option>
          ${expParents.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')}
        </select>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div class="col-span-2"><label class="text-xs text-slate-500">Tên hạng mục</label><input id="mCatName" class="w-full mt-1 p-2.5 border rounded-xl" placeholder="VD: Học phí bé"></div>
        <div><label class="text-xs text-slate-500">Icon</label><input id="mCatIcon" value="📌" class="w-full mt-1 p-2.5 border rounded-xl"></div>
      </div>
      <div class="flex gap-2 pt-2">
        <button onclick="closeGenericModal()" class="flex-1 py-3 rounded-xl bg-slate-100 font-semibold">Hủy</button>
        <button onclick="saveCategory()" class="flex-1 py-3 rounded-xl bg-blue-600 text-white font-bold">Lưu hạng mục</button>
      </div>
    </div>
  `);
}

async function saveCategory() {
  const name = document.getElementById('mCatName').value.trim();
  if (!name) return showToast('Vui lòng nhập tên hạng mục');
  try {
    const res = await callApi('upsertCategory', {
      type: document.getElementById('mCatType').value,
      parent_id: document.getElementById('mCatParent').value,
      name,
      icon: document.getElementById('mCatIcon').value.trim() || '📌',
      returnMonth: state.month
    });
    applyServerData(res.data);
    closeGenericModal();
    showToast('Đã thêm hạng mục!');
  } catch (e) { showToast('Lỗi: ' + e.message); }
}

function openEditMembersModal() {
  openGenericModal(`
    <h3 class="font-bold text-base mb-2">Thành viên gia đình</h3>
    <p class="text-xs text-slate-500 mb-3">Nhập tên các thành viên, cách nhau bằng dấu phẩy</p>
    <input id="mMembers" value="${state.members.join(', ')}" class="w-full p-2.5 border rounded-xl text-sm mb-4" />
    <div class="flex gap-2">
      <button onclick="closeGenericModal()" class="flex-1 py-3 rounded-xl bg-slate-100 font-semibold text-sm">Hủy</button>
      <button onclick="saveMembers()" class="flex-1 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm">Lưu</button>
    </div>
  `);
}

async function saveMembers() {
  const arr = document.getElementById('mMembers').value.split(',').map(s => s.trim()).filter(Boolean);
  if (!arr.length) return showToast('Cần ít nhất 1 thành viên');
  try {
    const res = await callApi('updateMembers', { members: arr, returnMonth: state.month });
    applyServerData(res.data);
    closeGenericModal();
    renderCurrentTab();
    showToast('Đã cập nhật thành viên!');
  } catch (e) { showToast('Lỗi: ' + e.message); }
}

// Khởi chạy màn hình khóa PIN ngay khi mở app
lockApp();
