/**
 * A counting scope may name a site: a line fact that states the sub-subject sites (such as a tooth, a jaw
 * or a quadrant) each line is performed on. A site-scoped rule counts and compares only lines that share a
 * site, and a relevant line without a readable site leaves the rule `needs-review`
 * (cognovis/fhir-billing-core#45). Every code, window, subject and site is synthetic.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { decodeBillingRuleSet } from '@cognovis/fhir-billing-rules'
import { compileRuleSet, evaluateBillingCase } from '@cognovis/fhir-billing-engine'
import type { AdmissionState, BillingCase, BillingFactValue, BillingLine, BillingResult, BillingRule } from '@cognovis/fhir-billing-types'

const SYSTEM = 'https://example.invalid/fee-schedule'
const SCOPE = { window: 'day', subject: 'patient', site: 'synthetic.site' }

const admission: AdmissionState = {
  status: 'admitted',
  catalog: { edition: 'synthetic-2026', digest: 'sha256:catalog', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
  ruleSet: { edition: 'site-rules', digest: 'sha256:rules', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
}

function line(id: string, code: string, site?: BillingFactValue, quantity = 1): BillingLine {
  return { id, code: { system: SYSTEM, code }, quantity, unitPrice: { value: '10.00', currency: 'EUR' }, ...(site === undefined ? {} : { facts: { 'synthetic.site': site } }) }
}

function caseOf(lines: readonly BillingLine[]): BillingCase {
  return { id: 'case-1', asOf: '2026-08-14', lines, facts: {}, countingWindows: [{ scope: { window: 'day', subject: 'patient' }, lineIds: lines.map((item) => item.id) }] }
}

function evaluate(rule: Omit<BillingRule, 'mustUnderstand' | 'effect' | 'priority'>, lines: readonly BillingLine[]): BillingResult {
  const ruleSet = decodeBillingRuleSet({ schemaVersion: 2, semanticMajor: 4, id: 'site-rules', rules: [{ mustUnderstand: true, effect: 'reject', priority: 1, ...rule }] })
  return evaluateBillingCase(compileRuleSet(ruleSet, admission), caseOf(lines))
}

const exclusion = { id: 'me', class: 'mutual-exclusion', parameters: { selector: { system: SYSTEM, codes: ['A'] }, excluded: { system: SYSTEM, codes: ['B'] }, countingScope: SCOPE } }
const limit = { id: 'ql', class: 'quantity-limit', parameters: { selector: { system: SYSTEM, codes: ['A'] }, maximum: 1, countingScope: SCOPE } }
const companion = { id: 'cr', class: 'companion-required', parameters: { selector: { system: SYSTEM, codes: ['A'] }, required: { system: SYSTEM, codes: ['C'] }, countingScope: SCOPE } }

describe('site-scoped counting', () => {
  it('rejects mutually exclusive codes on the same site and passes them on distinct sites', () => {
    const same = evaluate(exclusion, [line('a', 'A', '11'), line('b', 'B', '11')])
    assert.equal(same.outcome, 'rejected')
    assert.deepEqual(same.axisReasons.map((item) => [item.code, item.lineId, item.details?.site]), [['MUTUALLY_EXCLUSIVE_CODE_PRESENT', 'a', '11']])
    assert.deepEqual(same.axisReasons[0]!.resolution, { action: 'remove', codes: [{ system: SYSTEM, code: 'B', lineId: 'b' }] })
    assert.equal(evaluate(exclusion, [line('a', 'A', '11'), line('b', 'B', '12')]).outcome, 'accepted')
  })

  it('reads a list of sites and a known billing-fact envelope, so a line on several sites meets each of them', () => {
    const bridge = evaluate(exclusion, [line('a', 'A', ['11', '12']), line('b', 'B', { kind: 'billing-fact', state: 'known', value: '12' })])
    assert.deepEqual(bridge.axisReasons.map((item) => [item.lineId, item.details?.site]), [['a', '12']])
    assert.equal(evaluate(exclusion, [line('a', 'A', ['11', '12']), line('b', 'B', ['13'])]).outcome, 'accepted')
  })

  it('sums quantities per site: same-site lines exceed the limit, distinct-site lines do not', () => {
    const same = evaluate(limit, [line('a1', 'A', '11'), line('a2', 'A', '11')])
    assert.deepEqual(same.axisReasons.map((item) => [item.code, item.lineId, item.details?.site]), [['QUANTITY_CAP_EXCEEDED', 'a1', '11'], ['QUANTITY_CAP_EXCEEDED', 'a2', '11']])
    assert.equal(evaluate(limit, [line('a1', 'A', '11'), line('a2', 'A', '12')]).outcome, 'accepted')
    assert.deepEqual(evaluate(limit, [line('a1', 'A', '11', 2), line('a2', 'A', '12')]).axisReasons.map((item) => item.lineId), ['a1'])
  })

  it('requires the companion on the line\'s own site', () => {
    assert.equal(evaluate(companion, [line('a', 'A', '11'), line('c', 'C', '11')]).outcome, 'accepted')
    const elsewhere = evaluate(companion, [line('a', 'A', '11'), line('c', 'C', '12')])
    assert.deepEqual(elsewhere.axisReasons.map((item) => [item.code, item.lineId, item.details?.site]), [['COMPANION_CODE_REQUIRED', 'a', '11']])
  })

  it('fails closed as needs-review when a relevant line states no readable site', () => {
    const unreadable: readonly (BillingFactValue | undefined)[] = [undefined, '', [], ['11', '11'], [1], { kind: 'billing-fact', state: 'not-supplied' }, { kind: 'billing-fact', state: 'known-absent' }, { kind: 'billing-fact', state: 'source-unavailable' }]
    for (const site of unreadable) {
      const result = evaluate(exclusion, [line('a', 'A', '11'), line('b', 'B', site)])
      assert.equal(result.outcome, 'needs-review', JSON.stringify(site))
      assert.deepEqual(result.axisReasons, [{ code: 'COUNTING_SCOPE_UNAVAILABLE', ruleId: 'me', lineId: 'b', details: { window: 'day', subject: 'patient', site: 'synthetic.site' } }])
    }
    assert.equal(evaluate(limit, [line('a1', 'A'), line('a2', 'A', '11')]).outcome, 'needs-review')
    assert.equal(evaluate(companion, [line('a', 'A', '11'), line('c', 'C')]).outcome, 'needs-review')
  })

  it('needs no site on a line the rule does not read', () => {
    assert.equal(evaluate(exclusion, [line('a', 'A', '11'), line('z', 'Z')]).outcome, 'accepted')
  })

  it('keeps the case-wide window when no line in it is selected', () => {
    assert.equal(evaluate(exclusion, [line('b', 'B')]).outcome, 'accepted')
  })

  it('asks no site of a quota whose scope axes rule the case out', () => {
    const quota = { id: 'qd', class: 'quota-degression', parameters: { selector: { system: SYSTEM, codes: ['A'] }, threshold: { stated: true, quantity: 0 }, adjustment: { stated: true, factor: '0.5000' }, scopeAxes: { 'care.mode': ['contract'] }, countingScope: SCOPE } }
    const ruleSet = decodeBillingRuleSet({ schemaVersion: 2, semanticMajor: 4, id: 'site-rules', rules: [{ mustUnderstand: true, effect: 'reject', priority: 1, ...quota }] })
    const decide = (mode: string) => evaluateBillingCase(compileRuleSet(ruleSet, admission), { ...caseOf([line('a', 'A')]), facts: { 'care.mode': mode } })
    assert.deepEqual(decide('other').axisReasons, [])
    assert.deepEqual(decide('contract').axisReasons.map((item) => item.code), ['COUNTING_SCOPE_UNAVAILABLE'])
  })
})
