/* ===== LocalStorage 키 ===== */
const LS_DATA       = 'varco_data';
const LS_THRESHOLDS = 'varco_thresholds';
const LS_TAB        = 'varco_active_tab';
const LS_FILTER     = 'varco_product_filter';

/* ===== 전역 상태 ===== */
let rows      = [];
let thresholds = { errorRate: 5, cost: 10000 };
let activeFilter = 'all';
let barChart  = null;
let lineChart = null;

/* ===== 초기화 ===== */
function initApp() {
  loadFromStorage();
  bindNavTabs();
  bindDropZone();
  bindManualForm();
  bindPreviewActions();
  bindThresholdForm();
  bindFilterTabs();

  const savedTab = localStorage.getItem(LS_TAB) || 'upload';
  switchTab(savedTab);
  renderPreview();

  const savedFilter = localStorage.getItem(LS_FILTER) || 'all';
  setFilter(savedFilter, false);
}

/* ===== LocalStorage ===== */
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(LS_DATA);
    rows = raw ? JSON.parse(raw) : [];
  } catch { rows = []; }

  try {
    const rawTh = localStorage.getItem(LS_THRESHOLDS);
    if (rawTh) thresholds = JSON.parse(rawTh);
  } catch { /* 기본값 유지 */ }

  // 임계값 필드에 저장된 값 반영
  const thError = document.getElementById('th-error');
  const thCost  = document.getElementById('th-cost');
  if (thError) thError.value = thresholds.errorRate;
  if (thCost)  thCost.value  = thresholds.cost;
}

function saveToStorage() {
  localStorage.setItem(LS_DATA, JSON.stringify(rows));
}

function saveThresholdsToStorage() {
  localStorage.setItem(LS_THRESHOLDS, JSON.stringify(thresholds));
}

/* ===== 탭 전환 ===== */
function bindNavTabs() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `tab-${tabName}`);
  });
  localStorage.setItem(LS_TAB, tabName);

  if (tabName === 'dashboard') {
    renderKPICards();
    renderCharts();
  }
  if (tabName === 'threshold') {
    renderThresholdTable();
  }
}

/* ===== CSV 드래그앤드롭 ===== */
function bindDropZone() {
  const zone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('csv-file-input');

  zone.addEventListener('dragover', e => {
    e.preventDefault();
    zone.classList.add('drag-over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) parseCSV(file);
  });
  zone.addEventListener('click', e => {
    if (e.target !== fileInput && !e.target.closest('label')) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) parseCSV(fileInput.files[0]);
  });
}

/* ===== CSV 파싱 ===== */
const COL_MAP = {
  product:     ['product', '제품', 'name'],
  month:       ['month', '월', 'date'],
  calls:       ['calls', '호출', 'call_count', 'api_calls'],
  successRate: ['success', '성공', 'success_rate', 'successrate'],
  cost:        ['cost', '비용', 'price'],
  errorRate:   ['error', '오류', 'error_rate', 'errorrate'],
};

function mapHeader(header) {
  const h = header.toLowerCase().replace(/[\s_-]/g, '');
  for (const [field, keywords] of Object.entries(COL_MAP)) {
    if (keywords.some(k => h.includes(k.toLowerCase()))) return field;
  }
  return null;
}

function parseCSV(file) {
  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    complete(result) {
      const headers = result.meta.fields;
      const fieldMap = {};
      headers.forEach(h => {
        const mapped = mapHeader(h);
        if (mapped) fieldMap[mapped] = h;
      });

      const newRows = result.data.map(r => ({
        id: crypto.randomUUID(),
        product:     r[fieldMap.product]     || '',
        month:       r[fieldMap.month]       || '',
        calls:       Number(r[fieldMap.calls])       || 0,
        successRate: Number(r[fieldMap.successRate]) || 0,
        cost:        Number(r[fieldMap.cost])        || 0,
        errorRate:   Number(r[fieldMap.errorRate])   || 0,
      })).filter(r => r.product);

      rows = [...rows, ...newRows];
      saveToStorage();
      renderPreview();
    },
    error(err) { alert('CSV 파싱 오류: ' + err.message); }
  });
}

/* ===== 수동 행 입력 폼 ===== */
function bindManualForm() {
  document.getElementById('btn-add-row').addEventListener('click', addManualRow);
  document.getElementById('btn-clear-form').addEventListener('click', clearForm);
}

