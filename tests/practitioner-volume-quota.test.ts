/**
 * A `practitioner-volume-quota` rule compares one practitioner role's quarterly volume of a code group,
 * counted across patients by the host, plus the evaluated lines against the quota's limit, and reports
 * the remaining capacity (cognovis/fhir-billing-core#58). Every code, practitioner and site is synthetic.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeBillingRuleSet } from '@cognovis/fhir-billing-rules'
import { compileRuleSet, evaluateBillingCase, evaluateConformanceCases } from '@cognovis/fhir-billing-engine'
import type { AdmissionState, BillingCase, BillingFactValue, BillingLine, BillingPractitionerQuotaSnapshot, BillingResult } from '@cognovis/fhir-billing-types'

const SYSTEM = 'https://example.invalid/fee-schedule'
const FACT = 'synthetic.quota'

const admission: AdmissionState = {
  status: 'admitted',
  catalog: { edition: 'synthetic-2026', digest: 'sha256:catalog', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
  ruleSet: { edition: 'quota-rules', digest: 'sha256:rules', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
}

const quotaRule = { id: 'pq', class: 'practitioner-volume-quota', mustUnderstand: true, effect: 'reject', priority: 1, parameters: { selector: { system: SYSTEM, codes: ['M1', 'M2'] }, quota: { fact: FACT } } }
const ruleSet = { schemaVersion: 2, semanticMajor: 4, id: 'quota-rules', rules: [quotaRule] }

const BASE: BillingPractitionerQuotaSnapshot = { quarter: '2026-Q3', practitioner: 'role-1', site: 'site-1', limit: 10, billedCount: 4, pendingCount: 2 }

function snapshot(change: Record<string, BillingFactValue> = {}): BillingFactValue {
  return { ...BASE, ...change }
}

function line(id: string, code = 'M1', quantity = 1, quota?: BillingFactValue): BillingLine {
  return { id, code: { system: SYSTEM, code }, quantity, unitPrice: { value: '10.00', currency: 'EUR' }, ...(quota === undefined ? {} : { facts: { [FACT]: quota } }) }
}

function evaluate(lines: readonly BillingLine[], facts: BillingCase['facts']): BillingResult {
  return evaluateBillingCase(compileRuleSet(decodeBillingRuleSet(ruleSet), admission), { id: 'case-1', asOf: '2026-08-14', lines, facts })
}

function capacity(limit: number, used: number, candidateQuantity: number): Record<string, string | number> {
  return { quarter: '2026-Q3', practitioner: 'role-1', site: 'site-1', limit, used, remaining: Math.max(0, limit - used), candidateQuantity }
}

describe('practitioner-volume-quota', () => {
  it('allows below the limit and reports exact capacity at used = 0, limit - 1 and from a known envelope', () => {
    for (const [billedCount, quantity] of [[0, 1], [9, 1], [0, 10]] as const) {
      const result = evaluate([line('a', 'M1', quantity)], { [FACT]: snapshot({ billedCount, pendingCount: 0 }) })
      assert.equal(result.outcome, 'accepted', String(billedCount))
      assert.deepEqual(result.advisories, [{ code: 'PRACTITIONER_QUOTA_CAPACITY', ruleId: 'pq', details: capacity(10, billedCount, quantity) }])
    }
    const enveloped = evaluate([line('a')], { [FACT]: { kind: 'billing-fact', state: 'known', value: snapshot() } })
    assert.deepEqual(enveloped.advisories?.[0]?.details, capacity(10, 6, 1))
  })

  it('blocks once used plus the candidate exceeds the limit, counting billed, pending and baseline volume', () => {
    const atLimit = evaluate([line('a')], { [FACT]: snapshot({ billedCount: 6, pendingCount: 4 }) })
    assert.equal(atLimit.outcome, 'rejected')
    assert.deepEqual(atLimit.axisReasons, [{ code: 'PRACTITIONER_QUOTA_EXCEEDED', ruleId: 'pq', lineId: 'a', details: capacity(10, 10, 1) }])
    assert.deepEqual(atLimit.advisories, [{ code: 'PRACTITIONER_QUOTA_CAPACITY', ruleId: 'pq', details: capacity(10, 10, 1) }])
    // 3 + 4 + 2 = 9 used: one more fits, two lines of the same quota do not.
    const baseline = snapshot({ baselineCount: 3, baselineAsOf: '2026-07-20' })
    assert.equal(evaluate([line('a')], { [FACT]: baseline }).outcome, 'accepted')
    const two = evaluate([line('a'), line('b', 'M2')], { [FACT]: baseline })
    assert.deepEqual(two.axisReasons.map((item) => [item.code, item.lineId, item.details?.remaining, item.details?.candidateQuantity]), [['PRACTITIONER_QUOTA_EXCEEDED', 'a', 1, 2], ['PRACTITIONER_QUOTA_EXCEEDED', 'b', 1, 2]])
    const over = evaluate([line('a')], { [FACT]: snapshot({ billedCount: 12 }) })
    assert.equal(over.axisReasons[0]!.details?.remaining, 0)
  })

  it('counts each practitioner on its own snapshot when lines state their own', () => {
    const full = snapshot({ practitioner: 'role-2', billedCount: 10, pendingCount: 0 })
    const result = evaluate([line('a'), line('b', 'M1', 1, full)], { [FACT]: snapshot() })
    assert.deepEqual(result.axisReasons.map((item) => [item.code, item.lineId]), [['PRACTITIONER_QUOTA_EXCEEDED', 'b']])
    assert.deepEqual(result.advisories?.map((item) => item.details?.practitioner), ['role-1', 'role-2'])
  })

  it('allows without capacity when the fact states that no quota applies, and ignores codes outside the group', () => {
    const absent = evaluate([line('a')], { [FACT]: { kind: 'billing-fact', state: 'known-absent' } })
    assert.equal(absent.outcome, 'accepted')
    assert.equal(absent.advisories, undefined)
    assert.equal(evaluate([line('x', 'X1')], {}).outcome, 'accepted')
  })

  it('fails closed as needs-review on a missing, malformed or incomplete snapshot, never allow', () => {
    const unreadable: readonly [BillingFactValue | undefined, string][] = [
      [undefined, 'snapshot'],
      [{ kind: 'billing-fact', state: 'not-supplied' }, 'snapshot'],
      [{ kind: 'billing-fact', state: 'source-unavailable' }, 'snapshot'],
      ['role-1', 'snapshot'],
      [snapshot({ quarter: '2026-Q5' }), 'quarter'],
      [snapshot({ practitioner: '' }), 'practitioner'],
      [snapshot({ site: 1 }), 'site'],
      [snapshot({ limit: -1 }), 'limit'],
      [snapshot({ limit: null }), 'limit'],
      [snapshot({ billedCount: 1.5 }), 'billedCount'],
      [snapshot({ pendingCount: -2 }), 'pendingCount'],
      [{ quarter: '2026-Q3', practitioner: 'role-1', site: 'site-1', limit: 10, billedCount: 4 }, 'pendingCount'],
      [snapshot({ baselineCount: 2 }), 'baselineAsOf'],
      [snapshot({ baselineCount: 2, baselineAsOf: '2026-10-01' }), 'baselineAsOf'],
      [snapshot({ baselineCount: 2, baselineAsOf: '2026-02-30' }), 'baselineAsOf'],
      [snapshot({ baselineCount: '2', baselineAsOf: '2026-07-01' }), 'baselineCount'],
      [snapshot({ coverage: 'statutory' }), 'coverage'],
      [snapshot({ billedCount: Number.MAX_SAFE_INTEGER }), 'used'],
    ]
    for (const [quota, field] of unreadable) {
      const result = evaluate([line('a')], quota === undefined ? {} : { [FACT]: quota })
      assert.equal(result.outcome, 'needs-review', JSON.stringify(quota))
      assert.deepEqual(result.axisReasons, [{ code: 'PRACTITIONER_QUOTA_UNAVAILABLE', ruleId: 'pq', lineId: 'a', details: { fact: FACT, field } }], JSON.stringify(quota))
      assert.equal(result.advisories, undefined)
    }
  })

  it('reads a known envelope without a value as unreadable, never as no quota', () => {
    const result = evaluate([line('a'), line('b', 'M1', 1, { kind: 'billing-fact', state: 'known', value: undefined } as unknown as BillingFactValue)], { [FACT]: snapshot({ billedCount: 7 }) })
    assert.deepEqual(result.axisReasons.map((item) => [item.code, item.lineId, item.details?.field]), [['PRACTITIONER_QUOTA_UNAVAILABLE', 'b', 'snapshot']])
  })

  it('treats an omitted and an explicit zero baseline, with or without a cutoff, as one snapshot', () => {
    const lineOwn: BillingPractitionerQuotaSnapshot = { ...BASE, billedCount: 7, baselineCount: 0, baselineAsOf: '2026-07-20' }
    const result = evaluate([line('a'), line('b', 'M1', 1, lineOwn)], { [FACT]: snapshot({ billedCount: 7 }) })
    assert.deepEqual(result.axisReasons.map((item) => [item.code, item.lineId, item.details?.used]), [['PRACTITIONER_QUOTA_EXCEEDED', 'a', 9], ['PRACTITIONER_QUOTA_EXCEEDED', 'b', 9]])
  })

  it('decides nothing for the rule when one line is unreadable or two lines of one quota disagree', () => {
    const mixed = evaluate([line('a'), line('b', 'M1', 1, snapshot({ limit: -1 }))], { [FACT]: snapshot({ billedCount: 10 }) })
    assert.deepEqual(mixed.axisReasons.map((item) => [item.code, item.lineId]), [['PRACTITIONER_QUOTA_UNAVAILABLE', 'b']])
    assert.equal(mixed.advisories, undefined)
    const conflict = evaluate([line('a'), line('b', 'M1', 1, snapshot({ billedCount: 0 }))], { [FACT]: snapshot() })
    assert.deepEqual(conflict.axisReasons.map((item) => [item.code, item.lineId, item.details?.field]), [['PRACTITIONER_QUOTA_UNAVAILABLE', 'a', 'snapshot'], ['PRACTITIONER_QUOTA_UNAVAILABLE', 'b', 'snapshot']])
  })

  it('reports allow, block and unavailable with capacity through the standalone conformance check', () => {
    const records = evaluateConformanceCases({
      ruleSet,
      cases: [
        { id: 'under', asOf: '2026-08-14', lines: [line('a')], facts: { [FACT]: snapshot() } },
        { id: 'over', asOf: '2026-08-14', lines: [line('a')], facts: { [FACT]: snapshot({ billedCount: 8 }) } },
        { id: 'unknown', asOf: '2026-08-14', lines: [line('a')], facts: {} },
      ],
    })
    assert.deepEqual(records.map((record) => record.decision), ['allow', 'block', 'unavailable'])
    assert.deepEqual(records[0]!.advisories, [{ code: 'PRACTITIONER_QUOTA_CAPACITY', ruleId: 'pq', details: capacity(10, 6, 1) }])
    assert.deepEqual(records[1]!.findings.map((finding) => [finding.code, finding.effect, finding.details?.remaining]), [['PRACTITIONER_QUOTA_EXCEEDED', 'reject', 0]])
  })
})
