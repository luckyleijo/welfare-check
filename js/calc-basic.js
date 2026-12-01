// 기초생활보장(생계·의료·주거·교육급여) 판정 계산
// 모든 금액 단위는 "원/월" (재산은 "원")
import CRITERIA_2026 from './criteria-2026.js';

const ffloor = (v) => Math.floor(v + 1e-6); // 부동소수점 오차 보정 후 내림
const floor10 = (v) => ffloor(v / 10) * 10;
const ceil10 = (v) => Math.ceil(v / 10) * 10;
const pos = (v) => (v > 0 ? v : 0);
const n0 = (v) => (Number.isFinite(+v) ? +v : 0);

// ── 기준 금액 ────────────────────────────────────────────
export function medianIncome(size, C = CRITERIA_2026) {
  const t = C.basic.median;
  if (size <= t.length) return t[size - 1];
  return t[t.length - 1] + (size - t.length) * C.basic.medianStep;
}

export function selectionLine(kind, size, C = CRITERIA_2026) {
  const s = C.basic.selection[kind];
  if (size <= s.table.length) return s.table[size - 1];
  return ffloor(medianIncome(size, C) * s.rate);
}

// 주거급여 기준임대료 (급지, 가구원 수)
export function standardRent(grade, size, C = CRITERIA_2026) {
  const t = C.basic.housingBenefit.standardRent[grade];
  if (size <= 5) return t[size - 1];
  if (size <= 7) return t[5];
  if (size <= 9) return t[6];
  if (size <= 11) return t[7];
  // 12인 이상: 2인 증가마다 10% 증가, 천원 미만 절사
  let rent = t[7];
  const steps = ffloor((size - 10) / 2); // 12~13인: 1번, 14~15인: 2번 …
  for (let i = 0; i < steps; i++) rent = ffloor((rent * 1.1) / 1000) * 1000;
  return rent;
}

// ── 판정 등급 ────────────────────────────────────────────
// high: 기준보다 5% 이상 여유 / check: 기준 ±5% 이내 또는 확인 필요 항목 / low: 5% 넘게 초과
export function gradeStatus(value, line, uncertain = false) {
  const ratio = value / line;
  if (ratio > 1.05) return 'low';
  if (uncertain || ratio > 0.95) return 'check';
  return 'high';
}

// ── 근로·사업소득 공제 ───────────────────────────────────
// types 중 가장 유리한(평가액이 가장 낮은) 공제 하나만 적용
export function earnedEvaluation(amount, types = [], C = CRITERIA_2026) {
  const D = C.basic.earnedDeduction;
  const list = types.length ? types : ['general'];
  let life = Infinity;
  let medical = Infinity;
  for (const t of list) {
    const d = D[t] || D.general;
    const v = pos(amount - d.base) * (1 - d.rate);
    life = Math.min(life, v);
    medical = Math.min(medical, d.medical ? v : amount);
  }
  return { life: ffloor(life), medical: ffloor(medical) };
}

// ── 사용대차 사적이전소득 ────────────────────────────────
export function usageLoanIncome(housing, size, C = CRITERIA_2026) {
  if (!housing || (housing.type !== 'familyFree' && housing.type !== 'otherFree')) return 0;
  const H = C.basic.housingBenefit;
  const base = standardRent(4, size, C) * H.usageLoanBase;
  const key = (housing.type === 'familyFree' ? 'family' : 'other') + (housing.freeScope === 'partial' ? 'Partial' : 'Whole');
  return ffloor(base * H.usageLoanRatio[key]);
}

