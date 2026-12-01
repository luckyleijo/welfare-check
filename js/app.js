// 화면 흐름: 첫 화면 → 모드 선택 → 질문들 → 결과
import { BASIC_QUESTIONS, PENSION_QUESTIONS, EARNER_TYPES, REGION_OPTIONS } from './questions.js';
import { toBasicInput, toPensionInput } from './mapping.js';
import { evaluateBasic } from './calc-basic.js';
import { evaluatePension } from './calc-pension.js';
import CRITERIA from './criteria-2026.js';

const app = document.getElementById('app');
const MAN = 10000;

let s = freshState();
let history = []; // 지나온 화면 id

function freshState() {
  return {
    flow: null, mode: null, unknowns: new Set(),
    size: 1, traits: {}, earnerCount: 0, earners: [], obligors: [],
    pPeople: [{ pensionType: 'none' }, { pensionType: 'none' }],
  };
}

// ── 유틸 ────────────────────────────────────────────────
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (v) => `${Math.round(v).toLocaleString('ko-KR')}원`;
function manText(v) {
  v = Math.round(v);
  if (!v) return '0원';
  const eok = Math.floor(v / 100000000);
  const man = Math.floor((v % 100000000) / 10000);
  const rest = v % 10000;
  const parts = [];
  if (eok) parts.push(`${eok.toLocaleString()}억`);
  if (man) parts.push(`${man.toLocaleString()}만`);
  if (rest && !eok) parts.push(`${rest.toLocaleString()}`);
  return parts.join(' ') + '원';
}
const parseMan = (str) => {
  const v = parseFloat(String(str).replace(/[^0-9.]/g, ''));
  return Number.isFinite(v) ? Math.round(v * MAN) : 0;
};
const toManInput = (v) => (v ? String(+(v / MAN).toFixed(4)) : '');
const STATUS = {
  high: { label: '가능성 높음', cls: 'st-high', icon: '✓' },
  check: { label: '확인 필요', cls: 'st-check', icon: '?' },
  low: { label: '가능성 낮음', cls: 'st-low', icon: '–' },
};

function questions() {
  const list = s.flow === 'pension' ? PENSION_QUESTIONS : BASIC_QUESTIONS;
  return list.filter((q) => (!q.detail || s.mode === 'detail') && (!q.when || q.when(s)));
}

function go(id) {
  history.push(id);
  render();
}
function current() {
  return history[history.length - 1] || 'home';
}
function next() {
  const qs = questions();
  const idx = qs.findIndex((q) => q.id === current());
  const nextQ = qs[idx + 1];
  go(nextQ ? nextQ.id : 'result');
}
function back() {
  history.pop();
  // 조건이 바뀌어 더 이상 보이지 않는 질문은 건너뜀
  while (history.length && !['home', 'mode', 'result'].includes(current()) && !questions().some((q) => q.id === current())) history.pop();
  render();
}
function restart() {
  s = freshState();
  history = [];
  render();
}

// ── 공통 틀 ─────────────────────────────────────────────
function frame(inner, { progress = null, showBack = true } = {}) {
  const bar = progress
    ? `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.now}" aria-label="진행률">
         <div class="progress-fill" style="width:${Math.round((progress.now / progress.total) * 100)}%"></div>
       </div>
       <p class="progress-text">${progress.now} / 약 ${progress.total}단계</p>`
    : '';
  return `
    ${showBack && history.length ? `<button class="link-btn back" data-act="back">← 이전</button>` : ''}
    ${bar}
    <section class="card">${inner}</section>`;
}

function render() {
  const id = current();
  if (id === 'home') app.innerHTML = renderHome();
  else if (id === 'mode') app.innerHTML = renderMode();
  else if (id === 'result') app.innerHTML = s.flow === 'pension' ? renderPensionResult() : renderBasicResult();
  else {
    const q = questions().find((x) => x.id === id) || [...BASIC_QUESTIONS, ...PENSION_QUESTIONS].find((x) => x.id === id);
    app.innerHTML = renderQuestion(q);
  }
  const h = app.querySelector('h2');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  window.scrollTo({ top: 0 });
}

