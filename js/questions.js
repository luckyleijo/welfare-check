// 질문 정의
// type: choice(하나 고르기) / multi(여러 개) / count(숫자 고르기) / money(금액 입력) / earners / obligors
// detail: true 이면 상세 모드에서만 묻습니다.
// when(s): 이 질문을 보여줄 조건
import { evaluateBasic } from './calc-basic.js';
import { toBasicInput } from './mapping.js';

const yesNo = [
  { value: true, label: '예' },
  { value: false, label: '아니요' },
];

// 의료급여 기준을 이미 크게 넘으면 부양의무자 질문을 건너뜀
function medicalStillPossible(s) {
  try {
    const r = evaluateBasic(toBasicInput({ ...s, moHas: 'no' }));
    return r.benefits.medical.status !== 'low';
  } catch {
    return true;
  }
}

export const REGION_OPTIONS = [
  { value: 'seoul', label: '서울' },
  { value: 'gyeonggi', label: '경기도' },
  { value: 'incheon', label: '인천' },
  { value: 'metro', label: '광역시·세종·창원', sub: '부산, 대구, 광주, 대전, 울산, 세종, 창원' },
  { value: 'other', label: '그 외 지역', sub: '도의 시·군 (경기도 제외)' },
];

export const EARNER_TYPES = [
  { value: 'general', label: '해당 없음 (일반)' },
  { value: 'senior', label: '65세 이상 · 등록장애인 · 북한이탈주민' },
  { value: 'youth', label: '34세 이하 · 대학생' },
  { value: 'pregnant', label: '임신 중 · 출산 후 6개월 미만' },
  { value: 'rehab', label: '장애인 직업재활사업 참여', detail: true },
];