// ── 재산의 소득환산액 ────────────────────────────────────
export function propertyConversion(input, C = CRITERIA_2026) {
  const B = C.basic;
  const region = B.propertyRegionOf[input.region] || 'other';
  const steps = [];
  const h = input.housing || {};

  // 1) 주거용재산
  let residentialRaw = 0;
  if (h.type === 'own') residentialRaw = n0(h.value);
  else if (h.type === 'rent') residentialRaw = ffloor(n0(h.deposit) * B.depositFactor);
  const cap = B.residentialCap[region];
  let residential = Math.min(residentialRaw, cap);
  const overflow = pos(residentialRaw - cap);

  // 2) 자동차
  const car = input.car || { kind: 'none' };
  const carGeneral = car.kind === 'general' ? n0(car.value) : 0;
  const car100 = car.kind === 'full' ? n0(car.value) : 0;

  // 3) 일반재산·금융재산
  let general = n0(input.otherProperty) + overflow + carGeneral;
  const financialRaw = n0(input.financial);
  const longTerm = Math.min(n0(input.longTermSavings), B.longTermSavingsFirstYear);
  let financial = pos(financialRaw - B.livingReserve - longTerm);
  const debt = n0(input.debt);

  // 재산범위 특례 판단
  const netAsset = residentialRaw + n0(input.otherProperty) + carGeneral + financialRaw - debt;
  const specialOk =
    netAsset <= B.specialNetAsset[region] &&
    financialRaw <= B.specialFinancial[region] &&
    car100 === 0;
  let special = null;
  if (specialOk && input.allIncapable) {
    special = 'incapable';
  } else if (specialOk && n0(input.hardToSell) > 0) {
    special = 'hardToSell';
    general = pos(general - n0(input.hardToSell));
  }

  steps.push({ label: '주거용재산 (한도 적용)', value: residential, note: overflow ? `한도 ${cap.toLocaleString()}원 초과분 ${overflow.toLocaleString()}원은 일반재산으로` : '' });
  steps.push({ label: '일반재산', value: general });
  steps.push({ label: `금융재산 (생활준비금 ${B.livingReserve / 10000}만원${longTerm ? `·장기저축 ${longTerm / 10000}만원` : ''} 공제 후)`, value: financial });

  if (special === 'incapable') {
    steps.push({ label: '재산범위 특례 적용 (근로무능력 가구) → 재산 소득환산 제외', value: 0 });
    return { region, conversion: car100, residential, general, financial, car100, special, steps, netAsset };
  }

  // 4) 기본재산액 공제: 주거용 → 일반 → 금융
  let basicLeft = B.basicProperty[region];
  const take = (v) => { const t = Math.min(v, basicLeft); basicLeft -= t; return v - t; };
  residential = take(residential);
  general = take(general);
  financial = take(financial);
  steps.push({ label: `기본재산액 공제 (${(B.basicProperty[region] / 10000).toLocaleString()}만원)`, value: B.basicProperty[region] - basicLeft });

  // 5) 부채 공제: 주거용 → 일반 → 금융 (100% 자동차에서는 빼지 않음)
  let debtLeft = debt;
  const takeDebt = (v) => { const t = Math.min(v, debtLeft); debtLeft -= t; return v - t; };
  residential = takeDebt(residential);
  general = takeDebt(general);
  financial = takeDebt(financial);
  if (debt) steps.push({ label: '부채 공제', value: debt - debtLeft });

  const convResidential = ffloor(residential * B.rate.residential);
  const convGeneral = ffloor(general * B.rate.general);
  const convFinancial = ffloor(financial * B.rate.financial);
  const conversion = convResidential + convGeneral + convFinancial + car100;
  steps.push({ label: `주거용재산 ${residential.toLocaleString()}원 × 1.04%`, value: convResidential });
  steps.push({ label: `일반재산 ${general.toLocaleString()}원 × 4.17%`, value: convGeneral });
  steps.push({ label: `금융재산 ${financial.toLocaleString()}원 × 6.26%`, value: convFinancial });
  if (car100) steps.push({ label: '자동차 (월 100% 환산)', value: car100 });
  if (special === 'hardToSell') steps.push({ label: '처분 곤란 재산은 소득환산에서 제외함', value: n0(input.hardToSell) });

  return { region, conversion, residential, general, financial, car100, special, steps, netAsset };
}