// ── 첫 화면 / 모드 ──────────────────────────────────────
function renderHome() {
  return frame(`
    <h2>무엇을 알아보고 싶으신가요?</h2>
    <p class="help">몇 가지 질문에 답하면 받을 수 있는지 바로 알려드려요. 입력한 내용은 저장되지 않아요.</p>
    <div class="options">
      <button class="opt big" data-act="flow" data-v="basic">
        <span class="opt-title">기초생활수급자</span>
        <span class="opt-sub">생계급여 · 의료급여 · 주거급여 · 교육급여</span>
      </button>
      <button class="opt big" data-act="flow" data-v="pension">
        <span class="opt-title">기초연금</span>
        <span class="opt-sub">만 65세 이상 어르신</span>
      </button>
      <button class="opt big" disabled>
        <span class="opt-title">차상위계층</span>
        <span class="opt-sub">준비 중이에요</span>
      </button>
    </div>`, { showBack: false });
}

function renderMode() {
  const isPension = s.flow === 'pension';
  return frame(`
    <h2>어떻게 확인할까요?</h2>
    <div class="options">
      <button class="opt big" data-act="mode" data-v="simple">
        <span class="opt-title">간편하게 확인</span>
        <span class="opt-sub">꼭 필요한 질문만 물어봐요 · ${isPension ? '약 1분' : '약 2~3분'}</span>
      </button>
      <button class="opt big" data-act="mode" data-v="detail">
        <span class="opt-title">자세하게 확인</span>
        <span class="opt-sub">${isPension ? 'A급여액, 회원권, 자녀 집 무상거주까지' : '공제 항목, 부양의무자 가구 정보까지'} · 사회복지 담당자 추천</span>
      </button>
    </div>`);
}

// ── 질문 화면 ───────────────────────────────────────────
function renderQuestion(q) {
  const qs = questions();
  const idx = Math.max(0, qs.findIndex((x) => x.id === q.id));
  const head = `<h2>${esc(q.title)}</h2>${q.help ? `<p class="help">${esc(q.help)}</p>` : ''}`;
  let body = '';
  switch (q.type) {
    case 'choice': body = renderChoice(q); break;
    case 'multi': body = renderMulti(q); break;
    case 'count': body = renderCount(q); break;
    case 'money': body = renderMoney(q); break;
    case 'earners': body = renderEarners(); break;
    case 'obligors': body = renderObligors(); break;
    case 'pensionPeople': body = renderPensionPeople(); break;
  }
  return frame(head + `<form class="qform" data-q="${q.id}" novalidate>${body}</form>`, { progress: { now: idx + 1, total: qs.length } });
}

function renderChoice(q) {
  return `<div class="options">${q.options.map((o, i) => `
    <button type="button" class="opt ${s[q.key] === o.value ? 'selected' : ''}" data-act="choice" data-key="${q.key}" data-i="${i}">
      <span class="opt-title">${esc(o.label)}</span>${o.sub ? `<span class="opt-sub">${esc(o.sub)}</span>` : ''}
    </button>`).join('')}</div>`;
}

