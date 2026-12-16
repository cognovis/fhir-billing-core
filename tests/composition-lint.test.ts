/**
 * The composition linter of the rules package reads one rule set or a layered composition (base, overlays,
 * contract rule sets) without IO and reports typed, deterministic findings (cognovis/fhir-billing-core#45).
 * Every code, system, fact and contract is synthetic.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { lintBillingRuleComposition, lintBillingRuleSet, type BillingRuleCompositionLayer, type BillingRuleLintFinding } from '@cognovis/fhir-billing-rules'

const S = 'https://example.invalid/fee-schedule'
const CONTRACT = 'https://example.invalid/Contract/synthetic-care|1'
const EDITION = 'https://example.invalid/Library/synthetic-edition|2026'

type Json = Record<string, unknown>

function rule(id: string, ruleClass: string, parameters: Json, extra: Json = {}): Json {
  return { id, class: ruleClass, mustUnderstand: true, effect: 'reject', priority: 1, parameters, ...extra }
}

function ruleSet(id: string, rules: readonly Json[], extra: Json = {}): Json {
  return { schemaVersion: 2, semanticMajor: 4, id, rules, ...extra }
}

const base = (rules: readonly Json[]): BillingRuleCompositionLayer => ({ role: 'base', ruleSet: ruleSet('base', rules) })
const overlay = (rules: readonly Json[], id = 'overlay'): BillingRuleCompositionLayer => ({ role: 'overlay', ruleSet: ruleSet(id, rules, { appliesTo: { catalogEditions: [EDITION] } }) })
const contract = (rules: readonly Json[], id = 'contract'): BillingRuleCompositionLayer => ({ role: 'contract', ruleSet: ruleSet(id, rules, { appliesTo: { contracts: [CONTRACT] } }) })

const codes = (findings: readonly BillingRuleLintFinding[]) => findings.map((finding) => finding.code)
const sel = (...list: string[]) => ({ system: S, codes: list })
const SITE_SCOPE = { window: 'day', subject: 'patient', site: 'service.site' }
const DAY_SCOPE = { window: 'day', subject: 'patient' }

describe('composition linter', () => {
  it('passes a clean rule set and a clean layered composition with no findings', () => {
    const clean = [rule('ql', 'quantity-limit', { selector: sel('A'), maximum: 1 }), rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B') })]
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', clean)), { ok: true, findings: [] })
    const report = lintBillingRuleComposition({
      layers: [base(clean), overlay([rule('cr', 'companion-required', { selector: sel('C'), required: sel('D') })]), contract([rule('cl', 'contract-code-list', { selector: sel('*'), permitted: sel('A', 'C', 'D') })])],
      catalog: ['A', 'B', 'C', 'D'].map((code) => ({ system: S, code })),
    })
    assert.deepEqual(report, { ok: true, findings: [] })
  })

  it('reports a rule set the strict decoder refuses, and lints the remaining layers', () => {
    const report = lintBillingRuleComposition({ layers: [{ role: 'base', ruleSet: { schemaVersion: 2 } }, overlay([rule('me', 'mutual-exclusion', { selector: { codes: ['*'] }, excluded: sel('B') })])] })
    assert.equal(report.ok, false)
    assert.deepEqual(codes(report.findings), ['RULE_SET_INVALID', 'SELF_EXCLUSION'])
    assert.deepEqual(report.findings[0]!.details.layer, 0)
  })

  it('reports dead and mismatched selector systems and codes against a catalog', () => {
    const report = lintBillingRuleSet(ruleSet('base', [
      rule('me', 'mutual-exclusion', { selector: sel('A', 'Z'), excluded: { system: 'https://example.invalid/other', codes: ['B'] } }),
    ]), { catalog: [{ system: S, code: 'A' }, { system: S, code: 'B' }] })
    assert.equal(report.ok, true, 'dead selectors are warnings')
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.severity, finding.details]), [
      ['SELECTOR_CODE_UNKNOWN', 'warning', { parameter: 'selector', system: S, code: 'Z' }],
      ['SELECTOR_SYSTEM_UNKNOWN', 'warning', { parameter: 'excluded', system: 'https://example.invalid/other' }],
    ])
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [rule('ql', 'quantity-limit', { selector: sel('Z'), maximum: 1 })])).findings, [], 'no catalog, no selector check')
  })

  it('reports layer roles that do not match their binding and contract code lists that can permit nothing', () => {
    const report = lintBillingRuleComposition({
      layers: [
        { role: 'base', ruleSet: ruleSet('bound-base', [], { appliesTo: { catalogEditions: [EDITION] } }) },
        { role: 'overlay', ruleSet: ruleSet('unbound-overlay', []) },
        contract([rule('cl-system', 'contract-code-list', { selector: { system: S, codes: ['*'] }, permitted: { system: 'https://example.invalid/other', codes: ['A'] } })], 'c1'),
        contract([rule('cl-a', 'contract-code-list', { selector: { codes: ['*'] }, permitted: sel('A') })], 'c2'),
        contract([rule('cl-b', 'contract-code-list', { selector: { codes: ['*'] }, permitted: sel('B') })], 'c3'),
      ],
    })
    assert.equal(report.ok, false)
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules.map((ref) => ref.rule ?? ref.ruleSet), finding.details.problem ?? finding.details.role]), [
      ['CONTRACT_CODE_LIST_BINDING_INVALID', ['cl-system'], 'system-mismatch'],
      ['CONTRACT_CODE_LIST_BINDING_INVALID', ['cl-a', 'cl-b'], 'empty-intersection'],
      ['LAYER_BINDING_INVALID', ['bound-base'], 'base'],
      ['LAYER_BINDING_INVALID', ['unbound-overlay'], 'overlay'],
    ])
  })

  it('reports a companion that a mutual exclusion forbids, in either direction and only when the scopes meet', () => {
    const companion = rule('cr', 'companion-required', { selector: sel('A'), required: sel('B'), countingScope: SITE_SCOPE })
    for (const exclusion of [
      rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B') }),
      rule('me', 'mutual-exclusion', { selector: sel('B'), excluded: sel('A'), countingScope: DAY_SCOPE }),
      rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B'), countingScope: SITE_SCOPE }),
    ]) {
      const report = lintBillingRuleComposition({ layers: [base([companion]), overlay([exclusion])] })
      assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules.map((ref) => ref.rule), finding.details]), [['MUTUAL_EXCLUSION_COMPANION_CONTRADICTION', ['cr', 'me'], { code: 'A' }]], JSON.stringify(exclusion))
    }
    // A site-scoped exclusion does not forbid a companion the rule may find on another site.
    const siteOnlyExclusion = rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B'), countingScope: SITE_SCOPE })
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [rule('cr', 'companion-required', { selector: sel('A'), required: sel('B'), countingScope: DAY_SCOPE }), siteOnlyExclusion])).findings, [])
    // A wildcard requirement meets a code-specific exclusion.
    const wildcard = lintBillingRuleSet(ruleSet('base', [rule('cr', 'companion-required', { selector: { codes: ['*'] }, required: sel('B') }), rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B') })]))
    assert.deepEqual(wildcard.findings.map((finding) => [finding.code, finding.details]), [['MUTUAL_EXCLUSION_COMPANION_CONTRADICTION', { code: 'A' }]])
    // Exclusions that never hold on one date leave a companion on every date.
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [
      rule('cr', 'companion-required', { selector: sel('A'), required: sel('B', 'C') }),
      rule('me-b', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B') }, { effectiveEnd: '2026-12-31' }),
      rule('me-c', 'mutual-exclusion', { selector: sel('A'), excluded: sel('C') }, { effectiveStart: '2027-01-01' }),
    ])).findings, [])
    // One admissible companion is enough.
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [rule('cr', 'companion-required', { selector: sel('A'), required: sel('B', 'C') }), rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B') })])).findings, [])
    // An exception makes the exclusion conditional, so it contradicts nothing for certain.
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [rule('cr', 'companion-required', { selector: sel('A'), required: sel('B') }), rule('me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('B'), exceptWhen: { fact: 'x', valueIn: [true] } })])).findings, [])
  })

  it('reports multiplier bounds and patient-attribute bounds that no line can satisfy together, but no value lists', () => {
    const report = lintBillingRuleSet(ruleSet('base', [
      rule('bm-low', 'bounded-multiplier', { selector: sel('A'), minimum: 1, maximum: 1.8 }),
      rule('bm-high', 'bounded-multiplier', { selector: { codes: ['*'] }, minimum: 2.3 }),
      rule('pa-young', 'patient-attribute-constraint', { selector: sel('A'), attribute: 'patient.age', predicate: { maximum: 5, unit: 'a' } }),
      rule('pa-old', 'patient-attribute-constraint', { selector: sel('A', 'B'), attribute: 'patient.age', predicate: { minimum: 18, unit: 'a' } }),
      rule('pa-months', 'patient-attribute-constraint', { selector: sel('A'), attribute: 'patient.age', predicate: { minimum: 300, unit: 'mo' } }),
      rule('pa-f', 'patient-attribute-constraint', { selector: sel('B'), attribute: 'patient.gender', predicate: { valueIn: ['female'] } }),
      rule('pa-m', 'patient-attribute-constraint', { selector: sel('B'), attribute: 'patient.gender', predicate: { valueIn: ['male'] } }),
    ]))
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules.map((ref) => ref.rule)]), [
      ['BOUNDED_MULTIPLIER_CONTRADICTION', ['bm-high', 'bm-low']],
      ['PATIENT_ATTRIBUTE_CONTRADICTION', ['pa-old', 'pa-young']],
    ])
  })

  it('reports a mutual exclusion whose selector selects its own excluded codes', () => {
    const report = lintBillingRuleSet(ruleSet('base', [
      rule('wild', 'mutual-exclusion', { selector: { codes: ['*'] }, excluded: sel('B', 'C') }),
      rule('literal', 'mutual-exclusion', { selector: sel('A', 'B'), excluded: sel('B') }),
      rule('other-system', 'mutual-exclusion', { selector: { system: 'https://example.invalid/other', codes: ['*'] }, excluded: sel('B') }),
    ]))
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules[0]!.rule, finding.details]), [
      ['SELF_EXCLUSION', 'literal', { codes: '["B"]', wildcard: false }],
      ['SELF_EXCLUSION', 'wild', { codes: '["B","C"]', wildcard: true }],
    ])
  })

  it('reports an overlay or contract rule that a base rule always outdoes', () => {
    const report = lintBillingRuleComposition({
      layers: [
        base([
          rule('b-ql', 'quantity-limit', { selector: sel('A', 'B'), maximum: 1 }),
          rule('b-me', 'mutual-exclusion', { selector: sel('A', 'B'), excluded: sel('C', 'D'), countingScope: DAY_SCOPE }),
          rule('b-cr', 'companion-required', { selector: sel('E'), required: sel('F'), countingScope: SITE_SCOPE }),
          rule('b-bm', 'bounded-multiplier', { selector: { codes: ['*'] }, minimum: 1, maximum: 2 }),
        ]),
        overlay([
          rule('o-ql', 'quantity-limit', { selector: sel('A'), maximum: 2 }),
          rule('o-ql-strict', 'quantity-limit', { selector: sel('A'), maximum: 0 }),
          rule('o-me', 'mutual-exclusion', { selector: sel('A'), excluded: sel('C'), countingScope: SITE_SCOPE }),
          rule('o-cr', 'companion-required', { selector: sel('E'), required: sel('F', 'G'), countingScope: DAY_SCOPE }),
          rule('o-bm', 'bounded-multiplier', { selector: sel('A'), minimum: 0.5, maximum: 3 }),
          rule('o-review', 'quantity-limit', { selector: sel('B'), maximum: 1 }, { effect: 'needs-review' }),
        ]),
        contract([rule('c-ql', 'quantity-limit', { selector: sel('B'), maximum: 1 }, { effectiveStart: '2026-01-01' })]),
      ],
    })
    assert.equal(report.ok, true, 'a dominated rule is a warning')
    assert.deepEqual(report.findings.map((finding) => [finding.code, finding.rules.map((ref) => ref.rule)]), [
      ['OVERLAY_RULE_DOMINATED', ['b-bm', 'o-bm']],
      ['OVERLAY_RULE_DOMINATED', ['b-cr', 'o-cr']],
      ['OVERLAY_RULE_DOMINATED', ['b-me', 'o-me']],
      ['OVERLAY_RULE_DOMINATED', ['b-ql', 'o-ql']],
      ['OVERLAY_RULE_DOMINATED', ['b-ql', 'o-review']],
      ['OVERLAY_RULE_DOMINATED', ['b-ql', 'c-ql']],
    ])
  })

  it('does not call a rule dominated by a base rule that holds for a shorter period or blocks less', () => {
    const report = lintBillingRuleComposition({
      layers: [
        base([rule('b-ql', 'quantity-limit', { selector: sel('A'), maximum: 1 }, { effect: 'needs-review', effectiveEnd: '2026-12-31' })]),
        overlay([rule('o-ql', 'quantity-limit', { selector: sel('A'), maximum: 1 })]),
        overlay([rule('o-ql-late', 'quantity-limit', { selector: sel('A'), maximum: 1 }, { effect: 'needs-review' })], 'late'),
      ],
    })
    assert.deepEqual(report.findings, [])
  })

  it('reports different standard thresholds for one code across layers, with their periods', () => {
    const report = lintBillingRuleComposition({
      layers: [
        base([rule('b-bm', 'bounded-multiplier', { selector: sel('A', 'B'), minimum: 1, maximum: 3.5, standardThreshold: 2.3, aboveThresholdEffect: 'needs-review' })]),
        overlay([
          rule('o-bm', 'bounded-multiplier', { selector: sel('B'), minimum: 1, maximum: 3.5, standardThreshold: 1.8, aboveThresholdEffect: 'needs-review' }),
          rule('o-bm-later', 'bounded-multiplier', { selector: sel('A'), minimum: 1, maximum: 3.5, standardThreshold: 1.8, aboveThresholdEffect: 'needs-review' }, { effectiveStart: '2027-01-01' }),
          rule('o-bm-same', 'bounded-multiplier', { selector: sel('A'), minimum: 1, maximum: 3.5, standardThreshold: 2.3, aboveThresholdEffect: 'needs-review' }),
        ]),
      ],
    })
    assert.deepEqual(report.findings.filter((finding) => finding.code === 'STANDARD_THRESHOLD_COLLISION').map((finding) => [finding.rules.map((ref) => ref.rule), finding.details]), [
      [['b-bm', 'o-bm'], { code: 'B', thresholds: '[2.3,1.8]' }],
      [['b-bm', 'o-bm-later'], { code: 'A', thresholds: '[2.3,1.8]' }],
      [['o-bm-later', 'o-bm-same'], { code: 'A', thresholds: '[1.8,2.3]' }],
    ])
    assert.equal(report.ok, false)
  })

  it('reports the same findings in the same order whatever the order of the rules', () => {
    const rules = [
      rule('wild', 'mutual-exclusion', { selector: { codes: ['*'] }, excluded: sel('B') }),
      rule('bm-1', 'bounded-multiplier', { selector: sel('A'), minimum: 1, maximum: 1.5 }),
      rule('bm-2', 'bounded-multiplier', { selector: sel('A'), minimum: 2 }),
      rule('cr', 'companion-required', { selector: sel('A'), required: sel('B') }),
    ]
    const forward = lintBillingRuleSet(ruleSet('base', rules))
    assert.deepEqual(lintBillingRuleSet(ruleSet('base', [...rules].reverse())), forward)
    assert.equal(forward.findings.length, 3)
  })
})

describe('composition linter on enrollment rules (cognovis/fhir-billing-core#60)', () => {
  const SOURCE = { fact: 'patient.care-enrollment', from: 'episode-of-care', path: "type.coding('https://example.invalid/care-programmes')", valueAs: 'enrollment' }
  const enrollment = (path = SOURCE.path) => ruleSet('base', [rule('er', 'enrollment-required', { selector: sel('A'), enrollment: { fact: SOURCE.fact, programs: ['synthetic-care'] } })], { factSources: [{ ...SOURCE, path }] })

  it('passes an enrollment rule reading its declared EpisodeOfCare fact', () => {
    assert.deepEqual(lintBillingRuleSet(enrollment()), { ok: true, findings: [] })
  })

  it('refuses an EpisodeOfCare path outside type and extensions, and warns on an undeclared enrollment fact', () => {
    const invalid = lintBillingRuleSet(enrollment("period.coding('https://example.invalid/care-programmes')"))
    assert.deepEqual([invalid.ok, codes(invalid.findings)], [false, ['RULE_SET_INVALID']])
    const undeclared = lintBillingRuleSet(ruleSet('base', [rule('er', 'enrollment-required', { selector: sel('A'), enrollment: { fact: 'host.enrollment', programs: ['synthetic-care'] } })]))
    assert.deepEqual(undeclared, { ok: true, findings: [{ code: 'ENROLLMENT_FACT_UNDECLARED', severity: 'warning', rules: [{ layer: 0, ruleSet: 'base', rule: 'er' }], details: { fact: 'host.enrollment' } }] })
  })
})