// ── 소득평가액 ───────────────────────────────────────────
export function incomeEvaluation(input, C = CRITERIA_2026) {
  const B = C.basic;
  const size = input.size;
  const median = medianIncome(size, C);
  const steps = [];

  let earnedRaw = 0, earnedLife = 0, earnedMed = 0;
  for (const e of input.earners || []) {
    const amt = n0(e.amount);
    earnedRaw += amt;
    const ev = earnedEvaluation(amt, e.types, C);
    earnedLife += ev.life;
    earnedMed += ev.medical;
  }
  const publicIncome = n0(input.publicIncome);
  const otherIncome = n0(input.otherIncome);

  // 사적이전소득
  const regular = n0(input.privateRegular);
  const regularFree = ffloor(median * B.privateTransfer.regularFreeRate);
  const regularCounted = pos(regular - regularFree);
  const occasional = n0(input.privateOccasional);
  const occasionalCounted = ffloor(pos(occasional - ffloor(median * B.privateTransfer.occasionalRate)) / 12);
  const privateCounted = regularCounted + occasionalCounted;

  // 가구특성별 지출비용·추가 지출요인
  const deductBenefits = Math.min(n0(input.deductibleBenefits), publicIncome);
  const medicalExpense = n0(input.medicalExpense);
  const npPremium = ffloor(n0(input.npPremium) * B.npPremiumDeductRate);
  const tuition = Math.min(ffloor(n0(input.tuitionSemester) / 6), earnedRaw);
  const expense = deductBenefits + medicalExpense + npPremium + tuition;

  const baseOther = publicIncome + otherIncome + privateCounted - expense;
  const life = pos(earnedLife + baseOther);
  const medical = pos(earnedMed + baseOther);

  steps.push({ label: '근로·사업소득 (실제)', value: earnedRaw });
  steps.push({ label: '근로·사업소득 (공제 후, 생계·주거·교육)', value: earnedLife });
  if (earnedMed !== earnedLife) steps.push({ label: '근로·사업소득 (공제 후, 의료급여)', value: earnedMed });
  if (publicIncome) steps.push({ label: '연금·수당', value: publicIncome });
  if (otherIncome) steps.push({ label: '임대·이자 등 기타 소득', value: otherIncome });
  if (regular || occasional) steps.push({ label: `사적이전소득 반영액 (정기지원은 ${regularFree.toLocaleString()}원까지 제외)`, value: privateCounted });
  if (deductBenefits) steps.push({ label: '장애수당·장애인연금·양육비 등 제외', value: -deductBenefits });
  if (medicalExpense) steps.push({ label: '만성질환 의료비 차감', value: -medicalExpense });
  if (npPremium) steps.push({ label: '국민연금 보험료 75% 차감', value: -npPremium });
  if (tuition) steps.push({ label: '대학생 등록금 차감 (학기 ÷ 6)', value: -tuition });

  return { life, medical, earnedRaw, earnedLife, earnedMed, privateCounted, expense, steps };
}

// ── 의료급여 부양의무자 ─────────────────────────────────
export function obligorCapacity(applicantSize, household, vulnerable, C = CRITERIA_2026) {
  const O = C.basic.obligor;
  const region = C.basic.propertyRegionOf[household.region] || 'other';
  const A = medianIncome(applicantSize, C);
  const B = medianIncome(household.size || 1, C);
  let incomeLimit = A * O.incomeA + B * O.incomeB;
  if (vulnerable) incomeLimit = Math.max(incomeLimit, (A + B) * O.vulnerableRate);
  const propLimit = (A + B) * O.propertyRate;

  const income = pos(n0(household.income) - n0(household.excludedIncome));

  let residential = n0(household.home);
  let rest = n0(household.otherProperty) + pos(n0(household.financial) - O.livingReserve) + n0(household.car);
  let basicLeft = O.basicProperty[region];
  let t = Math.min(residential, basicLeft); residential -= t; basicLeft -= t;
  t = Math.min(rest, basicLeft); rest -= t; basicLeft -= t;
  let debtLeft = n0(household.debt);
  t = Math.min(residential, debtLeft); residential -= t; debtLeft -= t;
  t = Math.min(rest, debtLeft); rest -= t; debtLeft -= t;
  const conversion = ffloor(residential * O.rate.residential + rest * O.rate.other);

  const incomeOk = income < incomeLimit;
  const propOk = conversion < propLimit;
  return {
    capable: !(incomeOk && propOk),
    income, incomeLimit: ffloor(incomeLimit), incomeOk,
    conversion, propLimit: ffloor(propLimit), propOk,
  };
}