function addManualRow() {
  const product     = document.getElementById('f-product').value;
  const month       = document.getElementById('f-month').value;
  const calls       = parseFloat(document.getElementById('f-calls').value);
  const successRate = parseFloat(document.getElementById('f-success').value);
  const cost        = parseFloat(document.getElementById('f-cost').value);
  const errorRate   = parseFloat(document.getElementById('f-error').value);

  const errEl = document.getElementById('form-error');

  if (!month) {
    showFormError('월을 선택해 주세요.'); return;
  }
  if (isNaN(calls) || calls < 0) {
    showFormError('호출수는 0 이상의 숫자여야 합니다.'); return;
  }
  if (isNaN(successRate) || successRate < 0 || successRate > 100) {
    showFormError('성공률은 0~100 사이의 숫자여야 합니다.'); return;
  }
  if (isNaN(cost) || cost < 0) {
    showFormError('비용은 0 이상의 숫자여야 합니다.'); return;
  }
  if (isNaN(errorRate) || errorRate < 0 || errorRate > 100) {
    showFormError('오류율은 0~100 사이의 숫자여야 합니다.'); return;
  }

  errEl.classList.add('hidden');

  rows.push({ id: crypto.randomUUID(), product, month, calls, successRate, cost, errorRate });
  saveToStorage();
  renderPreview();
  clearForm();
}

function showFormError(msg) {
  const errEl = document.getElementById('form-error');
  errEl.textContent = msg;
  errEl.classList.remove('hidden');
}

function clearForm() {
  ['f-month','f-calls','f-success','f-cost','f-error'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('form-error').classList.add('hidden');
}

/* ===== 미리보기 테이블 ===== */
function renderPreview() {
  const card  = document.getElementById('preview-card');
  const tbody = document.getElementById('preview-tbody');
  const badge = document.getElementById('preview-count');

  if (rows.length === 0) {
    card.style.display = 'none';
    return;
  }
  card.style.display = '';
  badge.textContent = `${rows.length}행`;

  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${r.product}</td>
      <td>${r.month}</td>
      <td>${r.calls.toLocaleString()}</td>
      <td>${r.successRate}%</td>
      <td>${r.cost.toLocaleString()}</td>
      <td>${r.errorRate}%</td>
      <td><button class="btn-delete-row" data-id="${r.id}" title="삭제">×</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.btn-delete-row').forEach(btn => {
    btn.addEventListener('click', () => {
      rows = rows.filter(r => r.id !== btn.dataset.id);
      saveToStorage();
      renderPreview();
    });
  });
}

function bindPreviewActions() {
  document.getElementById('btn-confirm-upload').addEventListener('click', () => switchTab('dashboard'));
  document.getElementById('btn-clear-data').addEventListener('click', () => {
    if (confirm('모든 데이터를 삭제하시겠습니까?')) {
      rows = [];
      saveToStorage();
      renderPreview();
    }
  });
}

/* ===== 필터 탭 ===== */
function bindFilterTabs() {
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => setFilter(btn.dataset.filter, true));
  });
}

function setFilter(filter, save) {
  activeFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  if (save) localStorage.setItem(LS_FILTER, filter);
  renderKPICards();
  renderCharts();
}

function filteredRows() {
  if (activeFilter === 'all') return rows;
  return rows.filter(r => r.product === activeFilter);
}

/* ===== KPI 카드 ===== */
function renderKPICards() {
  const data = filteredRows();
  const emptyEl = document.getElementById('dashboard-empty');

  if (data.length === 0) {
    emptyEl.style.display = '';
    document.querySelector('.kpi-grid').style.display = 'none';
    document.querySelector('.charts-row').style.display = 'none';
    return;
  }

  emptyEl.style.display = 'none';
  document.querySelector('.kpi-grid').style.display = '';
  document.querySelector('.charts-row').style.display = '';

  const totalCalls   = data.reduce((s, r) => s + r.calls, 0);
  const avgSuccess   = data.reduce((s, r) => s + r.successRate, 0) / data.length;
  const totalCost    = data.reduce((s, r) => s + r.cost, 0);
  const maxError     = Math.max(...data.map(r => r.errorRate));

  document.getElementById('kpi-calls').textContent   = totalCalls.toLocaleString();
  document.getElementById('kpi-success').textContent = avgSuccess.toFixed(1) + '%';
  document.getElementById('kpi-cost').textContent    = totalCost.toLocaleString();
  document.getElementById('kpi-error').textContent   = maxError.toFixed(1) + '%';

  // 경고색 적용
  const errorEl = document.getElementById('kpi-error');
  errorEl.style.color = maxError > thresholds.errorRate ? 'var(--color-danger)' : '';
}

/* ===== 차트 ===== */
const CHART_COLORS = {
  'VARCO LLM': '#6B4EFF',
  'VARCO Art': '#4EFF9F',
  'VARCO X':   '#FF9F4E',
  'all':       '#6B4EFF',
};