export const BASIC_QUESTIONS = [
  {
    id: 'size', type: 'count', key: 'size', min: 1, max: 15,
    title: '함께 사는 가족은 몇 명인가요?',
    help: '본인을 포함해서 주민등록상 함께 사는 가족 수예요. 따로 사는 자녀는 넣지 않아요.',
  },
  {
    id: 'region', type: 'choice', key: 'region', options: REGION_OPTIONS,
    title: '어디에 사시나요?',
    help: '사는 지역에 따라 재산에서 빼 주는 금액과 주거급여 기준이 달라요.',
  },
  {
    id: 'traits', type: 'multi', key: 'traits',
    title: '가족 중에 해당하는 분이 있나요?',
    help: '해당하는 것을 모두 골라 주세요. 없으면 "해당 없음"을 눌러요.',
    options: [
      { value: 'elderly', label: '65세 이상 어르신' },
      { value: 'disabledSevere', label: '장애의 정도가 심한 장애인' },
      { value: 'disabledMild', label: '장애의 정도가 심하지 않은 장애인' },
      { value: 'child', label: '18세 미만 아동' },
      { value: 'student', label: '초·중·고 학생' },
      { value: 'singleParent', label: '한부모 가구' },
      { value: 'rareDisease', label: '희귀·중증난치질환, 암 등 중증질환자' },
      { value: 'pregnant', label: '임신 중이거나 출산 후 6개월 미만' },
    ],
  },
  {
    id: 'allIncapable', type: 'choice', key: 'allIncapable', options: yesNo,
    title: '가족 모두가 일하기 어려운 분들인가요?',
    help: '가족 전원이 18세 미만, 65세 이상, 장애인, 또는 질병·부상으로 일할 수 없는 분이면 "예"예요. 재산 계산 특례와 의료급여 1종 안내에 쓰여요.',
  },
  {
    id: 'earnerCount', type: 'count', key: 'earnerCount', min: 0, max: (s) => s.size || 1,
    title: '일해서 돈을 버는 가족은 몇 명인가요?',
    help: '월급, 아르바이트, 일용직, 장사, 농사 등으로 소득이 있는 사람 수예요.',
  },
  {
    id: 'earners', type: 'earners', when: (s) => s.earnerCount > 0,
    title: '한 달에 얼마를 버나요?',
    help: '세금 떼기 전 금액(월평균)을 적어 주세요. 사람마다 해당하는 항목을 고르면 공제가 달라져요.',
  },
  {
    id: 'publicIncome', type: 'money',
    title: '매달 받는 연금이나 수당이 있나요?',
    help: '국민연금, 기초연금, 장애수당, 장애인연금, 한부모 양육비, 실업급여 등을 모두 더해 주세요. 아동수당·부모급여·양육수당은 넣지 않아요.',
    fields: [{ key: 'publicIncome', label: '연금·수당 합계 (월)' }],
  },
  {
    id: 'deductibleBenefits', type: 'money',
    when: (s) => s.publicIncome > 0 && (s.mode === 'detail' || s.traits?.disabledSevere || s.traits?.disabledMild || s.traits?.singleParent),
    title: '그중에 장애·양육 관련 수당은 얼마인가요?',
    help: '장애수당, 장애아동수당, 장애인연금, 한부모 아동양육비, 노인장기요양 특별현금급여는 소득에서 빼 줘요.',
    fields: [{ key: 'deductibleBenefits', label: '장애·양육 관련 수당 (월)' }],
  },
  {
    id: 'otherIncome', type: 'money', detail: true,
    title: '임대료나 이자 같은 다른 소득이 있나요?',
    help: '세를 놓아 받는 돈, 예금 이자, 개인연금 등 (월평균)',
    fields: [{ key: 'otherIncome', label: '기타 소득 (월)' }],
  },
  {
    id: 'private', type: 'money',
    title: '가족·친척·후원자에게 받는 돈이 있나요?',
    help: '1년에 6번 이상 받으면 "정기적"이에요. 가구 기준 중위소득의 15%까지는 소득으로 보지 않아요.',
    fields: [
      { key: 'privateRegular', label: '정기적으로 받는 돈 (월)' },
      { key: 'privateOccasional', label: '가끔 받는 돈 (1년 합계)', detail: true },
    ],
  },
  {
    id: 'expenses', type: 'money', detail: true,
    title: '매달 나가는 돈 중에 해당되는 게 있나요?',
    help: '해당하는 것만 적어 주세요. 소득에서 빼 줘요.',
    fields: [
      { key: 'medicalExpense', label: '3개월 이상 꾸준히 나가는 의료비 (월평균)' },
      { key: 'npPremium', label: '본인이 내는 국민연금 보험료 (월)' },
      { key: 'tuitionSemester', label: '34세 이하 대학생 등록금 (한 학기)' },
    ],
  },
  {
    id: 'housingType', type: 'choice', key: 'housingType',
    title: '지금 사는 집은 어떤 형태인가요?',
    options: [
      { value: 'own', label: '내 집 (가족 명의 포함)' },
      { value: 'rent', label: '전세 · 월세' },
      { value: 'familyFree', label: '부모·자녀 집에 무상으로', sub: '돈을 내지 않고 살아요' },
      { value: 'otherFree', label: '형제·친척·지인 집에 무상으로' },
    ],
  },
  {
    id: 'houseValue', type: 'money', when: (s) => s.housingType === 'own',
    title: '집의 공시가격은 얼마인가요?',
    help: '부동산공시가격알리미(realtyprice.kr)에서 주소로 확인할 수 있어요. 시세가 아니라 공시가격이에요.',
    fields: [{ key: 'houseValue', label: '공시가격' }],
  },
  {
    id: 'rentInfo', type: 'money', when: (s) => s.housingType === 'rent',
    title: '보증금과 월세는 얼마인가요?',
    help: '전세면 월세는 0으로 두세요.',
    fields: [
      { key: 'deposit', label: '보증금 (전세금)' },
      { key: 'monthlyRent', label: '월세 (월)' },
    ],
  },
  {
    id: 'landlordFamily', type: 'choice', key: 'landlordFamily', options: yesNo, when: (s) => s.housingType === 'rent',
    title: '집주인이 부모님이나 자녀(며느리·사위 포함)인가요?',
    help: '부모·자녀와 맺은 임대차 계약은 주거급여(임차급여)를 받을 수 없어요.',
  },
  {
    id: 'freeScope', type: 'choice', key: 'freeScope', when: (s) => s.housingType === 'familyFree' || s.housingType === 'otherFree',
    title: '집 전체를 쓰시나요, 방만 쓰시나요?',
    options: [
      { value: 'whole', label: '집 전체(또는 한 층)를 따로 써요' },
      { value: 'partial', label: '방만 쓰고 부엌·욕실은 같이 써요' },
    ],
  },
  {
    id: 'repair', type: 'choice', key: 'repair', detail: true, when: (s) => s.housingType === 'own',
    title: '집에 어떤 수리가 필요한가요?',
    help: '주거급여(수선유지급여) 안내에 쓰여요. 실제 보수 범위는 LH 주택조사로 정해져요.',
    options: [
      { value: 'light', label: '도배·장판 정도' },
      { value: 'mid', label: '창호·단열·난방 공사' },
      { value: 'major', label: '지붕·욕실·주방 개량' },
      { value: null, label: '잘 모르겠어요' },
    ],
  },
  {
    id: 'otherProperty', type: 'money',
    title: '사는 집 말고 다른 집·땅·건물이 있나요?',
    help: '공시가격 기준이에요. 상가 보증금도 여기에 더해 주세요.',
    fields: [{ key: 'otherProperty', label: '다른 부동산 합계' }],
  },
  {
    id: 'financial', type: 'money',
    title: '예금·적금·주식·보험을 모두 합치면 얼마인가요?',
    help: '보험은 지금 해약하면 받는 금액(해약환급금)이에요. 가구당 500만원은 빼 줘요.',
    fields: [
      { key: 'financial', label: '금융재산 합계' },
      { key: 'longTermSavings', label: '그중 3년 이상 가입한 저축 상품', detail: true },
    ],
  },
  {
    id: 'debt', type: 'money',
    title: '갚아야 할 대출이 있나요?',
    help: '은행·공공기관 대출, 법원에서 확인된 빚이에요. 담보 설정액이 아니라 실제 남은 대출금이에요.',
    fields: [{ key: 'debt', label: '대출 잔액' }],
  },
  {
    id: 'carKind', type: 'choice', key: 'carKind',
    title: '자동차가 있나요?',
    help: '차 종류에 따라 재산 계산이 크게 달라져요.',
    options: [
      { value: 'none', label: '없어요' },
      { value: 'excluded', label: '장애인 차량 또는 생업용 차량', sub: '심한 장애인이 타는 2,000cc 미만 차, 화물차·일에 직접 쓰는 차' },
      { value: 'general', label: '오래되거나 저렴한 소형차', sub: '2,000cc 미만이면서 10년 이상 됐거나 500만원 미만 (다자녀·6인 이상 가구는 2,500cc 미만 7인승 이상)' },
      { value: 'full', label: '그 외 자동차', sub: '위에 해당하지 않는 차. 차량가액 전체가 소득으로 계산돼요' },
    ],
  },
  {
    id: 'carValue', type: 'money', when: (s) => s.carKind === 'general' || s.carKind === 'full',
    title: '차량가액은 얼마인가요?',
    help: '보험개발원 차량기준가액이에요. 모르면 비슷한 중고차 시세로 적어 주세요.',
    fields: [{ key: 'carValue', label: '차량가액' }],
  },
  {
    id: 'hardToSell', type: 'money', detail: true, when: (s) => s.otherProperty > 0 || s.houseValue > 0,
    title: '팔기 어려운 재산이 있나요?',
    help: '가압류·경매 중이거나 개발제한구역이라 팔기 어려운 재산이에요. 순재산이 기준 이하면 계산에서 빼 줘요.',
    fields: [{ key: 'hardToSell', label: '팔기 어려운 재산 금액' }],
  },
  {
    id: 'obligorHigh', type: 'choice', key: 'obligorHigh',
    title: '부모님이나 자녀 중에 아주 부유한 분이 있나요?',
    help: '연소득 1억3천만원(월 1,084만원) 또는 일반재산 12억원을 넘는 분이 있으면 생계급여를 받기 어려워요. 부모·자녀의 배우자도 포함해요.',
    options: [
      { value: 'no', label: '없어요' },
      { value: 'yes', label: '있어요' },
      { value: 'unknown', label: '잘 모르겠어요' },
    ],
  },
  {
    id: 'moApplicantExempt', type: 'choice', key: 'moApplicantExempt', options: yesNo,
    when: (s) => (s.traits?.singleParent || s.mode === 'detail') && medicalStillPossible(s),
    title: '30세 미만 한부모 가구이거나 자립준비청년인가요?',
    help: '자립준비청년은 보육시설·공동생활가정·가정위탁에서 보호가 끝난 청년이에요. 해당하면 의료급여 부양의무자 기준을 보지 않아요.',
  },
  {
    id: 'moHas', type: 'choice', key: 'moHas',
    when: (s) => !s.moApplicantExempt && medicalStillPossible(s),
    title: '살아 계신 부모님이나 자녀가 있나요?',
    help: '의료급여는 부모·자녀(며느리·사위 포함)의 소득과 재산도 함께 봐요. 따로 사는 분도 포함해요.',
    options: [
      { value: 'yes', label: '있어요' },
      { value: 'no', label: '없어요' },
      { value: 'unknown', label: '잘 모르겠어요' },
    ],
  },
  {
    id: 'moAllExempt', type: 'choice', key: 'moAllExempt',
    when: (s) => !s.moApplicantExempt && s.moHas === 'yes' && s.mode !== 'detail' && medicalStillPossible(s),
    title: '부모·자녀의 모든 가구에 기초연금이나 장애인연금을 받는 분이 있나요?',
    help: '모든 부양의무자 가구에 기초연금·장애인연금 수급자(또는 20세 이하 중증장애 아동)가 있으면 의료급여 부양의무자 기준을 보지 않아요.',
    options: [
      { value: true, label: '네, 모든 가구에 있어요' },
      { value: false, label: '아니요 / 일부만 있어요' },
    ],
  },
  {
    id: 'obligors', type: 'obligors', detail: true,
    when: (s) => !s.moApplicantExempt && s.moHas === 'yes' && medicalStillPossible(s),
    title: '부양의무자 가구 정보를 입력해 주세요',
    help: '부모님 가구, 자녀 가구마다 따로 입력해요 (최대 4가구). 모르는 값은 비워 두면 "확인 필요"로 표시돼요.',
  },
];

