/**
 * The authorization-contract fact source (cognovis/fhir-billing-core#62): a declaration names the
 * membership List, the authorization instrument and a scope mapping, each covered by the rule-set digest
 * and kept by the rule-set codec; a `prior-authorization-required` rule reads the per-line grant from
 * the line alone and keeps its distinct outcomes for true, false and unavailable. Reading the evidence
 * from FHIR is the host's. Every identifier, code system and url is invented.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { compileRuleSet, evaluateBillingCase } from '@cognovis/fhir-billing-engine'
import { billingRuleSetDigest, decodeBillingLibrary, decodeBillingRuleSet } from '@cognovis/fhir-billing-rules'
import type { AdmissionState, BillingCase, BillingFactSourceDeclaration, BillingRuleSet } from '@cognovis/fhir-billing-types'
import { nativeRuleSetLibrary } from './rule-set-binding-fixtures.js'

const SERVICE = 'https://example.invalid/CodeSystem/synthetic-authorized-service'
const SCOPES = 'https://example.invalid/CodeSystem/synthetic-authorization-scope'
const AS_OF = '2026-06-15'

const SOURCE: BillingFactSourceDeclaration = {
  fact: 'authorization.grant',
  from: 'authorization-contract',
  path: `scope.coding('${SCOPES}')`,
  valueAs: 'authorization-grant',
  membershipList: { system: 'https://example.invalid/sid/membership-list', value: 'synthetic-members' },
  instrument: { system: 'https://example.invalid/CodeSystem/synthetic-contract-type', code: 'synthetic-authorization' },
  scopeMapping: { edition: '2026.1', system: SERVICE, codes: [{ code: 'P-1', scopes: ['S-A', 'S-B'] }, { code: 'P-2', scopes: ['S-B'] }] },
}

const RULE: BillingRuleSet['rules'][number] = {
  id: 'authorized-procedures',
  class: 'prior-authorization-required',
  mustUnderstand: true,
  effect: 'reject',
  priority: 1,
  parameters: { selector: { system: SERVICE, codes: ['P-1', 'P-2'] }, authorization: 'synthetic-programme', grant: { fact: 'authorization.grant', valueIn: [true] } },
}

const ruleSet = (factSources?: readonly BillingFactSourceDeclaration[], rules: BillingRuleSet['rules'] = [RULE]): BillingRuleSet => ({ schemaVersion: 2, semanticMajor: 4, id: 'authorization-rules', rules, ...(factSources ? { factSources } : {}) })

describe('authorization-contract fact source', () => {
  it('AC1: accepts the declaration and keeps it through the decoder and the Library codec', () => {
    assert.deepEqual(decodeBillingRuleSet(JSON.parse(JSON.stringify(ruleSet([SOURCE])))).factSources, [SOURCE])
    const decoded = decodeBillingLibrary(nativeRuleSetLibrary({ id: 'authorization-rules', url: 'https://example.invalid/Library/authorization-rules', version: '2026.1', payload: ruleSet([SOURCE]) }))
    assert.equal(decoded.kind, 'rule-set')
    assert.deepEqual(decoded.kind === 'rule-set' ? decoded.payload.factSources : undefined, [SOURCE])
    assert.equal(decoded.digest, billingRuleSetDigest(ruleSet([SOURCE])))
  })

  it('AC3: every authority-bearing member changes the rule-set digest', () => {
    const base = billingRuleSetDigest(ruleSet([SOURCE]))
    assert.notEqual(base, billingRuleSetDigest(ruleSet()))
    const mapping = SOURCE.scopeMapping!
    const variants: [string, Partial<BillingFactSourceDeclaration>][] = [
      ['path', { path: `scope.coding('${SCOPES}-other')` }],
      ['membership system', { membershipList: { ...SOURCE.membershipList!, system: 'https://example.invalid/sid/other-list' } }],
      ['membership value', { membershipList: { ...SOURCE.membershipList!, value: 'other-members' } }],
      ['instrument system', { instrument: { ...SOURCE.instrument!, system: 'https://example.invalid/CodeSystem/other-type' } }],
      ['instrument code', { instrument: { ...SOURCE.instrument!, code: 'other-authorization' } }],
      ['mapping edition', { scopeMapping: { ...mapping, edition: '2026.2' } }],
      ['mapping system', { scopeMapping: { ...mapping, system: `${SERVICE}-other` } }],
      ['mapped code', { scopeMapping: { ...mapping, codes: [{ code: 'P-3', scopes: ['S-A', 'S-B'] }, mapping.codes[1]!] } }],
      ['qualifying scope', { scopeMapping: { ...mapping, codes: [{ code: 'P-1', scopes: ['S-A'] }, mapping.codes[1]!] } }],
    ]
    const digests = new Set([base])
    for (const [label, change] of variants) {
      const digest = billingRuleSetDigest(ruleSet([{ ...SOURCE, ...change }]))
      assert.ok(!digests.has(digest), label)
      digests.add(digest)
    }
  })

  describe('AC4: evaluation keeps true, false and unavailable distinct and reads the grant from the line alone', () => {
    const admission: AdmissionState = {
      status: 'admitted',
      catalog: { edition: 'standalone', digest: 'sha256:c', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
      ruleSet: { edition: 'authorization-rules', digest: 'sha256:r', availability: 'available', completeness: 'complete', entitled: true, compatible: true, digestMatches: true },
    }
    const line = (id: string, code: string, facts?: Record<string, unknown>, system = SERVICE) => ({ id, code: { system, code }, quantity: 1, unitPrice: { value: '10.00', currency: 'EUR' }, ...(facts ? { facts } : {}) })
    const run = (factSources: readonly BillingFactSourceDeclaration[] | undefined, lines: unknown[], facts: Record<string, unknown> = {}, rules?: BillingRuleSet['rules']) =>
      evaluateBillingCase(compileRuleSet(ruleSet(factSources, rules), admission), { id: 'case', asOf: AS_OF, facts, lines } as BillingCase).axisReasons.map((reason) => [reason.code, reason.lineId])
    const grant = (value: unknown) => ({ 'authorization.grant': value })

    it('decides each line on its own grant', () => {
      assert.deepEqual(
        run([SOURCE], [
          line('granted', 'P-1', { 'authorization.grant': true }),
          line('denied', 'P-1', { 'authorization.grant': { kind: 'billing-fact', state: 'known', value: false } }),
          line('unreadable', 'P-2', { 'authorization.grant': { kind: 'billing-fact', state: 'source-unavailable' } }),
        ]),
        [['PRIOR_AUTHORIZATION_REQUIRED', 'denied'], ['PRIOR_AUTHORIZATION_INDETERMINATE', 'unreadable']],
      )
    })

    it('never takes a case value for a declared grant, and keeps the case fallback without the declaration', () => {
      const lines = [line('unstated', 'P-1'), line('granted', 'P-2', { 'authorization.grant': true })]
      assert.deepEqual(run([SOURCE], lines, { 'authorization.grant': true }), [['PRIOR_AUTHORIZATION_INDETERMINATE', 'unstated']])
      assert.deepEqual(run(undefined, lines, { 'authorization.grant': true }), [])
      // An undeclared fact keeps its earlier reading: a line's own null is its value, not a missing one.
      assert.deepEqual(run(undefined, [line('null', 'P-1', grant(null))], { 'authorization.grant': true }), [['PRIOR_AUTHORIZATION_REQUIRED', 'null']])
    })

    it('leaves a coding the scope mapping does not name unavailable, whatever the line states', () => {
      const everyCode = { ...RULE, parameters: { ...RULE.parameters, selector: { codes: ['*'] } } }
      assert.deepEqual(
        run([SOURCE], [line('unmapped', 'P-9', grant(true)), line('other-system', 'P-1', grant(false), `${SERVICE}-other`)], {}, [everyCode]),
        [['PRIOR_AUTHORIZATION_INDETERMINATE', 'unmapped'], ['PRIOR_AUTHORIZATION_INDETERMINATE', 'other-system']],
      )
    })

    it('reads a value that is not one boolean as unavailable', () => {
      const values: unknown[] = [[false, true], 'true', null, { kind: 'billing-fact', state: 'known', value: 'true' }]
      const lines = values.map((value, index) => line(`l${index}`, 'P-1', grant(value)))
      assert.deepEqual(run([SOURCE], lines), lines.map((item) => ['PRIOR_AUTHORIZATION_INDETERMINATE', item.id]))
    })
  })
})