function medicalObligorCheck(input, C) {
  const m = input.medicalObligor || {};
  const t = input.traits || {};
  if (m.applicantExempt) return { ok: true, uncertain: false, note: '30세 미만 한부모·자립준비청년 가구는 부양의무자 기준을 적용하지 않아요.' };
  if (m.hasObligor === 'no') return { ok: true, uncertain: false, note: '부양의무자(부모·자녀와 그 배우자)가 없어요.' };
  if (t.disabledSevere && input.obligorHigh === 'no') {
    return { ok: true, uncertain: false, note: '중증장애인이 있는 가구로, 부양의무자가 고소득·고재산이 아니면 부양의무자 기준을 적용하지 않아요.' };
  }
  const list = m.households || [];
  if (m.hasObligor === 'unknown' || !list.length) {
    return { ok: true, uncertain: true, note: '부양의무자(부모·자녀와 그 배우자)의 소득·재산 확인이 필요해요. 상세 모드에서 입력하면 판정할 수 있어요.' };
  }
  const vulnerable = !!(t.elderly || t.disabledSevere || t.disabledMild || t.singleParent || t.rareDisease);
  const results = list.map((h, i) => {
    if (h.exempt) return { index: i, exempt: true, capable: false };
    return { index: i, exempt: false, ...obligorCapacity(input.size, h, vulnerable, C) };
  });
  const anyCapable = results.some((r) => r.capable);
  const anyUnknown = list.some((h) => h.unknown);
  return {
    ok: !anyCapable,
    uncertain: anyUnknown,
    results,
    note: anyCapable
      ? '부양능력이 있는 부양의무자가 있어요. 실제로 부양을 받지 못하는 사정(연락 단절, 부양 거부 등)이 있으면 주민센터에 상담해 보세요.'
      : '입력한 부양의무자 모두 부양능력이 없는 것으로 계산됐어요.',
  };
}

