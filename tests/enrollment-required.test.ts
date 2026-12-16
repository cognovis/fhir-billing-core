/**
 * An `enrollment-required` rule allows a code only while the patient has an active EpisodeOfCare in one of
 * its programmes at the billing practice or site, and never allows when the enrollment cannot be read
 * (cognovis/fhir-billing-core#60). Every code, programme and organization is synthetic.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeBillingRuleSet } from '@cognovis/fhir-billing-rules'
import { compileRuleSet, evaluateBillingCase, evaluateConformanceCases } from '@cognovis/fhir-billing-engine'
import type { AdmissionState, BillingCase, BillingEnrollment, BillingFactValue, BillingLine, BillingResult } from '@cognovis/fhir-billing-types'

const SYSTEM = 'https://example.invalid/fee-schedule'
const FACT = 'patient.care-enrollment'
const SITE = 'billing.site'
const PROGRAMME = 'synthetic-care'
const PRACTICE = 'https://example.invalid/practice|111'

const admission: AdmissionState = {
  status: 'admitted',
  catalog: { edition: 'synthetic-2026', digest: 'sha256:catalog', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
  ruleSet: { edition: 'enrollment-rules', digest: 'sha256:rules', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
}

const SOURCE = { fact: FACT, from: 'episode-of-care', path: "type.coding('https://example.invalid/care-programmes')", valueAs: 'enrollment' }

function ruleSet(enrollment: Record<string, unknown> = { fact: FACT, programs: [PROGRAMME], organization: { fact: SITE } }, extra: Record<string, unknown> = {}) {
  const rule = { id: 'er', class: 'enrollment-required', mustUnderstand: true, effect: 'reject', priority: 1, parameters: { selector: { system: SYSTEM, codes: ['E1'] }, enrollment }, ...extra }
  return { schemaVersion: 2, semanticMajor: 4, id: 'enrollment-rules', rules: [rule], factSources: [SOURCE] }
}

const ACTIVE: BillingEnrollment = { status: 'active', programs: [PROGRAMME], managingOrganization: [PRACTICE] }

function entry(change: Record<string, unknown> = {}): BillingFactValue {
  return { ...ACTIVE, ...change } as BillingFactValue
}

function line(id: string, code = 'E1', facts?: BillingLine['facts']): BillingLine {
  return { id, code: { system: SYSTEM, code }, quantity: 1, unitPrice: { value: '10.00', currency: 'EUR' }, ...(facts === undefined ? {} : { facts }) }
}

function evaluate(facts: BillingCase['facts'], lines: readonly BillingLine[] = [line('a')], rules: unknown = ruleSet()): BillingResult {
  return evaluateBillingCase(compileRuleSet(decodeBillingRuleSet(rules), admission), { id: 'case-1', asOf: '2026-08-14', lines, facts })
}

function codes(result: BillingResult): readonly unknown[] {
  return result.axisReasons.map((item) => [item.code, item.lineId, item.details?.fact, item.details?.field])
}

describe('enrollment-required', () => {
  it('allows a line with an active enrollment in a programme at the billing practice, and ignores other codes', () => {
    assert.equal(evaluate({ [FACT]: [ACTIVE], [SITE]: PRACTICE }).outcome, 'accepted')
    // A known envelope, a list of site identifiers, and a finished episode beside the active one.
    const enveloped = evaluate({ [FACT]: { kind: 'billing-fact', state: 'known', value: [entry({ status: 'finished' }), ACTIVE] }, [SITE]: ['other|1', PRACTICE] })
    assert.equal(enveloped.outcome, 'accepted')
    assert.equal(evaluate({ [FACT]: [entry({ programs: ['other-care', PROGRAMME] })] }, [line('a')], ruleSet({ fact: FACT, programs: [PROGRAMME] })).outcome, 'accepted')
    assert.equal(evaluate({}, [line('x', 'X1')]).outcome, 'accepted')
  })

  it('blocks a line without an active enrollment in a programme at the billing practice', () => {
    const blocked: readonly BillingFactValue[] = [
      [],
      { kind: 'billing-fact', state: 'known-absent' },
      [entry({ status: 'finished' })],
      [entry({ programs: ['other-care'] })],
      [entry({ programs: [] })],
      [entry({ managingOrganization: ['https://example.invalid/practice|222'] })],
      [entry({ managingOrganization: [] })],
    ]
    for (const enrollments of blocked) {
      const result = evaluate({ [FACT]: enrollments, [SITE]: PRACTICE })
      assert.equal(result.outcome, 'rejected', JSON.stringify(enrollments))
      assert.deepEqual(result.axisReasons, [{ code: 'ENROLLMENT_REQUIRED', ruleId: 'er', lineId: 'a', details: { fact: FACT, programs: JSON.stringify([PROGRAMME]) } }])
    }
  })

  it('fails closed as needs-review when the enrollment input is omitted or unreadable, never allow', () => {
    const unreadable: readonly [BillingFactValue | undefined, string | undefined][] = [
      [undefined, undefined],
      [{ kind: 'billing-fact', state: 'not-supplied' }, undefined],
      [{ kind: 'billing-fact', state: 'source-unavailable' }, undefined],
      [ACTIVE, 'enrollments'],
      [[null], 'entry'],
      [[entry({ status: '' })], 'status'],
      [[entry({ programs: PROGRAMME })], 'programs'],
      [[entry({ programs: [PROGRAMME, PROGRAMME] })], 'programs'],
      [[{ status: 'active', programs: [PROGRAMME] }], 'managingOrganization'],
      [[entry({ managingOrganization: PRACTICE })], 'managingOrganization'],
      [[entry({ period: { start: '2026-01-01' } })], 'period'],
      // An unreadable entry beside one that is ruled out still leaves the enrollment open.
      [[entry({ status: 'finished' }), entry({ status: 7 })], 'status'],
    ]
    for (const [enrollments, field] of unreadable) {
      const result = evaluate({ ...(enrollments === undefined ? {} : { [FACT]: enrollments }), [SITE]: PRACTICE })
      assert.equal(result.outcome, 'needs-review', JSON.stringify(enrollments))
      assert.deepEqual(result.axisReasons, [{ code: 'ENROLLMENT_INDETERMINATE', ruleId: 'er', lineId: 'a', details: { fact: FACT, ...(field === undefined ? {} : { field }) } }], JSON.stringify(enrollments))
    }
    const caused = evaluate({ [FACT]: { kind: 'billing-fact', state: 'source-unavailable', cause: 'role-missing' } })
    assert.equal(caused.axisReasons[0]!.details?.cause, 'role-missing')
  })

  it('needs review when the billing practice cannot be read, unless no entry could enroll anyway', () => {
    for (const site of [undefined, '', [], [PRACTICE, PRACTICE], 7, { kind: 'billing-fact', state: 'known-absent' }] as const) {
      const result = evaluate({ [FACT]: [ACTIVE], ...(site === undefined ? {} : { [SITE]: site as BillingFactValue }) })
      assert.deepEqual(codes(result), [['ENROLLMENT_INDETERMINATE', 'a', SITE, undefined]], JSON.stringify(site))
    }
    assert.equal(evaluate({ [FACT]: [entry({ status: 'cancelled' })] }).outcome, 'rejected')
    assert.equal(evaluate({ [FACT]: [entry({ managingOrganization: [] })] }).outcome, 'rejected')
    // An entry member named organization stays an unknown member of the entry, even without an organization fact.
    assert.deepEqual(codes(evaluate({ [FACT]: [entry({ organization: 'Organization/1' })] }, [line('a')], ruleSet({ fact: FACT, programs: [PROGRAMME] }))), [['ENROLLMENT_INDETERMINATE', 'a', FACT, 'organization']])
    // An unreadable entry never outweighs an enrolling one.
    assert.equal(evaluate({ [FACT]: [null, entry({ extra: 1 }), ACTIVE], [SITE]: PRACTICE } as BillingCase['facts']).outcome, 'accepted')
  })

  it('reads each line on its own enrollment and site before the case facts', () => {
    const lines = [line('a'), line('b', 'E1', { [FACT]: [] }), line('c', 'E1', { [SITE]: 'https://example.invalid/practice|222' }), line('d', 'E1', { [FACT]: { kind: 'billing-fact', state: 'not-supplied' } })]
    const result = evaluate({ [FACT]: [ACTIVE], [SITE]: PRACTICE }, lines)
    assert.deepEqual(codes(result), [['ENROLLMENT_REQUIRED', 'b', FACT, undefined], ['ENROLLMENT_REQUIRED', 'c', FACT, undefined], ['ENROLLMENT_INDETERMINATE', 'd', FACT, undefined]])
    assert.equal(evaluate({ [SITE]: PRACTICE }, [line('a', 'E1', { [FACT]: [ACTIVE] })]).outcome, 'accepted')
  })

  it('stays closed when requiredFacts names the enrollment, and an exception exempts only by its own value', () => {
    const gated = ruleSet(undefined, { requiredFacts: [FACT] })
    assert.equal(evaluate({ [SITE]: PRACTICE }, [line('a')], gated).outcome, 'needs-review')
    assert.equal(evaluate({ [FACT]: [], [SITE]: PRACTICE }, [line('a')], gated).outcome, 'rejected')
    // A satisfied requiredFacts gate never stands in for the enrollment.
    assert.deepEqual(codes(evaluate({ gate: true, [SITE]: PRACTICE }, [line('a')], ruleSet(undefined, { requiredFacts: ['gate'] }))), [['ENROLLMENT_INDETERMINATE', 'a', FACT, undefined]])
    const excepted = { schemaVersion: 2, semanticMajor: 4, id: 'enrollment-rules', rules: [{ id: 'er', class: 'enrollment-required', mustUnderstand: true, effect: 'reject', priority: 1, parameters: { selector: { system: SYSTEM, codes: ['E1'] }, enrollment: { fact: FACT, programs: [PROGRAMME] }, exceptWhen: { fact: 'schein.emergency', valueIn: [true] } } }] }
    assert.equal(evaluate({ 'schein.emergency': true }, [line('a')], excepted).outcome, 'accepted')
    assert.equal(evaluate({ 'schein.emergency': false }, [line('a')], excepted).outcome, 'needs-review')
  })

  it('reports allow, block and unavailable through the standalone conformance check', () => {
    const records = evaluateConformanceCases({
      ruleSet: ruleSet(),
      cases: [
        { id: 'enrolled', asOf: '2026-08-14', lines: [line('a')], facts: { [FACT]: [ACTIVE], [SITE]: PRACTICE } },
        { id: 'not-enrolled', asOf: '2026-08-14', lines: [line('a')], facts: { [FACT]: [entry({ status: 'finished' })], [SITE]: PRACTICE } },
        { id: 'omitted', asOf: '2026-08-14', lines: [line('a')], facts: { [SITE]: PRACTICE } },
      ],
    })
    assert.deepEqual(records.map((record) => record.decision), ['allow', 'block', 'unavailable'])
    assert.deepEqual(records[1]!.findings.map((finding) => [finding.code, finding.effect]), [['ENROLLMENT_REQUIRED', 'reject']])
    assert.deepEqual(records[2]!.findings.map((finding) => [finding.code, finding.effect]), [['ENROLLMENT_INDETERMINATE', 'needs-review']])
  })
})
