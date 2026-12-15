/**
 * Account-scoped diagnoses, category-prefix members of coded predicates and the four-quarter illness-case
 * counting window (cognovis/fhir-billing-core#56). Every code, system and fact is synthetic.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { compileRuleSet, evaluateBillingCase } from '@cognovis/fhir-billing-engine'
import { BILLING_ILLNESS_CASE_WINDOW, BILLING_NATIVE_FACT_NAMES, type AdmissionState, type BillingCase, type BillingFactValue, type BillingRule, type BillingRuleSet } from '@cognovis/fhir-billing-types'
import { decodeBillingRuleSet, lintBillingRuleSet } from '@cognovis/fhir-billing-rules'

const SERVICE = 'https://example.invalid/system/service'
const ICD = 'https://example.invalid/system/icd'

type RuleInput = Omit<BillingRule, 'mustUnderstand' | 'effect' | 'priority'> & { readonly effect?: BillingRule['effect'] }

function ruleSet(rules: readonly RuleInput[]): BillingRuleSet {
  return { schemaVersion: 2, semanticMajor: 4, id: 'contracts-56', rules: rules.map((rule, index) => ({ mustUnderstand: true, effect: 'reject', priority: index + 1, ...rule })) } as BillingRuleSet
}

const ADMISSION: AdmissionState = {
  status: 'admitted',
  catalog: { edition: 'synthetic-2026', digest: 'sha256:catalog', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
  ruleSet: { edition: 'contracts-56', digest: 'sha256:rules', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
}

function line(id: string, code: string, facts?: Record<string, BillingFactValue>): BillingCase['lines'][number] {
  return { id, code: { system: SERVICE, code }, quantity: 1, unitPrice: { value: '10.00', currency: 'EUR' }, ...(facts ? { facts } : {}) }
}

function evaluate(rules: readonly RuleInput[], input: Partial<BillingCase>) {
  return evaluateBillingCase(compileRuleSet(ruleSet(rules), ADMISSION), { id: 'case-56', asOf: '2026-08-14', lines: [line('a', 'A')], facts: {}, ...input })
}

const known = (value: BillingFactValue): BillingFactValue => ({ kind: 'billing-fact', state: 'known', value })
const entry = (code: string) => ({ code, system: ICD })

function diagnosisRule(polarity: 'include' | 'exclude', valueIn: readonly unknown[], extra: Record<string, unknown> = {}): RuleInput {
  return {
    id: `diagnosis-${polarity}`,
    class: 'diagnosis-requirement',
    parameters: { selector: { system: SERVICE, codes: ['A'] }, diagnosis: { fact: 'account.diagnoses', system: ICD, polarity, valueIn, ...extra } },
  }
}

const codes = (result: ReturnType<typeof evaluate>) => result.axisReasons.map((reason) => reason.code)

describe('Account-scoped diagnoses (cognovis/fhir-billing-core#56)', () => {
  const include = diagnosisRule('include', ['M54.1'], { scope: 'account' })
  const exclude = diagnosisRule('exclude', ['M54.1'], { scope: 'account' })

  it('names account.diagnoses as a native fact', () => {
    assert.ok((BILLING_NATIVE_FACT_NAMES as readonly string[]).includes('account.diagnoses'))
  })

  it('decides include and exclude on the Account-wide case fact', () => {
    const present = { facts: { 'account.diagnoses': known([entry('J06.9'), entry('M54.1')]) } }
    const absent = { facts: { 'account.diagnoses': known([entry('J06.9')]) } }
    assert.equal(evaluate([include], present).outcome, 'accepted')
    assert.deepEqual(codes(evaluate([include], absent)), ['DIAGNOSIS_NOT_SATISFIED'])
    assert.deepEqual(codes(evaluate([exclude], present)), ['DIAGNOSIS_NOT_SATISFIED'])
    assert.equal(evaluate([exclude], absent).outcome, 'accepted')
    assert.deepEqual(codes(evaluate([include], { facts: { 'account.diagnoses': { kind: 'billing-fact', state: 'known-absent' } } })), ['DIAGNOSIS_NOT_SATISFIED'])
  })

  it('never lets a line value narrow or widen an Account-scoped rule', () => {
    // The line states the same fact name; an Account-scoped rule reads the case fact alone.
    const lines = [line('a', 'A', { 'account.diagnoses': known([entry('J06.9')]) })]
    assert.equal(evaluate([include], { lines, facts: { 'account.diagnoses': known([entry('M54.1')]) } }).outcome, 'accepted')
    const widened = [line('a', 'A', { 'account.diagnoses': known([entry('M54.1')]) })]
    assert.deepEqual(codes(evaluate([include], { lines: widened, facts: {} })), ['DIAGNOSIS_INDETERMINATE'])
  })

  it('fails closed as DIAGNOSIS_INDETERMINATE when the Account set is not proven complete', () => {
    for (const fact of [undefined, { kind: 'billing-fact', state: 'not-supplied' }, { kind: 'billing-fact', state: 'source-unavailable' }] as const) {
      const facts = fact === undefined ? {} : { 'account.diagnoses': fact as BillingFactValue }
      for (const rule of [include, exclude]) {
        const result = evaluate([rule], { facts })
        assert.equal(result.outcome, 'needs-review')
        assert.deepEqual(result.axisReasons, [{ code: 'DIAGNOSIS_INDETERMINATE', ruleId: rule.id, details: { fact: 'account.diagnoses' } }])
      }
    }
  })

  it('keeps reading a line-scoped rule on the line first, as before', () => {
    const lineScoped = diagnosisRule('include', ['M54.1'])
    const lines = [line('a', 'A', { 'account.diagnoses': known([entry('J06.9')]) })]
    assert.deepEqual(codes(evaluate([lineScoped], { lines, facts: { 'account.diagnoses': known([entry('M54.1')]) } })), ['DIAGNOSIS_NOT_SATISFIED'])
    assert.equal(evaluate([{ ...lineScoped, parameters: { ...lineScoped.parameters, diagnosis: { ...(lineScoped.parameters.diagnosis as object), scope: 'line' } } }], { lines, facts: { 'account.diagnoses': known([entry('M54.1')]) } }).outcome, 'rejected')
  })

  it('never lets a line gate on the same fact stand in for the Account set', () => {
    const gated = { ...diagnosisRule('exclude', [{ code: 'M54', match: 'prefix' }], { scope: 'account', fact: 'diagnoses' }), requiredFacts: ['diagnoses'] }
    const lines = [line('a', 'A', { diagnoses: known([entry('J06.9')]) })]
    assert.equal(evaluate([gated], { lines, facts: {} }).outcome, 'needs-review')
    assert.deepEqual(codes(evaluate([gated], { lines, facts: { diagnoses: known([entry('M54.1')]) } })), ['DIAGNOSIS_NOT_SATISFIED'])
  })
})

describe('category-prefix members (cognovis/fhir-billing-core#56)', () => {
  const category = { code: 'M54', match: 'prefix' }
  const include = diagnosisRule('include', [category])
  const exclude = diagnosisRule('exclude', [category])
  const facts = (...list: string[]) => ({ facts: { 'account.diagnoses': known(list.map(entry)) } })

  it('matches the category itself and every code under it, for include and exclude', () => {
    for (const code of ['M54', 'M54.1', 'M54.16', 'M5416']) {
      assert.equal(evaluate([include], facts(code)).outcome, 'accepted', `include ${code}`)
      assert.deepEqual(codes(evaluate([exclude], facts(code))), ['DIAGNOSIS_NOT_SATISFIED'], `exclude ${code}`)
    }
  })

  it('matches no unrelated code', () => {
    for (const code of ['M5', 'M55.1', 'XM54.1', 'm54.1']) {
      assert.deepEqual(codes(evaluate([include], facts(code))), ['DIAGNOSIS_NOT_SATISFIED'], `include ${code}`)
      assert.equal(evaluate([exclude], facts(code)).outcome, 'accepted', `exclude ${code}`)
    }
  })

  it('keeps per-member qualifiers and the system check on a prefix member', () => {
    const qualified = diagnosisRule('include', [{ ...category, qualifiers: { verificationStatus: ['confirmed'] } }])
    assert.equal(evaluate([qualified], { facts: { 'account.diagnoses': known([{ ...entry('M54.1'), verificationStatus: 'confirmed' }]) } }).outcome, 'accepted')
    assert.deepEqual(codes(evaluate([qualified], { facts: { 'account.diagnoses': known([{ ...entry('M54.1'), verificationStatus: 'provisional' }]) } })), ['DIAGNOSIS_NOT_SATISFIED'])
    assert.deepEqual(evaluate([qualified], facts('M54.1')).axisReasons[0]!.details, { fact: 'account.diagnoses', qualifier: 'verificationStatus' })
    assert.deepEqual(codes(evaluate([include], { facts: { 'account.diagnoses': known([{ code: 'M54.1', system: 'https://example.invalid/other' }]) } })), ['DIAGNOSIS_NOT_SATISFIED'])
  })

  it('names a prefix member as such in an add-one-of resolution', () => {
    const result = evaluate([diagnosisRule('include', ['G44.2', category])], facts('J06.9'))
    assert.deepEqual(result.axisReasons[0]!.resolution, { action: 'add-one-of', codes: [{ system: ICD, code: 'G44.2' }, { system: ICD, code: 'M54', match: 'prefix' }] })
    assert.deepEqual(evaluate([exclude], facts('J06.9', 'M54.1')).axisReasons[0]!.resolution, { action: 'remove', codes: [{ system: ICD, code: 'M54.1' }] })
  })

  it('refuses overlapping, duplicate and malformed prefix members', () => {
    const refuses = (valueIn: readonly unknown[]) => assert.throws(() => decodeBillingRuleSet(ruleSet([diagnosisRule('include', valueIn)])), { code: 'BILLING_INPUT_INVALID' }, JSON.stringify(valueIn))
    refuses([category, 'M54.1'])
    refuses(['M54.1', category])
    refuses([category, category])
  })
})

describe('four-quarter illness-case window (cognovis/fhir-billing-core#56)', () => {
  const scope = { window: BILLING_ILLNESS_CASE_WINDOW, subject: 'patient-per-practice' }
  const rules: Record<string, RuleInput> = {
    'quantity-limit': { id: 'once-per-illness-case', class: 'quantity-limit', parameters: { selector: { system: SERVICE, codes: ['A'] }, maximum: 1, countingScope: scope } },
    'mutual-exclusion': { id: 'not-with-b', class: 'mutual-exclusion', parameters: { selector: { system: SERVICE, codes: ['A'] }, excluded: { system: SERVICE, codes: ['B'] }, countingScope: scope } },
    'companion-required': { id: 'needs-c', class: 'companion-required', parameters: { selector: { system: SERVICE, codes: ['A'] }, required: { system: SERVICE, codes: ['C'] }, countingScope: scope } },
  }

  it('names the window illness-case', () => {
    assert.equal(BILLING_ILLNESS_CASE_WINDOW, 'illness-case')
  })

  it('decides from the supplied window lines, history quarters included', () => {
    // a: the evaluated quarter; earlier: a line of the same illness case three quarters before.
    const lines = (earlier: string) => [line('a', 'A'), line('earlier', earlier), line('outside', earlier)]
    const window = { countingWindows: [{ scope, lineIds: ['a', 'earlier'] }] }
    assert.deepEqual(codes(evaluate([rules['quantity-limit']!], { lines: lines('A'), ...window })), ['QUANTITY_CAP_EXCEEDED', 'QUANTITY_CAP_EXCEEDED'])
    assert.equal(evaluate([rules['quantity-limit']!], { lines: lines('Z'), ...window }).outcome, 'accepted')
    assert.deepEqual(codes(evaluate([rules['mutual-exclusion']!], { lines: lines('B'), ...window })), ['MUTUALLY_EXCLUSIVE_CODE_PRESENT'])
    assert.equal(evaluate([rules['mutual-exclusion']!], { lines: [line('a', 'A'), line('outside', 'B')], countingWindows: [{ scope, lineIds: ['a'] }] }).outcome, 'accepted')
    assert.equal(evaluate([rules['companion-required']!], { lines: lines('C'), ...window }).outcome, 'accepted')
    assert.deepEqual(codes(evaluate([rules['companion-required']!], { lines: [line('a', 'A'), line('outside', 'C')], countingWindows: [{ scope, lineIds: ['a'] }] })), ['COMPANION_CODE_REQUIRED'])
  })

  it('fails closed as COUNTING_SCOPE_UNAVAILABLE when the window is not supplied', () => {
    for (const rule of Object.values(rules)) {
      const result = evaluate([rule], { lines: [line('a', 'A')], countingWindows: [{ scope: { window: 'quarter', subject: 'patient-per-practice' }, lineIds: ['a'] }] })
      assert.equal(result.outcome, 'needs-review', rule.id)
      assert.deepEqual(result.axisReasons, [{ code: 'COUNTING_SCOPE_UNAVAILABLE', ruleId: rule.id, details: scope }])
    }
  })
})

describe('composition linting of the new contracts (cognovis/fhir-billing-core#56)', () => {
  const lint = (rules: readonly RuleInput[]) => lintBillingRuleSet(ruleSet(rules))
  const scope = { window: BILLING_ILLNESS_CASE_WINDOW, subject: 'patient-per-practice' }

  it('accepts Account-scoped, prefix and illness-case rules without findings', () => {
    assert.deepEqual(lint([
      diagnosisRule('include', [{ code: 'M54', match: 'prefix' }], { scope: 'account' }),
      { ...diagnosisRule('exclude', ['J06.9'], { scope: 'account' }), id: 'diagnosis-exclude-other' },
      { id: 'once', class: 'quantity-limit', parameters: { selector: { system: SERVICE, codes: ['A'] }, maximum: 1, countingScope: scope } },
    ]), { ok: true, findings: [] })
  })

  it('reports a required diagnosis that an exclusion of the same scope always forbids', () => {
    const report = lint([
      diagnosisRule('include', ['M54.1', { code: 'M54.2', match: 'prefix' }], { scope: 'account' }),
      diagnosisRule('exclude', [{ code: 'M54', match: 'prefix' }], { scope: 'account' }),
    ])
    assert.equal(report.ok, false)
    assert.deepEqual(report.findings, [{
      code: 'CODED_PREDICATE_CONTRADICTION',
      severity: 'error',
      rules: [{ layer: 0, ruleSet: 'contracts-56', rule: 'diagnosis-exclude' }, { layer: 0, ruleSet: 'contracts-56', rule: 'diagnosis-include' }],
      details: { class: 'diagnosis-requirement', fact: 'account.diagnoses', code: 'A' },
    }])
  })

  it('reports no contradiction an admissible member, a scope, a qualifier or an exception can escape', () => {
    const exclude = diagnosisRule('exclude', [{ code: 'M54', match: 'prefix' }], { scope: 'account' })
    const escapes: RuleInput[] = [
      diagnosisRule('include', ['M54.1', 'G44.2'], { scope: 'account' }),
      diagnosisRule('include', ['M54.1']),
      diagnosisRule('include', ['M5'], { scope: 'account' }),
      { ...diagnosisRule('include', ['M54.1'], { scope: 'account' }), parameters: { selector: { system: SERVICE, codes: ['A'] }, diagnosis: { fact: 'account.diagnoses', polarity: 'include', valueIn: ['M54.1'], scope: 'account' } } },
    ]
    for (const include of escapes) assert.deepEqual(lint([include, exclude]).findings, [], JSON.stringify(include.parameters))
    assert.deepEqual(lint([diagnosisRule('include', ['M54.1'], { scope: 'account' }), diagnosisRule('exclude', [{ code: 'M54', match: 'prefix', qualifiers: { verificationStatus: ['confirmed'] } }], { scope: 'account' })]).findings, [])
    assert.deepEqual(lint([diagnosisRule('include', ['M54.1'], { scope: 'account' }), { ...exclude, parameters: { ...exclude.parameters, exceptWhen: { fact: 'override', valueIn: [true] } } }]).findings, [])
  })

  it('reports a requirement whose qualified members a covering qualified exclusion forbids', () => {
    const confirmed = { code: 'M54', match: 'prefix', qualifiers: { verificationStatus: ['confirmed'] } }
    const contradiction = (include: unknown, exclude: unknown) => lint([diagnosisRule('include', [include], { scope: 'account' }), diagnosisRule('exclude', [exclude], { scope: 'account' })]).findings.map((finding) => finding.code)
    assert.deepEqual(contradiction(confirmed, { ...confirmed, qualifiers: { verificationStatus: ['confirmed', 'provisional'] } }), ['CODED_PREDICATE_CONTRADICTION'])
    assert.deepEqual(contradiction({ ...confirmed, qualifiers: { verificationStatus: ['confirmed', 'provisional'] } }, confirmed), [])
  })

  it('reports exclusions that split the qualifier values of one admissible member between them', () => {
    const either = diagnosisRule('include', [{ code: 'M54', match: 'prefix', qualifiers: { verificationStatus: ['confirmed', 'provisional'] } }], { scope: 'account' })
    const forbid = (id: string, status: string) => ({ ...diagnosisRule('exclude', [{ code: 'M54', match: 'prefix', qualifiers: { verificationStatus: [status] } }], { scope: 'account' }), id })
    assert.deepEqual(lint([either, forbid('exclude-confirmed', 'confirmed'), forbid('exclude-provisional', 'provisional')]).findings.map((finding) => finding.rules.map((ref) => ref.rule)), [['diagnosis-include', 'exclude-confirmed', 'exclude-provisional']])
    assert.deepEqual(lint([either, forbid('exclude-confirmed', 'confirmed')]).findings, [])
  })

  it('reports exclusions that together forbid every admissible member, on a date they share', () => {
    const include = diagnosisRule('include', [{ code: 'M54', match: 'prefix' }, 'G44.2'], { scope: 'account' })
    const back = { ...diagnosisRule('exclude', [{ code: 'M54', match: 'prefix' }], { scope: 'account' }), id: 'exclude-back' }
    const head = { ...diagnosisRule('exclude', ['G44.2'], { scope: 'account' }), id: 'exclude-head' }
    const report = lint([include, back, head])
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules.map((ref) => ref.rule)]), [['CODED_PREDICATE_CONTRADICTION', ['diagnosis-include', 'exclude-back', 'exclude-head']]])
    const apart = lint([include, { ...back, effectiveEnd: '2026-06-30' }, { ...head, effectiveStart: '2026-07-01' }])
    assert.deepEqual(apart.findings, [])
  })

  it('reports a companion that an illness-case exclusion always forbids', () => {
    const report = lint([
      { id: 'needs-c', class: 'companion-required', parameters: { selector: { system: SERVICE, codes: ['A'] }, required: { system: SERVICE, codes: ['C'] }, countingScope: scope } },
      { id: 'not-with-c', class: 'mutual-exclusion', parameters: { selector: { system: SERVICE, codes: ['A'] }, excluded: { system: SERVICE, codes: ['C'] }, countingScope: scope } },
    ])
    assert.deepEqual(report.findings.map((finding) => finding.code), ['MUTUAL_EXCLUSION_COMPANION_CONTRADICTION'])
  })
})