// ── 전체 판정 ────────────────────────────────────────────
export function evaluateBasic(input, C = CRITERIA_2026) {
  const B = C.basic;
  const size = Math.max(1, ffloor(n0(input.size) || 1));
  input = { ...input, size };
  const unknowns = new Set(input.unknowns || []);
  const uncertainAll = unknowns.size > 0;

  const lines = {
    median: medianIncome(size, C),
    livelihood: selectionLine('livelihood', size, C),
    medical: selectionLine('medical', size, C),
    housing: selectionLine('housing', size, C),
    education: selectionLine('education', size, C),
  };

  const inc = incomeEvaluation(input, C);
  const prop = propertyConversion(input, C);
  const usage = usageLoanIncome(input.housing, size, C);

  const recognized = {
    life: inc.life + prop.conversion,
    medical: inc.medical + prop.conversion,
    housing: inc.life + prop.conversion + usage,
  };

  const benefits = {};

  // 생계급여
  {
    const highObligor = input.obligorHigh;
    const status0 = gradeStatus(recognized.life, lines.livelihood, uncertainAll || highObligor === 'unknown');
    const status = highObligor === 'yes' ? 'low' : status0;
    const amount = pos(lines.livelihood - recognized.life);
    const notes = [];
    if (highObligor === 'yes') notes.push('부모·자녀 중 연소득 1.3억원 또는 일반재산 12억원을 넘는 분이 있으면 생계급여 대상에서 제외돼요. 실제로 부양을 받지 못하면 주민센터에 상담해 보세요.');
    if (highObligor === 'unknown') notes.push('부모·자녀의 고소득·고재산 여부를 확인해야 해요.');
    benefits.livelihood = { line: lines.livelihood, recognized: recognized.life, status, amount: status === 'low' ? 0 : amount, notes };
  }

  // 의료급여
  {
    const ob = medicalObligorCheck(input, C);
    const byLivelihood = benefits.livelihood.status !== 'low' && recognized.life <= lines.livelihood;
    let status = gradeStatus(recognized.medical, lines.medical, uncertainAll || ob.uncertain);
    if (byLivelihood && status === 'low') status = benefits.livelihood.status;
    if (!ob.ok) status = 'low';
    const notes = [ob.note];
    if (byLivelihood && recognized.medical > lines.medical) notes.push('의료급여는 근로소득 공제 기준이 달라 기준을 넘지만, 생계급여 수급자는 의료급여도 함께 받아요.');
    const t = input.traits || {};
    if (status !== 'low') {
      notes.push(input.allIncapable
        ? '가족 모두 근로능력이 없는 가구라면 의료급여 1종에 해당할 수 있어요.'
        : '근로능력이 있는 가족이 있으면 보통 의료급여 2종이에요. (1종·2종은 근로능력 판정 후 결정)');
    }
    if (t.rareDisease && status === 'low') notes.push('희귀·중증난치질환 의료비를 빼면 기준 이하가 되는 경우, 해당 가구원만 의료급여를 받는 특례가 있어요.');
    benefits.medical = { line: lines.medical, recognized: recognized.medical, status, obligor: ob, notes };
  }

  // 주거급여
  {
    const H = B.housingBenefit;
    const h = input.housing || {};
    const grade = B.housingGradeOf[input.region] || 4;
    const status = gradeStatus(recognized.housing, lines.housing, uncertainAll);
    const notes = [];
    let amount = 0, kind = null, detail = {};
    if (usage) notes.push(`무상 거주(사용대차)로 월 ${usage.toLocaleString()}원이 주거급여 소득인정액에 더해졌어요.`);
    if (status !== 'low') {
      if (h.type === 'rent') {
        kind = 'rent';
        const std = standardRent(grade, size, C);
        const actual = n0(h.rent) + floor10((n0(h.deposit) * H.depositConversion) / 12);
        const baseAmt = Math.min(std, actual);
        const burden = recognized.housing > lines.livelihood ? floor10((recognized.housing - lines.livelihood) * H.selfBurdenRate) : 0;
        amount = ceil10(baseAmt - burden);
        if (actual > std * 5) amount = H.minimum;
        if (amount < H.minimum) amount = H.minimum;
        detail = { grade, standardRent: std, actualRent: actual, burden };
        if (h.landlordFamily) {
          amount = 0;
          notes.push('부모·자녀(1촌 직계혈족과 그 배우자)와 맺은 임대차 계약은 임차급여를 받을 수 없어요.');
        }
      } else if (h.type === 'own') {
        kind = 'repair';
        const rate = recognized.housing <= lines.livelihood ? 1 : recognized.housing <= lines.medical ? 0.9 : 0.8;
        const t = input.traits || {};
        detail = {
          rate,
          options: Object.entries(H.repair).map(([k, r]) => ({ key: k, label: r.label, cycle: r.cycle, amount: ffloor(r.amount * rate) })),
          selected: h.repair || null,
          extra: t.disabledSevere || t.disabledMild ? H.repairExtra.disabled : t.elderly ? H.repairExtra.elderly : 0,
        };
        notes.push('집 상태(보수 범위)는 LH 주택조사로 정해져요.');
      } else {
        kind = 'free';
        notes.push('무상 거주(사용대차)인 신규 가구는 임차급여가 지급되지 않아요. 주민센터에서 예외(지방생활보장위원회 심의 등)를 상담해 보세요.');
      }
    }
    benefits.housing = { line: lines.housing, recognized: recognized.housing, status, kind, amount, detail, notes };
  }

  // 교육급여
  {
    const t = input.traits || {};
    const status = gradeStatus(recognized.life, lines.education, uncertainAll);
    const notes = [];
    if (!t.student) notes.push('교육급여는 초·중·고 학생이 있는 가구가 받아요. 지금은 학생이 없어서 "학생이 있다면" 기준으로 보여드려요.');
    benefits.education = { line: lines.education, recognized: recognized.life, status, hasStudent: !!t.student, notes };
  }

  return { year: C.year, size, lines, income: inc, property: prop, usageLoan: usage, recognized, benefits, uncertain: uncertainAll };
}
