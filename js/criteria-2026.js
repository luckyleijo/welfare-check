// 2026년 기준값 모음
// 근거: 2026년 국민기초생활보장 사업안내, 2026년 기초연금 사업안내(개정본),
//       2026 의료급여사업 안내, 2026년 주거급여 사업안내
// 2027년 고시가 나오면 이 파일을 복사해 criteria-2027.js로 만들고 숫자만 바꾸면 됩니다.

export const CRITERIA_2026 = {
  year: 2026,

  basic: {
    // 기준 중위소득 (1~7인), 8인 이상은 1인당 증가분을 더함
    median: [2564238, 4199292, 5359036, 6494738, 7556719, 8555952, 9515150],
    medianStep: 959198,
    // 급여별 선정기준 (1~7인) — 사업안내 표 값을 그대로 사용
    selection: {
      livelihood: { rate: 0.32, table: [820556, 1343773, 1714892, 2078316, 2418150, 2737905, 3044848] },
      medical:    { rate: 0.40, table: [1025695, 1679717, 2143614, 2597895, 3022688, 3422381, 3806060] },
      housing:    { rate: 0.48, table: [1230834, 2015660, 2572337, 3117474, 3627225, 4106857, 4567272] },
      education:  { rate: 0.50, table: [1282119, 2099646, 2679518, 3247369, 3778360, 4277976, 4757575] },
    },

    // 지역 구분 (재산 기준용): seoul / gyeonggi / metro(광역시·세종·창원·인천) / other
    propertyRegionOf: { seoul: 'seoul', gyeonggi: 'gyeonggi', incheon: 'metro', metro: 'metro', other: 'other' },
    // 주거급여 급지: 1급지 서울, 2급지 경기·인천, 3급지 광역시·세종·수도권 외 특례시, 4급지 그 외
    housingGradeOf: { seoul: 1, gyeonggi: 2, incheon: 2, metro: 3, other: 4 },

    basicProperty:   { seoul: 99000000, gyeonggi: 80000000, metro: 77000000, other: 53000000 },
    residentialCap:  { seoul: 172000000, gyeonggi: 151000000, metro: 146000000, other: 112000000 },
    rate: { residential: 0.0104, general: 0.0417, financial: 0.0626, car100: 1.0 },
    depositFactor: 0.95,          // 주택 임차보증금 보정계수
    livingReserve: 5000000,       // 금융재산 생활준비금
    longTermSavingsFirstYear: 5000000, // 장기금융저축 공제 (처음 신청 시 연간 한도)

    // 재산범위 특례 (근로무능력 가구, 처분 곤란 재산)
    specialNetAsset: { seoul: 143000000, gyeonggi: 125000000, metro: 120000000, other: 91000000 },
    specialFinancial: { seoul: 54000000, gyeonggi: 54000000, metro: 54000000, other: 34000000 },

    // 근로·사업소득 공제
    earnedDeduction: {
      general:  { base: 0,      rate: 0.3, medical: false },
      senior:   { base: 200000, rate: 0.3, medical: true },  // 65세 이상·등록장애인·북한이탈주민·35세 이상 초중고생
      youth:    { base: 600000, rate: 0.3, medical: true },  // 34세 이하·대학생
      pregnant: { base: 0,      rate: 0.3, medical: true },  // 임신 중·출산 후 6개월 미만
      rehab:    { base: 200000, rate: 0.5, medical: true },  // 장애인 직업재활사업 참여
    },

    privateTransfer: { regularFreeRate: 0.15, occasionalRate: 0.5 },
    npPremiumDeductRate: 0.75,

    // 생계급여 부양의무자 고소득·고재산 기준
    obligorHigh: { annualIncome: 130000000, monthlyIncome: 10840000, generalProperty: 1200000000 },

    // 의료급여 부양의무자
    obligor: {
      basicProperty: { seoul: 364000000, gyeonggi: 294000000, metro: 283000000, other: 195000000 },
      rate: { residential: 0.0104, other: 0.0208 },
      livingReserve: 5000000,
      incomeA: 0.40, incomeB: 1.00, vulnerableRate: 0.74, propertyRate: 0.18,
    },

    // 주거급여
    housingBenefit: {
      // 기준임대료 [1인,2인,3인,4인,5인,6~7인,8~9인,10~11인]
      standardRent: {
        1: [369000, 414000, 492000, 571000, 591000, 699000, 768000, 844000],
        2: [300000, 335000, 401000, 463000, 479000, 568000, 624000, 686000],
        3: [247000, 275000, 327000, 381000, 394000, 463000, 509000, 559000],
        4: [212000, 238000, 283000, 329000, 340000, 402000, 442000, 486000],
      },
      depositConversion: 0.04,  // 보증금 월차임 환산 연 4%
      selfBurdenRate: 0.3,
      minimum: 10000,
      // 사용대차 사적이전소득 = 4급지 기준임대료 × 60% × 비율
      usageLoanBase: 0.6,
      usageLoanRatio: { familyWhole: 1.0, familyPartial: 0.78, otherWhole: 0.78, otherPartial: 0.2 },
      repair: {
        light: { amount: 5900000, cycle: 3, label: '경보수 (도배·장판 등)' },
        mid:   { amount: 10950000, cycle: 5, label: '중보수 (창호·단열·난방 등)' },
        major: { amount: 16010000, cycle: 7, label: '대보수 (지붕·욕실·주방 등)' },
      },
      repairExtra: { disabled: 3800000, elderly: 500000 },
    },
  },

  pension: {
    threshold: { single: 2470000, couple: 3952000 },
    base: 349700,          // 기준연금액
    additional: 174850,    // 부가연금액 (50%)
    minimumRate: 0.1,      // 최저연금액 10%
    earnedDeduction: 1160000,
    earnedRate: 0.7,
    basicProperty: { big: 135000000, mid: 85000000, rural: 72500000 },
    financialDeduction: 20000000,
    propertyRate: 0.04,    // 연 4%
    luxuryCar: 40000000,
    freeRent: { minValue: 600000000, rate: 0.0078 },
    coupleReduction: 0.2,
  },
};

export default CRITERIA_2026;
