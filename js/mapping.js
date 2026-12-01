// 화면 상태(s) → 계산 입력값 변환
const n = (v) => (Number.isFinite(+v) ? +v : 0);

export function toBasicInput(s) {
  const detail = s.mode === 'detail';
  const pick = (key, isDetail) => (isDetail && !detail ? 0 : n(s[key]));
  const housing = { type: s.housingType || 'own' };
  if (housing.type === 'own') {
    housing.value = n(s.houseValue);
    housing.repair = detail ? s.repair ?? null : null;
  } else if (housing.type === 'rent') {
    housing.deposit = n(s.deposit);
    housing.rent = n(s.monthlyRent);
    housing.landlordFamily = !!s.landlordFamily;
  } else {
    housing.freeScope = s.freeScope || 'whole';
  }

  let households = [];
  if (s.moHas === 'yes') {
    if (!detail && s.moAllExempt) households = [{ exempt: true }];
    else if (detail) {
      households = (s.obligors || []).map((o) => ({
        size: n(o.size) || 1,
        region: o.region || 'other',
        income: n(o.income),
        excludedIncome: n(o.excludedIncome),
        home: n(o.home),
        otherProperty: n(o.otherProperty),
        financial: n(o.financial),
        car: n(o.car),
        debt: n(o.debt),
        exempt: !!o.exempt,
        unknown: !!o.unknown,
      }));
    }
  }

  const earners = (s.earners || []).slice(0, n(s.earnerCount)).map((e) => ({
    amount: n(e.amount),
    types: (e.types && e.types.length ? e.types : ['general']).filter((t) => detail || t !== 'rehab'),
  }));

  return {
    size: n(s.size) || 1,
    region: s.region || 'other',
    traits: { ...(s.traits || {}) },
    allIncapable: !!s.allIncapable,
    earners,
    publicIncome: n(s.publicIncome),
    deductibleBenefits: n(s.deductibleBenefits),
    otherIncome: pick('otherIncome', true),
    privateRegular: n(s.privateRegular),
    privateOccasional: pick('privateOccasional', true),
    medicalExpense: pick('medicalExpense', true),
    npPremium: pick('npPremium', true),
    tuitionSemester: pick('tuitionSemester', true),
    housing,
    otherProperty: n(s.otherProperty),
    hardToSell: pick('hardToSell', true),
    financial: n(s.financial),
    longTermSavings: pick('longTermSavings', true),
    debt: n(s.debt),
    car: { kind: s.carKind || 'none', value: n(s.carValue) },
    obligorHigh: s.obligorHigh || 'unknown',
    medicalObligor: {
      applicantExempt: !!s.moApplicantExempt,
      hasObligor: s.moHas || 'unknown',
      households,
    },
    unknowns: [...(s.unknowns || [])].filter((k) => !k.startsWith('p')),
  };
}

export function toPensionInput(s) {
  const detail = s.mode === 'detail';
  const people = (s.pPeople || []).slice(0, s.pSpouse ? 2 : 1).map((p) => ({
    earned: n(p.earned),
    pensionType: p.pensionType || 'none',
    npAmount: n(p.npAmount),
    aValue: detail && p.aValue !== '' && p.aValue !== undefined && p.aValue !== null ? n(p.aValue) : null,
  }));
  while (people.length < (s.pSpouse ? 2 : 1)) people.push({ earned: 0, pensionType: 'none', npAmount: 0, aValue: null });
  return {
    selfAge65: s.pSelf65 !== false,
    hasSpouse: !!s.pSpouse,
    spouseAge65: !!s.pSpouse65,
    jikyeok: s.pJikyeok || 'no',
    region: s.pRegion || 'rural',
    people,
    otherIncome: n(s.pOther),
    property: n(s.pProperty),
    financial: n(s.pFinancial),
    debt: n(s.pDebt),
    car: { kind: s.pCarKind || 'none', value: n(s.pCarValue) },
    membership: detail ? n(s.pMembership) : 0,
    freeHouse: detail ? n(s.pFreeHouse) : 0,
    unknowns: [...(s.unknowns || [])].filter((k) => k.startsWith('p')),
  };
}