function renderMulti(q) {
  const cur = s[q.key] || {};
  return `<div class="chips">${q.options.map((o) => `
      <label class="chip"><input type="checkbox" name="${q.key}" value="${o.value}" ${cur[o.value] ? 'checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}
    </div>
    <div class="actions">
      <button type="button" class="btn ghost" data-act="multiNone" data-key="${q.key}">해당 없음</button>
      <button type="submit" class="btn primary">다음</button>
    </div>`;
}

function renderCount(q) {
  const max = typeof q.max === 'function' ? q.max(s) : q.max;
  const v = Math.min(max, Math.max(q.min, s[q.key] ?? q.min));
  return `
    <div class="stepper">
      <button type="button" class="step-btn" data-act="step" data-d="-1" aria-label="하나 줄이기">−</button>
      <output class="step-val" id="stepVal" data-min="${q.min}" data-max="${max}" data-key="${q.key}" aria-live="polite">${v}</output>
      <span class="step-unit">명</span>
      <button type="button" class="step-btn" data-act="step" data-d="1" aria-label="하나 늘리기">＋</button>
    </div>
    <div class="actions"><button type="submit" class="btn primary">다음</button></div>`;
}

function moneyInput(key, label, value, extra = '') {
  return `
    <label class="field">
      <span class="field-label">${esc(label)}</span>
      <span class="money">
        <input type="text" inputmode="decimal" autocomplete="off" data-money="${key}" value="${esc(toManInput(value))}" placeholder="0" ${extra}>
        <span class="unit">만원</span>
      </span>
      <span class="field-hint" data-hint="${key}">${value ? '= ' + manText(value) : ''}</span>
    </label>`;
}

function renderMoney(q) {
  const fields = q.fields.filter((f) => !f.detail || s.mode === 'detail');
  return fields.map((f) => moneyInput(f.key, f.label, s[f.key])).join('') + `
    <div class="actions">
      <button type="button" class="btn ghost" data-act="unknown" data-keys="${fields.map((f) => f.key).join(',')}">잘 모르겠어요</button>
      <button type="submit" class="btn primary">다음</button>
    </div>`;
}

function renderEarners() {
  const count = s.earnerCount;
  while (s.earners.length < count) s.earners.push({ amount: 0, types: [] });
  const types = EARNER_TYPES.filter((t) => !t.detail || s.mode === 'detail');
  return Array.from({ length: count }, (_, i) => {
    const e = s.earners[i];
    return `<fieldset class="sub-card">
      <legend>${count > 1 ? `${i + 1}번째 분` : '일하는 분'}</legend>
      ${moneyInput(`earner.${i}.amount`, '한 달 근로·사업소득', e.amount)}
      <p class="field-label">이분에게 해당하는 것 <span class="muted">(여러 개면 가장 유리하게 계산해요)</span></p>
      <div class="chips">${types.map((t) => `
        <label class="chip"><input type="checkbox" data-earner-type="${i}" value="${t.value}" ${e.types.includes(t.value) ? 'checked' : ''}><span>${esc(t.label)}</span></label>`).join('')}
      </div>
    </fieldset>`;
  }).join('') + `<div class="actions"><button type="submit" class="btn primary">다음</button></div>`;
}

const PENSION_TYPES = [
  { value: 'none', label: '연금 없음' },
  { value: 'np', label: '국민연금 (노령연금)' },
  { value: 'npOther', label: '국민연금 (장애·유족연금)' },
  { value: 'basicRecipient', label: '기초생활수급자' },
  { value: 'disabilityPension', label: '장애인연금 수급자' },
];

function renderPensionPeople() {
  const who = s.pSpouse ? ['본인', '배우자'] : ['본인'];
  const p150 = CRITERIA.pension.base * 1.5;
  return who.map((name, i) => {
    const p = s.pPeople[i];
    const showNp = p.pensionType === 'np' || p.pensionType === 'npOther';
    const showA = s.mode === 'detail' && p.pensionType === 'np' && (p.npAmount || 0) > p150;
    return `<fieldset class="sub-card">
      <legend>${name}</legend>
      ${moneyInput(`pp.${i}.earned`, '한 달 근로소득 (월급·일용직 등)', p.earned)}
      <p class="field-label">받는 연금</p>
      <div class="chips radio">${PENSION_TYPES.map((t) => `
        <label class="chip"><input type="radio" name="ptype${i}" data-ptype="${i}" value="${t.value}" ${p.pensionType === t.value ? 'checked' : ''}><span>${esc(t.label)}</span></label>`).join('')}
      </div>
      ${showNp ? moneyInput(`pp.${i}.npAmount`, '국민연금 월 수령액', p.npAmount) : ''}
      ${showA ? `${moneyInput(`pp.${i}.aValue`, 'A급여액 (알면 입력, 모르면 비워 두세요)', p.aValue)}
        <p class="muted small">국민연금공단(☎1355)이나 주민센터에서 확인할 수 있어요.</p>` : ''}
    </fieldset>`;
  }).join('') + `<div class="actions"><button type="submit" class="btn primary">다음</button></div>`;
}

function renderObligors() {
  if (!s.obligors.length) s.obligors.push(blankObligor());
  const regionOpts = (sel) => REGION_OPTIONS.map((r) => `<option value="${r.value}" ${sel === r.value ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
  return s.obligors.map((o, i) => `
    <fieldset class="sub-card">
      <legend>부양의무자 가구 ${i + 1}</legend>
      <label class="field"><span class="field-label">관계 (메모용)</span>
        <input type="text" data-ob="${i}.name" value="${esc(o.name || '')}" placeholder="예: 큰아들 가구"></label>
      <div class="row2">
        <label class="field"><span class="field-label">가구원 수</span>
          <input type="number" min="1" max="15" inputmode="numeric" data-ob="${i}.size" value="${o.size || 1}"></label>
        <label class="field"><span class="field-label">사는 지역</span>
          <select data-ob="${i}.region">${regionOpts(o.region || 'other')}</select></label>
      </div>
      <label class="chip block"><input type="checkbox" data-ob="${i}.exempt" ${o.exempt ? 'checked' : ''}>
        <span>이 가구에 기초연금·장애인연금 수급자나 20세 이하 중증장애 아동이 있어요</span></label>
      <div class="ob-detail" ${o.exempt ? 'hidden' : ''}>
        ${moneyInput(`ob.${i}.income`, '가구 월소득 합계 (근로·사업·임대·연금)', o.income)}
        ${moneyInput(`ob.${i}.excludedIncome`, '그중 기초연금·장애수당·실업급여·노인일자리 소득', o.excludedIncome)}
        ${moneyInput(`ob.${i}.home`, '집 (공시가격 또는 전월세 보증금)', o.home)}
        ${moneyInput(`ob.${i}.otherProperty`, '그 외 부동산', o.otherProperty)}
        ${moneyInput(`ob.${i}.financial`, '예금·적금·주식·보험', o.financial)}
        ${moneyInput(`ob.${i}.car`, '자동차 가액', o.car)}
        ${moneyInput(`ob.${i}.debt`, '대출 잔액', o.debt)}
        <label class="chip block"><input type="checkbox" data-ob="${i}.unknown" ${o.unknown ? 'checked' : ''}>
          <span>정확히 몰라서 대략 입력했어요</span></label>
      </div>
      ${s.obligors.length > 1 ? `<button type="button" class="link-btn danger" data-act="obRemove" data-i="${i}">이 가구 삭제</button>` : ''}
    </fieldset>`).join('') + `
    ${s.obligors.length < 4 ? `<button type="button" class="btn ghost full" data-act="obAdd">＋ 부양의무자 가구 추가</button>` : ''}
    <div class="actions"><button type="submit" class="btn primary">결과 보기</button></div>`;
}

function blankObligor() {
  return { size: 1, region: s.region || 'other' };
}

// ── 입력값 읽기 ─────────────────────────────────────────
function collect(form) {
  const qid = form.dataset.q;
  const q = [...BASIC_QUESTIONS, ...PENSION_QUESTIONS].find((x) => x.id === qid);
  if (!q) return;
  if (q.type === 'multi') {
    const obj = {};
    form.querySelectorAll(`input[name="${q.key}"]`).forEach((c) => { obj[c.value] = c.checked; });
    s[q.key] = obj;
  }
  if (q.type === 'count') {
    const out = form.querySelector('#stepVal');
    s[q.key] = +out.textContent;
    if (q.key === 'size' && s.earnerCount > s.size) s.earnerCount = s.size;
  }
  form.querySelectorAll('[data-money]').forEach((inp) => {
    const key = inp.dataset.money;
    const raw = inp.value.trim();
    const v = parseMan(raw);
    if (key.startsWith('earner.')) {
      const [, i] = key.split('.');
      s.earners[+i].amount = v;
    } else if (key.startsWith('pp.')) {
      const [, i, f] = key.split('.');
      s.pPeople[+i][f] = f === 'aValue' && raw === '' ? '' : v;
    } else if (key.startsWith('ob.')) {
      const [, i, f] = key.split('.');
      s.obligors[+i][f] = v;
    } else {
      s[key] = v;
      if (raw !== '') s.unknowns.delete(key);
    }
  });
  form.querySelectorAll('[data-earner-type]').forEach((c) => {
    const e = s.earners[+c.dataset.earnerType];
    e.types = e.types.filter((t) => t !== c.value);
    if (c.checked) e.types.push(c.value);
  });
  form.querySelectorAll('[data-ptype]').forEach((r) => { if (r.checked) s.pPeople[+r.dataset.ptype].pensionType = r.value; });
  form.querySelectorAll('[data-ob]').forEach((el) => {
    const [i, f] = el.dataset.ob.split('.');
    const o = s.obligors[+i];
    if (el.type === 'checkbox') o[f] = el.checked;
    else if (f === 'size') o[f] = Math.max(1, +el.value || 1);
    else o[f] = el.value;
  });
}

// ── 결과: 기초생활 ──────────────────────────────────────
function statusPill(st) {
  const x = STATUS[st];
  return `<span class="pill ${x.cls}"><span aria-hidden="true">${x.icon}</span> ${x.label}</span>`;
}

function stepsTable(rows) {
  return `<table class="calc"><tbody>${rows.map((r) => `
    <tr><th scope="row">${esc(r.label)}${r.note ? `<br><span class="muted small">${esc(r.note)}</span>` : ''}</th>
    <td>${r.value < 0 ? '− ' + won(-r.value) : won(r.value)}</td></tr>`).join('')}</tbody></table>`;
}

function benefitCard(title, b, extra = '') {
  const ratio = Math.round((b.recognized / b.line) * 1000) / 10;
  return `
    <article class="benefit ${STATUS[b.status].cls}">
      <header><h3>${title}</h3>${statusPill(b.status)}</header>
      <p class="compare">소득인정액 <strong>${won(b.recognized)}</strong> / 기준 ${won(b.line)} <span class="muted">(${ratio}%)</span></p>
      ${extra}
      ${b.notes?.filter(Boolean).length ? `<ul class="notes">${b.notes.filter(Boolean).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    </article>`;
}

function renderBasicResult() {
  const input = toBasicInput(s);
  const r = evaluateBasic(input);
  const B = r.benefits;
  const any = Object.values(B).some((b) => b.status !== 'low');

  let housingExtra = '';
  if (B.housing.status !== 'low') {
    if (B.housing.kind === 'rent') {
      const d = B.housing.detail;
      housingExtra = `<p class="amount">예상 임차급여 <strong>월 ${won(B.housing.amount)}</strong></p>
        <p class="muted small">${d.grade}급지 기준임대료 ${won(d.standardRent)} · 실제 임차료 ${won(d.actualRent)}${d.burden ? ` · 자기부담분 ${won(d.burden)}` : ''}</p>`;
    } else if (B.housing.kind === 'repair') {
      const d = B.housing.detail;
      housingExtra = `<p class="amount">수선유지급여 <strong>${Math.round(d.rate * 100)}% 지원</strong></p>
        <ul class="opts-list">${d.options.map((o) => `<li class="${d.selected === o.key ? 'sel' : ''}">${esc(o.label)}: 최대 ${manText(o.amount)} (${o.cycle}년마다)</li>`).join('')}</ul>
        ${d.extra ? `<p class="muted small">편의시설 추가 지원 최대 ${manText(d.extra)}</p>` : ''}`;
    }
  }

  const ob = B.medical.obligor;
  const obTable = ob?.results?.length && !(ob.results.length === 1 && ob.results[0].exempt && !s.obligors.length)
    ? `<h4>의료급여 부양의무자 판정</h4><table class="calc"><thead><tr><th>가구</th><th>판정소득액 / 기준</th><th>재산환산액 / 기준</th><th>결과</th></tr></thead><tbody>
      ${ob.results.map((x) => {
        const name = esc(s.obligors[x.index]?.name || `가구 ${x.index + 1}`);
        return x.exempt
          ? `<tr><td>${name}</td><td colspan="2">기초연금·장애인연금 수급자 등 → 기준 적용 안 함</td><td>충족</td></tr>`
          : `<tr><td>${name}</td><td>${won(x.income)} / ${won(x.incomeLimit)}</td><td>${won(x.conversion)} / ${won(x.propLimit)}</td><td>${x.capable ? '부양능력 있음' : '부양능력 없음'}</td></tr>`;
      }).join('')}</tbody></table>`
    : '';

  return frame(`
    <h2>확인 결과</h2>
    <p class="help">${r.size}인 가구 · ${esc(REGION_OPTIONS.find((x) => x.value === s.region)?.label || '')} · ${r.year}년 기준</p>
    ${any
      ? `<p class="summary good">받을 수 있는 급여가 있어요. 주민센터에서 신청해 보세요.</p>`
      : `<p class="summary">지금 입력한 내용으로는 받기 어려워 보여요. 그래도 사정에 따라 달라질 수 있으니 상담을 받아 보세요.</p>`}
    ${benefitCard('생계급여', B.livelihood, B.livelihood.status !== 'low' && B.livelihood.amount ? `<p class="amount">예상 생계급여 <strong>월 ${won(B.livelihood.amount)}</strong></p>` : '')}
    ${benefitCard('의료급여', B.medical)}
    ${benefitCard('주거급여', B.housing, housingExtra)}
    ${benefitCard('교육급여', B.education)}

    <details class="breakdown">
      <summary>계산 내역 보기 (담당자용)</summary>
      <h4>소득평가액</h4>
      ${stepsTable(r.income.steps)}
      <p class="sum">소득평가액: 생계·주거·교육 <strong>${won(r.income.life)}</strong>${r.income.medical !== r.income.life ? ` · 의료 <strong>${won(r.income.medical)}</strong>` : ''}</p>
      <h4>재산의 소득환산액</h4>
      ${stepsTable(r.property.steps)}
      <p class="sum">재산의 소득환산액 <strong>${won(r.property.conversion)}</strong></p>
      ${r.usageLoan ? `<p class="sum">사용대차 사적이전소득 (주거급여만) <strong>${won(r.usageLoan)}</strong></p>` : ''}
      <h4>급여별 선정기준 (${r.size}인)</h4>
      <table class="calc"><tbody>
        <tr><th>기준 중위소득</th><td>${won(r.lines.median)}</td></tr>
        <tr><th>생계급여 (32%)</th><td>${won(r.lines.livelihood)}</td></tr>
        <tr><th>의료급여 (40%)</th><td>${won(r.lines.medical)}</td></tr>
        <tr><th>주거급여 (48%)</th><td>${won(r.lines.housing)}</td></tr>
        <tr><th>교육급여 (50%)</th><td>${won(r.lines.education)}</td></tr>
      </tbody></table>
      ${obTable}
    </details>
    ${resultFooter()}`, { showBack: true });
}

// ── 결과: 기초연금 ──────────────────────────────────────
function renderPensionResult() {
  const r = evaluatePension(toPensionInput(s));
  const amountHtml = r.amounts.length
    ? `<div class="amount-box">${r.amounts.map((a) => `
        <p><span>${a.who}</span><strong>${a.min === a.max ? `월 ${won(a.max)}` : `월 ${won(a.min)} ~ ${won(a.max)}`}</strong></p>`).join('')}
        ${r.amounts.length > 1 ? `<p class="total"><span>부부 합계</span><strong>${r.amounts[0].min + r.amounts[1].min === r.amounts[0].max + r.amounts[1].max ? `월 ${won(r.amounts[0].max + r.amounts[1].max)}` : `월 ${won(r.amounts[0].min + r.amounts[1].min)} ~ ${won(r.amounts[0].max + r.amounts[1].max)}`}</strong></p>` : ''}
      </div>`
    : '';
  const showCompare = s.pSelf65 !== false && s.pJikyeok !== 'yes';
  return frame(`
    <h2>확인 결과</h2>
    <p class="help">${r.couple ? '부부가구' : '단독가구'} · ${r.year}년 기준</p>
    <article class="benefit ${STATUS[r.status].cls}">
      <header><h3>기초연금</h3>${statusPill(r.status)}</header>
      ${showCompare ? `<p class="compare">소득인정액 <strong>${won(r.recognized)}</strong> / 선정기준액 ${won(r.threshold)}</p>` : ''}
      ${amountHtml}
      ${r.notes.length ? `<ul class="notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    </article>
    ${showCompare ? `
    <details class="breakdown">
      <summary>계산 내역 보기 (담당자용)</summary>
      <h4>소득평가액</h4>
      ${stepsTable(r.income.steps)}
      <p class="sum">소득평가액 <strong>${won(r.income.evaluation)}</strong></p>
      <h4>재산의 소득환산액</h4>
      ${stepsTable(r.property.steps)}
      <p class="sum">재산의 소득환산액 <strong>${won(r.property.conversion)}</strong></p>
      <p class="sum">소득인정액 <strong>${won(r.recognized)}</strong></p>
    </details>` : ''}
    ${resultFooter()}`, { showBack: true });
}

function resultFooter() {
  const other = s.flow === 'pension' ? 'basic' : 'pension';
  return `
    <aside class="apply">
      <h3>신청은 이렇게 해요</h3>
      <ul>
        <li>주민등록 주소지 <strong>행정복지센터(주민센터)</strong>에 방문 신청</li>
        <li>온라인: <strong>복지로</strong>(www.bokjiro.go.kr)</li>
        <li>문의: 보건복지상담센터 <a href="tel:129"><strong>☎ 129</strong></a>${s.flow === 'pension' ? ' · 국민연금공단 <a href="tel:1355"><strong>☎ 1355</strong></a>' : ''}</li>
      </ul>
      <p class="muted small">이 결과는 입력한 내용으로 계산한 모의 판정이에요. 실제 결과는 주민센터의 소득·재산 조사로 결정돼요.</p>
    </aside>
    <div class="actions wrap">
      <button class="btn ghost" data-act="print">인쇄하기</button>
      <button class="btn ghost" data-act="switch" data-v="${other}">${other === 'pension' ? '기초연금도 알아보기' : '기초생활수급자도 알아보기'}</button>
      <button class="btn primary" data-act="restart">처음으로</button>
    </div>`;
}

// ── 이벤트 ──────────────────────────────────────────────
app.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  if (act === 'back') return back();
  if (act === 'restart') return restart();
  if (act === 'print') {
    app.querySelectorAll('details').forEach((d) => { d.open = true; });
    return window.print();
  }
  if (act === 'flow') { s.flow = btn.dataset.v; return go('mode'); }
  if (act === 'switch') {
    const keep = s.mode;
    s.flow = btn.dataset.v; s.mode = keep;
    history = ['mode'];
    return next();
  }
  if (act === 'mode') { s.mode = btn.dataset.v; return next(); }
  if (act === 'choice') {
    const q = [...BASIC_QUESTIONS, ...PENSION_QUESTIONS].find((x) => x.key === btn.dataset.key);
    s[q.key] = q.options[+btn.dataset.i].value;
    return next();
  }
  if (act === 'multiNone') { s[btn.dataset.key] = {}; return next(); }
  if (act === 'step') {
    const out = document.getElementById('stepVal');
    const v = Math.min(+out.dataset.max, Math.max(+out.dataset.min, +out.textContent + +btn.dataset.d));
    out.textContent = v;
    return;
  }
  if (act === 'unknown') {
    btn.dataset.keys.split(',').forEach((k) => { s[k] = 0; s.unknowns.add(k); });
    return next();
  }
  if (act === 'obAdd') { collect(btn.closest('form')); s.obligors.push(blankObligor()); return render(); }
  if (act === 'obRemove') { collect(btn.closest('form')); s.obligors.splice(+btn.dataset.i, 1); return render(); }
});

app.addEventListener('submit', (ev) => {
  ev.preventDefault();
  collect(ev.target);
  next();
});

app.addEventListener('input', (ev) => {
  const inp = ev.target;
  if (inp.dataset.money) {
    const hint = app.querySelector(`[data-hint="${CSS.escape(inp.dataset.money)}"]`);
    const v = parseMan(inp.value);
    if (hint) hint.textContent = v ? '= ' + manText(v) : '';
  }
});

app.addEventListener('change', (ev) => {
  const el = ev.target;
  // 연금 종류를 바꾸면 금액 칸이 나타나도록 다시 그림
  if (el.dataset.ptype !== undefined) { collect(el.closest('form')); render(); }
  if (el.dataset.ob && el.dataset.ob.endsWith('.exempt')) {
    const detail = el.closest('fieldset').querySelector('.ob-detail');
    if (detail) detail.hidden = el.checked;
  }
});

// 국민연금 금액을 입력하면 A급여액 칸 표시 여부가 바뀔 수 있음
app.addEventListener('focusout', (ev) => {
  const k = ev.target.dataset?.money;
  if (k && /^pp\.\d\.npAmount$/.test(k) && s.mode === 'detail') {
    const form = ev.target.closest('form');
    const before = s.pPeople.map((p) => p.npAmount);
    collect(form);
    const p150 = CRITERIA.pension.base * 1.5;
    const changed = s.pPeople.some((p, i) => (before[i] || 0) > p150 !== (p.npAmount || 0) > p150);
    if (changed) render();
  }
});

render();