export const PENSION_QUESTIONS = [
  {
    id: 'pSelf65', type: 'choice', key: 'pSelf65', options: yesNo,
    title: '만 65세 이상이신가요?',
    help: '65세 생일이 있는 달의 1개월 전 1일부터 신청할 수 있어요.',
  },
  {
    id: 'pSpouse', type: 'choice', key: 'pSpouse', options: yesNo, when: (s) => s.pSelf65 !== false,
    title: '배우자가 있으신가요?',
    help: '법적 배우자 기준이에요. 부부는 소득과 재산을 합쳐서 계산해요.',
  },
  {
    id: 'pSpouse65', type: 'choice', key: 'pSpouse65', options: yesNo, when: (s) => s.pSelf65 !== false && s.pSpouse,
    title: '배우자도 만 65세 이상인가요?',
  },
  {
    id: 'pJikyeok', type: 'choice', key: 'pJikyeok', when: (s) => s.pSelf65 !== false,
    title: '본인이나 배우자가 공무원·사학·군인·별정우체국 연금을 받으시나요?',
    help: '이 연금(일시금 포함)을 받는 분과 그 배우자는 기초연금 대상이 아니에요.',
    options: [
      { value: 'no', label: '아니요' },
      { value: 'yes', label: '네, 받아요' },
      { value: 'exception', label: '받지만 예외일 수 있어요', sub: '재직기간 10년 미만 연계퇴직연금, 유족연금일시금 등을 받고 5년이 지남' },
    ],
  },
  {
    id: 'pRegion', type: 'choice', key: 'pRegion', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '어디에 사시나요?',
    help: '주민등록 주소 기준이에요.',
    options: [
      { value: 'big', label: '대도시', sub: '서울·광역시의 구, 고양·수원·용인·창원·화성' },
      { value: 'mid', label: '중소도시', sub: '도의 시 (예: 성남시, 청주시, 전주시), 세종' },
      { value: 'rural', label: '농어촌', sub: '도의 군 (예: 양평군, 화천군), 광역시의 군' },
    ],
  },
  {
    id: 'pPension', type: 'pensionPeople', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '받고 계신 연금과 근로소득을 알려주세요',
    help: '국민연금은 부양가족연금액을 뺀 금액이에요. 국민연금공단(☎1355)에서 확인할 수 있어요.',
  },
  {
    id: 'pOther', type: 'money', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '그 밖의 소득이 있나요?',
    help: '사업소득, 세를 놓아 받는 돈, 예금 이자 등 (부부 합계, 월평균)',
    fields: [{ key: 'pOther', label: '기타 소득 (월)' }],
  },
  {
    id: 'pProperty', type: 'money', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '집·땅·건물과 전월세 보증금을 합치면 얼마인가요?',
    help: '부부 합계예요. 집·땅은 공시가격, 세입자라면 전월세 보증금을 적어 주세요.',
    fields: [{ key: 'pProperty', label: '부동산·보증금 합계' }],
  },
  {
    id: 'pFinancial', type: 'money', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '예금·적금·주식·보험을 모두 합치면 얼마인가요?',
    help: '부부 합계예요. 2,000만원까지는 빼 줘요.',
    fields: [{ key: 'pFinancial', label: '금융재산 합계' }],
  },
  {
    id: 'pDebt', type: 'money', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '갚아야 할 대출이 있나요?',
    fields: [{ key: 'pDebt', label: '대출 잔액' }],
  },
  {
    id: 'pCarKind', type: 'choice', key: 'pCarKind', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '자동차가 있나요?',
    options: [
      { value: 'none', label: '없어요' },
      { value: 'normal', label: '있어요 (4,000만원 미만이거나 10년 이상 된 차)' },
      { value: 'luxury', label: '있어요 (4,000만원 이상이고 10년 안 된 차)', sub: '차량가액 전체가 소득으로 계산돼요' },
    ],
  },
  {
    id: 'pCarValue', type: 'money', when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes' && (s.pCarKind === 'normal' || s.pCarKind === 'luxury'),
    title: '차량가액은 얼마인가요?',
    help: '여러 대면 모두 더해 주세요.',
    fields: [{ key: 'pCarValue', label: '차량가액' }],
  },
  {
    id: 'pMembership', type: 'money', detail: true, when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '골프·콘도 같은 회원권이 있나요?',
    help: '회원권 가액은 전액 소득으로 계산돼요.',
    fields: [{ key: 'pMembership', label: '회원권 가액' }],
  },
  {
    id: 'pFreeHouse', type: 'money', detail: true, when: (s) => s.pSelf65 !== false && s.pJikyeok !== 'yes',
    title: '자녀 명의의 집에 무상으로 사시나요?',
    help: '자녀 명의 집의 공시가격이 6억원 이상이면 일부가 소득으로 계산돼요. 해당 없으면 0으로 두세요.',
    fields: [{ key: 'pFreeHouse', label: '자녀 명의 집 공시가격' }],
  },
];