function getChartDatasets(field) {
  if (activeFilter !== 'all') {
    const months  = [...new Set(rows.filter(r => r.product === activeFilter).map(r => r.month))].sort();
    const values  = months.map(m => {
      const found = rows.find(r => r.product === activeFilter && r.month === m);
      return found ? found[field] : 0;
    });
    return {
      labels: months,
      datasets: [{
        label: activeFilter,
        data: values,
        backgroundColor: CHART_COLORS[activeFilter],
        borderColor:     CHART_COLORS[activeFilter],
        borderWidth: 2,
        barThickness: 40,
      }]
    };
  }

  const products = ['VARCO LLM', 'VARCO Art', 'VARCO X'];
  const months   = [...new Set(rows.map(r => r.month))].sort();
  const datasets = products.map(p => ({
    label: p,
    data: months.map(m => {
      const found = rows.find(r => r.product === p && r.month === m);
      return found ? found[field] : 0;
    }),
    backgroundColor: CHART_COLORS[p],
    borderColor:     CHART_COLORS[p],
    borderWidth: 2,
    barThickness: 40,
  }));

  return { labels: months, datasets };
}

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color: 'rgba(255,255,255,0.7)', font: { size: 12 } } }
  },
  scales: {
    x: { ticks: { color: 'rgba(255,255,255,0.5)' }, grid: { color: 'rgba(255,255,255,0.15)' } },
    y: { ticks: { color: 'rgba(255,255,255,0.5)' }, grid: { color: 'rgba(255,255,255,0.15)' } },
  }
};

function renderCharts() {
  const data = filteredRows();
  if (data.length === 0) return;

  const barContainer  = document.querySelector('#chart-calls').parentElement;
  const lineContainer = document.querySelector('#chart-success').parentElement;

  barContainer.classList.add('fading');
  lineContainer.classList.add('fading');

  setTimeout(() => {
    // 막대차트 — 호출수
    const barData = getChartDatasets('calls');
    if (barChart) barChart.destroy();
    barChart = new Chart(document.getElementById('chart-calls'), {
      type: 'bar',
      data: barData,
      options: { ...CHART_DEFAULTS },
    });

    // 라인차트 — 성공률
    const lineData = getChartDatasets('successRate');
    lineData.datasets = lineData.datasets.map(ds => ({
      ...ds,
      type: 'line',
      fill: false,
      tension: 0.3,
      borderWidth: 2,
      pointRadius: 4,
    }));
    if (lineChart) lineChart.destroy();
    lineChart = new Chart(document.getElementById('chart-success'), {
      type: 'line',
      data: lineData,
      options: {
        ...CHART_DEFAULTS,
        scales: {
          ...CHART_DEFAULTS.scales,
          y: { ...CHART_DEFAULTS.scales.y, min: 0, max: 100,
               ticks: { ...CHART_DEFAULTS.scales.y.ticks, callback: v => v + '%' } }
        }
      },
    });

    barContainer.classList.remove('fading');
    lineContainer.classList.remove('fading');
  }, 150);
}

/* ===== 임계값 설정 ===== */
function bindThresholdForm() {
  document.getElementById('btn-save-threshold').addEventListener('click', saveThresholds);
}

function saveThresholds() {
  const errVal  = parseFloat(document.getElementById('th-error').value);
  const costVal = parseFloat(document.getElementById('th-cost').value);
  if (!isNaN(errVal))  thresholds.errorRate = errVal;
  if (!isNaN(costVal)) thresholds.cost      = costVal;
  saveThresholdsToStorage();
  renderThresholdTable();
  renderKPICards();
}

/* ===== 임계값 테이블 ===== */
function renderThresholdTable() {
  const tbody   = document.getElementById('threshold-tbody');
  const badge   = document.getElementById('exceeded-badge');
  const emptyEl = document.getElementById('threshold-empty');
  const card    = document.getElementById('threshold-table-card');

  if (rows.length === 0) {
    emptyEl.style.display = '';
    card.style.display    = 'none';
    badge.style.display   = 'none';
    return;
  }

  emptyEl.style.display = 'none';
  card.style.display    = '';

  let exceededCount = 0;

  const sorted = [...rows].sort((a, b) => a.product.localeCompare(b.product) || a.month.localeCompare(b.month));

  tbody.innerHTML = sorted.map(r => {
    const errExceeded  = r.errorRate > thresholds.errorRate;
    const costExceeded = r.cost      > thresholds.cost;
    if (errExceeded || costExceeded) exceededCount++;

    return `
      <tr>
        <td>${r.product}</td>
        <td>${r.month}</td>
        <td>${r.calls.toLocaleString()}</td>
        <td>${r.successRate}%</td>
        <td class="${costExceeded ? 'exceeded' : ''}">${r.cost.toLocaleString()}</td>
        <td class="${errExceeded  ? 'exceeded' : ''}">${r.errorRate}%</td>
      </tr>
    `;
  }).join('');

  if (exceededCount > 0) {
    badge.style.display  = '';
    badge.textContent    = `⚠ 이상 ${exceededCount}건`;
  } else {
    badge.style.display  = 'none';
  }
}

/* ===== 실행 ===== */
document.addEventListener('DOMContentLoaded', initApp);
