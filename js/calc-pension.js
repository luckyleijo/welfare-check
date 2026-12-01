// 기초연금 판정 계산 (금액 단위: 원/월, 재산은 원)
import CRITERIA_2026 from './criteria-2026.js';
import { gradeStatus } from './calc-basic.js';

const ffloor = (v) => Math.floor(v + 1e-6); // 부동소수점 오차 보정 후 내림
const floor10 = (v) => ffloor(v / 10) * 10;
const pos = (v) => (v > 0 ? v : 0);
const n0 = (v) => (Number.isFinite(+v) ? +v : 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 사람별 기초연금액 (감액 전). 국민연금 A급여액을 모르면 {min,max} 범위로 돌려줌
export function personalAmount(person, C = CRITERIA_2026) {
  const P = C.pension;
  const base = P.base, add = P.additional;
  const p150 = base * 1.5, p200 = base * 2, p250 = base * 2.5;
  if (person.pensionType !== 'np') return { min: base, max: base, exact: true };
  const np = n0(person.npAmount);
  if (np <= p150) return { min: base, max: base, exact: true };
  const hasA = person.aValue !== null && person.aValue !== undefined && person.aValue !== '';
  const byA = hasA ? base - (2 / 3) * n0(person.aValue) + add : null;
  if (np <= p200) {
    const by250 = p250 - np;
    if (hasA) {
      const v = floor10(clamp(Math.max(by250, byA), add, base));
      return { min: v, max: v, exact: true };
    }
    return { min: floor10(clamp(by250, add, base)), max: base, exact: false };
  }
  if (hasA) {
    const v = floor10(clamp(byA, add, base));
    return { min: v, max: v, exact: true };
  }
  return { min: add, max: base, exact: false };
}

export function pensionIncome(input, C = CRITERIA_2026) {
  const P = C.pension;
  const steps = [];
  let earned = 0;
  let publicIncome = 0;
  for (const p of input.people || []) {
    earned += ffloor(pos(n0(p.earned) - P.earnedDeduction) * P.earnedRate);
    if (p.pensionType === 'np' || p.pensionType === 'npOther') publicIncome += n0(p.npAmount);
  }
  const other = n0(input.otherIncome);
  const freeHouse = n0(input.freeHouse);
  const freeRent = freeHouse >= P.freeRent.minValue ? ffloor((freeHouse * P.freeRent.rate) / 12) : 0;
  const evaluation = earned + publicIncome + other + freeRent;
  steps.push({ label: '근로소득 (116만원 공제 후 70%)', value: earned });
  if (publicIncome) steps.push({ label: '국민연금 등 공적연금', value: publicIncome });
  if (other) steps.push({ label: '사업·임대·이자 등 기타 소득', value: other });
  if (freeRent) steps.push({ label: '자녀 명의 고가주택 무료임차소득 (연 0.78%)', value: freeRent });
  return { evaluation, earned, publicIncome, other, freeRent, steps };
}

export function pensionProperty(input, C = CRITERIA_2026) {
  const P = C.pension;
  const steps = [];
  const car = input.car || { kind: 'none' };
  const general = n0(input.property) + (car.kind === 'normal' ? n0(car.value) : 0);
  const luxury = car.kind === 'luxury' ? n0(car.value) : 0;
  const membership = n0(input.membership);
  const basic = P.basicProperty[input.region] || P.basicProperty.rural;
  const g = pos(general - basic);
  const f = pos(n0(input.financial) - P.financialDeduction);
  const net = pos(g + f - n0(input.debt));
  const monthly = ffloor((net * P.propertyRate) / 12);
  const conversion = monthly + luxury + membership;
  steps.push({ label: `일반재산 ${general.toLocaleString()}원 − 기본재산액 ${basic.toLocaleString()}원`, value: g });
  steps.push({ label: '금융재산 − 2,000만원', value: f });
  if (n0(input.debt)) steps.push({ label: '부채 공제', value: -n0(input.debt) });
  steps.push({ label: '× 연 4% ÷ 12개월', value: monthly });
  if (luxury) steps.push({ label: '고급자동차 (가액 전액)', value: luxury });
  if (membership) steps.push({ label: '회원권 (가액 전액)', value: membership });
  return { conversion, general, basic, monthly, luxury, membership, steps };
}

export function evaluatePension(input, C = CRITERIA_2026) {
  const P = C.pension;
  const couple = !!input.hasSpouse;
  const threshold = couple ? P.threshold.couple : P.threshold.single;
  const unknowns = new Set(input.unknowns || []);
  const notes = [];

  const inc = pensionIncome(input, C);
  const prop = pensionProperty(input, C);
  const recognized = inc.evaluation + prop.conversion;

  // 수급 대상자 (65세 이상, 직역연금 제외 아님)
  const people = input.people || [];
  const recipients = [];
  if (input.selfAge65 !== false) recipients.push(0);
  if (couple && input.spouseAge65 && people[1]) recipients.push(1);

  let status = gradeStatus(recognized, threshold, unknowns.size > 0);
  if (input.selfAge65 === false) {
    status = 'low';
    notes.push('기초연금은 만 65세 이상부터 받을 수 있어요. 65세 생일이 있는 달의 1개월 전 1일부터 신청할 수 있어요.');
  }
  if (input.jikyeok === 'yes') {
    status = 'low';
    notes.push('공무원·사학·군인·별정우체국 연금을 받는 분과 그 배우자는 기초연금 대상이 아니에요.');
  } else if (input.jikyeok === 'exception') {
    if (status === 'high') status = 'check';
    notes.push('직역 재직기간이 10년 미만인 연계퇴직연금이거나, 유족연금일시금 등을 받은 지 5년이 지났다면 예외로 받을 수 있어요. 주민센터에서 확인해 주세요.');
  }

  // 금액 계산
  const personal = recipients.map((i) => personalAmount(people[i] || {}, C));
  const both = recipients.length === 2;
  const reduce = both ? 1 - P.coupleReduction : 1;
  const afterCouple = personal.map((a) => ({ min: floor10(a.min * reduce), max: floor10(a.max * reduce), exact: a.exact }));

  const applyReversal = (amounts) => {
    const total = amounts.reduce((s, v) => s + v, 0);
    if (!total) return amounts;
    if (recognized + total <= threshold) return amounts;
    const minTotal = floor10(P.base * P.minimumRate * (both ? 2 : 1));
    const payable = Math.max(threshold - recognized, minTotal);
    if (payable >= total) return amounts;
    return amounts.map((v) => floor10((payable * v) / total));
  };
  const minAmounts = applyReversal(afterCouple.map((a) => a.min));
  const maxAmounts = applyReversal(afterCouple.map((a) => a.max));
  const exact = afterCouple.every((a) => a.exact);
  const reversal = maxAmounts.reduce((s, v) => s + v, 0) < afterCouple.reduce((s, a) => s + a.max, 0);

  if (both) notes.push('부부가 모두 받으면 각각 20%씩 감액돼요.');
  if (reversal) notes.push('소득인정액과 기초연금액을 합친 금액이 선정기준액을 넘지 않도록 일부 감액됐어요.');
  if (!exact) notes.push('국민연금을 받고 계셔서 A급여액에 따라 금액이 달라져요. 국민연금공단(☎1355)이나 주민센터에서 A급여액을 확인하면 정확히 계산할 수 있어요.');
  if (couple && !input.spouseAge65) notes.push('배우자가 65세가 되면 배우자도 신청할 수 있어요. (그때는 부부감액이 적용돼요)');

  const eligible = status !== 'low';
  return {
    year: C.year,
    couple,
    threshold,
    income: inc,
    property: prop,
    recognized,
    status,
    recipients,
    amounts: eligible
      ? recipients.map((i, k) => ({ who: i === 0 ? '본인' : '배우자', min: minAmounts[k], max: maxAmounts[k] }))
      : [],
    exact,
    notes,
  };
}
