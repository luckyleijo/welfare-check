// 판정로직.md의 계산 예시와 사업안내 사례로 계산을 검증합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateBasic, medianIncome, selectionLine, standardRent, earnedEvaluation,
  usageLoanIncome, obligorCapacity,
} from '../js/calc-basic.js';
import { evaluatePension, personalAmount } from '../js/calc-pension.js';

const MAN = 10000;

test('기준 금액: 8인 가구 생계급여 선정기준 (사업안내 표 하단)', () => {
  assert.equal(medianIncome(8), 10474348);
  assert.equal(selectionLine('livelihood', 8), 3351791);
  assert.equal(selectionLine('medical', 3), 2143614);
});

test('근로소득 공제', () => {
  assert.deepEqual(earnedEvaluation(500000, ['senior']), { life: 210000, medical: 210000 });
  assert.deepEqual(earnedEvaluation(1000000, ['general']), { life: 700000, medical: 1000000 });
  assert.deepEqual(earnedEvaluation(900000, ['youth']), { life: 210000, medical: 210000 });
  // 여러 유형이면 가장 유리한 것 하나
  assert.equal(earnedEvaluation(900000, ['general', 'youth']).life, 210000);
});

test('예시 1: 서울 1인 67세, 근로 50만원, 자가 1억5천, 예금 1천 → 주거·교육 해당', () => {
  const r = evaluateBasic({
    size: 1, region: 'seoul', traits: { elderly: true }, allIncapable: true,
    earners: [{ amount: 50 * MAN, types: ['senior'] }],
    housing: { type: 'own', value: 15000 * MAN },
    financial: 1000 * MAN,
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  assert.equal(r.income.life, 210000);
  assert.equal(r.property.conversion, 530400 + 313000);
  assert.equal(r.recognized.life, 1053400);
  assert.equal(r.property.special, null); // 순재산 1억6천 > 서울 1억4,300만
  assert.equal(r.benefits.livelihood.status, 'low');
  // 의료급여 기준 1,025,695원보다 2.7% 높음 → ±5% 이내라 "확인 필요"
  assert.equal(r.benefits.medical.status, 'check');
  assert.equal(r.benefits.housing.status, 'high');
  assert.equal(r.benefits.education.status, 'high');
  assert.equal(r.benefits.housing.kind, 'repair');
  assert.equal(r.benefits.housing.detail.rate, 0.8);
  assert.equal(r.benefits.housing.detail.options[0].amount, 4720000);
});

test('예시 2: 주거급여 사업안내 101쪽 — 용인 3인 전세 7천, 소득인정액 190만 → 임차급여 177,800원', () => {
  // 소득인정액이 정확히 1,900,000원이 되도록 소득만 입력 (재산은 기본재산액 이하)
  const r = evaluateBasic({
    size: 3, region: 'gyeonggi', traits: {},
    publicIncome: 1900000 - 0, // 공적이전소득으로 맞춤
    housing: { type: 'rent', deposit: 7000 * MAN, rent: 0 },
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  // 보증금 7천 × 0.95 = 6,650만 < 경기 기본재산 8,000만 → 재산 환산 0
  assert.equal(r.property.conversion, 0);
  assert.equal(r.recognized.housing, 1900000);
  assert.equal(r.benefits.housing.detail.actualRent, 233330);
  assert.equal(r.benefits.housing.detail.burden, 55530);
  assert.equal(r.benefits.housing.amount, 177800);
});

test('재산: 주거용 한도 초과분은 일반재산 (사업안내 165쪽 세종 예시)', () => {
  const r = evaluateBasic({
    size: 1, region: 'metro', traits: {},
    housing: { type: 'own', value: 16600 * MAN }, otherProperty: 3000 * MAN,
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  // 한도 1억4,600만 초과 2천만 + 일반 3천만 = 5천만 × 4.17%, 주거용 1억4,600−7,700 = 6,900만 × 1.04%
  assert.equal(r.property.conversion, Math.floor(50000000 * 0.0417) + Math.floor(69000000 * 0.0104));
});

test('재산: 100% 자동차는 기본재산·부채를 빼지 않음', () => {
  const r = evaluateBasic({
    size: 2, region: 'other', traits: {},
    car: { kind: 'full', value: 800 * MAN }, debt: 2000 * MAN,
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  assert.equal(r.property.conversion, 8000000);
  assert.equal(r.benefits.livelihood.status, 'low');
});

test('재산범위 특례: 근로무능력 가구, 순재산 기준 이하 → 재산 환산 0', () => {
  const r = evaluateBasic({
    size: 1, region: 'other', traits: { elderly: true }, allIncapable: true,
    housing: { type: 'own', value: 8000 * MAN }, financial: 1000 * MAN,
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  assert.equal(r.property.special, 'incapable');
  assert.equal(r.property.conversion, 0);
});

test('사적이전소득: 2인 가구 정기지원 월 65만원 → 15%(629,894원) 초과분만 반영', () => {
  const r = evaluateBasic({
    size: 2, region: 'other', traits: {}, privateRegular: 650000,
    obligorHigh: 'no', medicalObligor: { hasObligor: 'no' },
  });
  assert.equal(r.income.privateCounted, 650000 - 629893); // 중위 4,199,292 × 15% = 629,893.8 → 내림
});

test('사용대차 사적이전소득 표 (사업안내 120쪽)', () => {
  assert.equal(usageLoanIncome({ type: 'familyFree', freeScope: 'whole' }, 1), 127200);
  assert.equal(usageLoanIncome({ type: 'familyFree', freeScope: 'partial' }, 4), 153972);
  assert.equal(usageLoanIncome({ type: 'otherFree', freeScope: 'partial' }, 7), 48240);
  assert.equal(standardRent(4, 8), 442000);
});

test('의료급여 부양의무자 부양능력 판정', () => {
  // 신청 1인(노인), 부양의무자 4인 가구 월소득 700만원, 재산 적음
  const r = obligorCapacity(1, { size: 4, region: 'seoul', income: 7000000, home: 30000 * MAN }, true);
  // 소득기준: max(A×40%+B, (A+B)×74%) = max(1,025,695+6,494,738, 9,058,042×0.74)
  assert.equal(r.incomeLimit, Math.floor(Math.max(2564238 * 0.4 + 6494738, (2564238 + 6494738) * 0.74)));
  assert.equal(r.incomeOk, true);
  assert.equal(r.capable, false);
  const r2 = obligorCapacity(1, { size: 2, region: 'other', income: 9000000 }, false);
  assert.equal(r2.capable, true);
});

test('기초연금 예시 1: 단독, 대도시, 근로 150만, 주택 2억, 예금 3천 → 349,700원', () => {
  const r = evaluatePension({
    hasSpouse: false, selfAge65: true, jikyeok: 'no', region: 'big',
    people: [{ earned: 150 * MAN, pensionType: 'none' }],
    property: 20000 * MAN, financial: 3000 * MAN,
  });
  assert.equal(r.income.evaluation, 238000);
  assert.equal(r.property.conversion, 250000);
  assert.equal(r.recognized, 488000);
  assert.equal(r.status, 'high');
  assert.deepEqual(r.amounts, [{ who: '본인', min: 349700, max: 349700 }]);
});

test('기초연금 예시 2: 국민연금 60만원, A급여액 모름 → 274,250 ~ 349,700원', () => {
  assert.deepEqual(personalAmount({ pensionType: 'np', npAmount: 600000 }), { min: 274250, max: 349700, exact: false });
  // A급여액을 알면 정확히: max(274,250, 349,700 − 2/3×300,000 + 174,850 = 324,550)
  assert.deepEqual(personalAmount({ pensionType: 'np', npAmount: 600000, aValue: 300000 }), { min: 324550, max: 324550, exact: true });
  // 200% 초과: A 산식만, 하한 부가연금액
  assert.deepEqual(personalAmount({ pensionType: 'np', npAmount: 1500000, aValue: 600000 }), { min: 174850, max: 174850, exact: true });
});

test('기초연금 부부감액과 소득역전방지 감액', () => {
  const r = evaluatePension({
    hasSpouse: true, spouseAge65: true, selfAge65: true, jikyeok: 'no', region: 'mid',
    people: [{ pensionType: 'none' }, { pensionType: 'none' }],
    otherIncome: 3500000,
  });
  // 부부 각 349,700 × 0.8 = 279,760 → 합계 559,520. 3,500,000 + 559,520 > 3,952,000 → 452,000을 나눔
  assert.equal(r.recognized, 3500000);
  assert.deepEqual(r.amounts.map((a) => a.max), [226000, 226000]);
});

test('기초연금 직역연금 수급자는 제외', () => {
  const r = evaluatePension({ hasSpouse: false, selfAge65: true, jikyeok: 'yes', region: 'big', people: [{ pensionType: 'none' }] });
  assert.equal(r.status, 'low');
  assert.deepEqual(r.amounts, []);
});
