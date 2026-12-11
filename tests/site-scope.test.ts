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

function line(id: string, code: string, site?: BillingFactValue, quantity = 1, facts: Readonly<Record<string, BillingFactValue>> = {}): BillingLine {
  const stated = { ...(site === undefined ? {} : { 'synthetic.site': site }), ...facts }
  return { id, code: { system: SYSTEM, code }, quantity, unitPrice: { value: '10.00', currency: 'EUR' }, ...(Object.keys(stated).length === 0 ? {} : { facts: stated }) }
}

function caseOf(lines: readonly BillingLine[], facts: BillingCase['facts'] = {}): BillingCase {
  return { id: 'case-1', asOf: '2026-08-14', lines, facts, countingWindows: [{ scope: { window: 'day', subject: 'patient' }, lineIds: lines.map((item) => item.id) }] }
}

function evaluate(rule: Omit<BillingRule, 'mustUnderstand' | 'effect' | 'priority'>, lines: readonly BillingLine[], facts: BillingCase['facts'] = {}): BillingResult {
  const ruleSet = decodeBillingRuleSet({ schemaVersion: 2, semanticMajor: 4, id: 'site-rules', rules: [{ mustUnderstand: true, effect: 'reject', priority: 1, ...rule }] })
  return evaluateBillingCase(compileRuleSet(ruleSet, admission), caseOf(lines, facts))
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

/**
 * A site-scoped rule reads its `requiredFacts` and `exceptWhen` gates on each selected line, from the
 * line's own facts before the case facts, and counts the lines that apply jointly per site
 * (cognovis/fhir-billing-core#53).
 */
describe('site-scoped gates per line', () => {
  const known = (value: boolean | string): BillingFactValue => ({ kind: 'billing-fact', state: 'known', value })
  const exempted = { ...exclusion, parameters: { ...exclusion.parameters, exceptWhen: { fact: 'synthetic.exempt', valueIn: [true] } } }
  const evidenced = { ...limit, requiredFacts: ['synthetic.evidence'], parameters: { ...limit.parameters, exceptWhen: { fact: 'synthetic.exempt', valueIn: [true] } } }
  const codes = (result: BillingResult) => result.axisReasons.map((item) => [item.code, item.lineId, item.details?.site])
  const notExempt = { 'synthetic.exempt': known(false) }

  it('A: one tooth\'s exception or evidence neither exempts nor blocks another tooth', () => {
    const lines = [line('a1', 'A', '11', 1, { 'synthetic.exempt': known(true) }), line('b1', 'B', '11'), line('a2', 'A', '12'), line('b2', 'B', '12')]
    assert.deepEqual(codes(evaluate(exempted, lines, notExempt)), [['MUTUALLY_EXCLUSIVE_CODE_PRESENT', 'a2', '12']])
    // Without a case value the exception is unknown on the other tooth alone.
    assert.deepEqual(evaluate(exempted, lines).axisReasons, [{ code: 'RULE_EXCEPTION_UNAVAILABLE', ruleId: 'me', lineId: 'a2', details: { fact: 'synthetic.exempt' } }])
    const missing = evaluate(evidenced, [line('a1', 'A', '11', 1, { 'synthetic.evidence': known('x') }), line('a2', 'A', '12', 2)], notExempt)
    assert.deepEqual(missing.axisReasons, [{ code: 'REQUIRED_FACT_UNAVAILABLE', ruleId: 'ql', lineId: 'a2', details: { fact: 'synthetic.evidence' } }])
    // Differing evidence on two teeth decides each tooth on its own.
    const differing = evaluate(evidenced, [line('a1', 'A', '11', 1, { 'synthetic.evidence': known('x') }), line('a2', 'A', '12', 2, { 'synthetic.evidence': known('y') })], notExempt)
    assert.deepEqual(codes(differing), [['QUANTITY_CAP_EXCEEDED', 'a2', '12']])
  })

  it('B: lines on one tooth that pass their gates count together, an exempt line does not count', () => {
    const evidence = { 'synthetic.evidence': known('x') }
    const same = evaluate(evidenced, [line('a1', 'A', '11', 1, evidence), line('a2', 'A', '11', 1, { 'synthetic.evidence': known('y') })], notExempt)
    assert.deepEqual(codes(same), [['QUANTITY_CAP_EXCEEDED', 'a1', '11'], ['QUANTITY_CAP_EXCEEDED', 'a2', '11']])
    const exempt = evaluate(evidenced, [line('a1', 'A', '11', 1, evidence), line('a2', 'A', '11', 1, { ...evidence, 'synthetic.exempt': known(true) })], notExempt)
    assert.equal(exempt.outcome, 'accepted')
    // A line whose gate cannot be read still counts on its tooth, so the other line is never passed on a guess.
    const unread = evaluate(evidenced, [line('a1', 'A', '11', 1, evidence), line('a2', 'A', '11')], notExempt)
    assert.deepEqual(codes(unread), [['QUANTITY_CAP_EXCEEDED', 'a1', '11'], ['REQUIRED_FACT_UNAVAILABLE', 'a2', undefined]])
  })

  it('reports a line\'s unread gate even when a quota\'s scope axes rule the case out', () => {
    const quota = { id: 'qd', class: 'quota-degression', requiredFacts: ['synthetic.evidence'], parameters: { selector: { system: SYSTEM, codes: ['A'] }, threshold: { stated: true, quantity: 0 }, adjustment: { stated: true, factor: '0.5000' }, scopeAxes: { 'care.mode': ['contract'] }, countingScope: SCOPE } }
    const unavailable: BillingFactValue = { kind: 'billing-fact', state: 'source-unavailable' }
    const result = evaluate(quota, [line('a', 'A', '11', 1, { 'synthetic.evidence': unavailable })], { 'care.mode': 'other' })
    assert.deepEqual(result.axisReasons, [{ code: 'REQUIRED_FACT_UNAVAILABLE', ruleId: 'qd', lineId: 'a', details: { fact: 'synthetic.evidence' } }])
    assert.equal(evaluate(quota, [line('a', 'A', '11', 1, { 'synthetic.evidence': known('x') })], { 'care.mode': 'other' }).outcome, 'accepted')
  })

  it('C: a bounded multiplier reads its agreement override on the case only, so differing line values stay unavailable', () => {
    const multiplier = { id: 'bm', class: 'bounded-multiplier', parameters: { selector: { system: SYSTEM, codes: ['A'] }, minimum: 1, maximum: 3.5, standardThreshold: 2.3, aboveThresholdEffect: 'reject', agreementOverride: { fact: 'synthetic.agreement', valueIn: [true] } } }
    const above = (id: string, agreed: boolean): BillingLine => ({ ...line(id, 'A', '11', 1, { 'synthetic.agreement': known(agreed) }), actualMultiplier: 2.5 })
    const result = evaluate(multiplier, [above('a1', true), above('a2', false)])
    assert.equal(result.outcome, 'needs-review')
    assert.deepEqual(result.axisReasons.map((item) => [item.code, item.lineId]), [['AGREEMENT_OVERRIDE_UNAVAILABLE', 'a1'], ['AGREEMENT_OVERRIDE_UNAVAILABLE', 'a2']])
  })
})
