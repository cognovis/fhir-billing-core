/**
 * The composition linter (cognovis/fhir-billing-core#45): static, deterministic checks of one rule set or
 * of a layered composition (a base rule set, overlay rule sets and contract rule sets) that the strict
 * decoder cannot make because they concern several rules or a catalog. It reads only its arguments.
 *
 * A finding is certain, not a guess: a contradiction is reported only between rules without
 * `exceptWhen` or `modifierExceptions` (which could lift one of them) whose effective periods overlap,
 * and a dominance only where the base rule fires whenever the dominated rule does.
 */
import type { BillingCountingScope, BillingRule, BillingRuleSet } from '@cognovis/fhir-billing-types'
import { decodeBillingRuleSet } from './carrier.js'
import { BillingInputError, canonicalizeJson, isGenericRuleClass } from './index.js'

/** Every finding code the linter reports, in no particular order. */
export const BILLING_RULE_LINT_CODES = [
  'RULE_SET_INVALID',
  'LAYER_BINDING_INVALID',
  'CONTRACT_CODE_LIST_BINDING_INVALID',
  'SELECTOR_SYSTEM_UNKNOWN',
  'SELECTOR_CODE_UNKNOWN',
  'MUTUAL_EXCLUSION_COMPANION_CONTRADICTION',
  'BOUNDED_MULTIPLIER_CONTRADICTION',
  'PATIENT_ATTRIBUTE_CONTRADICTION',
  'SELF_EXCLUSION',
  'OVERLAY_RULE_DOMINATED',
  'STANDARD_THRESHOLD_COLLISION',
  'CODED_PREDICATE_CONTRADICTION',
  'ENROLLMENT_FACT_UNDECLARED',
] as const

export type BillingRuleLintCode = (typeof BILLING_RULE_LINT_CODES)[number]

/**
 * `error`: some lines can never be billed as the composition intends (a contradiction, a code list that
 * permits nothing, a self-exclusion, two standard thresholds, an unreadable or misbound layer).
 * `warning`: a rule that can never change a decision (a dead selector, a dominated overlay rule).
 */
export type BillingRuleLintSeverity = 'error' | 'warning'

const SEVERITY: Readonly<Record<BillingRuleLintCode, BillingRuleLintSeverity>> = {
  RULE_SET_INVALID: 'error',
  LAYER_BINDING_INVALID: 'error',
  CONTRACT_CODE_LIST_BINDING_INVALID: 'error',
  SELECTOR_SYSTEM_UNKNOWN: 'warning',
  SELECTOR_CODE_UNKNOWN: 'warning',
  MUTUAL_EXCLUSION_COMPANION_CONTRADICTION: 'error',
  BOUNDED_MULTIPLIER_CONTRADICTION: 'error',
  PATIENT_ATTRIBUTE_CONTRADICTION: 'error',
  SELF_EXCLUSION: 'error',
  OVERLAY_RULE_DOMINATED: 'warning',
  STANDARD_THRESHOLD_COLLISION: 'error',
  CODED_PREDICATE_CONTRADICTION: 'error',
  ENROLLMENT_FACT_UNDECLARED: 'warning',
}

/**
 * The role of a layer: `base`, the catalog edition's own rule set (no `appliesTo`); `overlay`, a rule set
 * bound to catalog editions; `contract`, a rule set bound to Contracts.
 */
export type BillingRuleLayerRole = 'base' | 'overlay' | 'contract'

/** One layer: its role and its rule-set payload, decoded strictly by the linter. */
export interface BillingRuleCompositionLayer {
  readonly role: BillingRuleLayerRole
  readonly ruleSet: unknown
}

/** A coding the catalog holds. */
export interface BillingRuleLintCatalogCode {
  readonly system: string
  readonly code: string
}

export interface BillingRuleCompositionInput {
  readonly layers: readonly BillingRuleCompositionLayer[]
  /** Every coding the catalog editions hold; without it the selector checks are skipped. */
  readonly catalog?: readonly BillingRuleLintCatalogCode[]
}

/** A rule (or, without `rule`, a whole rule set) a finding concerns; `layer` is its index in the input. */
export interface BillingRuleLintRuleRef {
  readonly layer: number
  readonly ruleSet: string
  readonly rule?: string
}

export interface BillingRuleLintFinding {
  readonly code: BillingRuleLintCode
  readonly severity: BillingRuleLintSeverity
  /** Ordered by layer, rule-set id and rule id. */
  readonly rules: readonly BillingRuleLintRuleRef[]
  /** Scalars only; a list is a JSON array string. */
  readonly details: Readonly<Record<string, string | number | boolean>>
}

/** `ok` is false exactly when a finding has severity `error`. Findings are ordered by code, rules and details. */
export interface BillingRuleLintReport {
  readonly ok: boolean
  readonly findings: readonly BillingRuleLintFinding[]
}

interface Selector {
  readonly system?: string
  readonly codes: readonly string[]
}

interface LayerRule {
  readonly layer: number
  readonly role: BillingRuleLayerRole
  readonly ruleSet: BillingRuleSet
  readonly rule: BillingRule
}

/** Lints one rule set as the base layer of a composition. */
export function lintBillingRuleSet(ruleSet: unknown, options: { readonly catalog?: readonly BillingRuleLintCatalogCode[] } = {}): BillingRuleLintReport {
  return lintBillingRuleComposition({ layers: [{ role: 'base', ruleSet }], ...(options.catalog === undefined ? {} : { catalog: options.catalog }) })
}

/** Lints a layered composition; a layer the decoder refuses is reported and left out of every other check. */
export function lintBillingRuleComposition(input: BillingRuleCompositionInput): BillingRuleLintReport {
  const findings: BillingRuleLintFinding[] = []
  const report = (code: BillingRuleLintCode, refs: readonly LayerRule[] | readonly BillingRuleLintRuleRef[], details: BillingRuleLintFinding['details']) => {
    const rules = refs.map((ref): BillingRuleLintRuleRef => ('rule' in ref && typeof ref.rule === 'object' ? { layer: ref.layer, ruleSet: (ref as LayerRule).ruleSet.id, rule: (ref as LayerRule).rule.id } : (ref as BillingRuleLintRuleRef)))
    findings.push({ code, severity: SEVERITY[code], rules: [...rules].sort(compareRefs), details })
  }
  const rules: LayerRule[] = []
  for (const [layer, entry] of input.layers.entries()) {
    let ruleSet: BillingRuleSet
    try {
      ruleSet = decodeBillingRuleSet(entry.ruleSet)
    } catch (error) {
      if (!(error instanceof BillingInputError)) throw error
      report('RULE_SET_INVALID', [], { layer, message: error.message })
      continue
    }
    const bound = ruleSet.appliesTo?.contracts !== undefined ? 'contract' : ruleSet.appliesTo?.catalogEditions !== undefined ? 'overlay' : 'base'
    if (bound !== entry.role) report('LAYER_BINDING_INVALID', [{ layer, ruleSet: ruleSet.id }], { role: entry.role, bound })
    for (const rule of ruleSet.rules) if (isGenericRuleClass(rule.class)) rules.push({ layer, role: entry.role, ruleSet, rule })
  }
  // Every check walks the rules in this order, so the findings do not depend on the input order.
  rules.sort((left, right) => compareRefs(refOf(left), refOf(right)))
  if (input.catalog !== undefined) lintSelectors(rules, input.catalog, report)
  lintCodeLists(rules, report)
  lintSelfExclusions(rules, report)
  lintCompanionContradictions(rules, report)
  lintPairs(rules, report)
  lintCodedPredicates(rules, report)
  lintDominance(rules, report)
  lintEnrollmentFacts(rules, report)
  const sorted = findings.sort((left, right) => compareText(left.code, right.code) || compareRefLists(left.rules, right.rules) || compareText(canonicalizeJson(left.details), canonicalizeJson(right.details)))
  return { ok: !sorted.some((finding) => finding.severity === 'error'), findings: sorted }
}

type Report = (code: BillingRuleLintCode, refs: readonly LayerRule[] | readonly BillingRuleLintRuleRef[], details: BillingRuleLintFinding['details']) => void

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function compareRefs(left: BillingRuleLintRuleRef, right: BillingRuleLintRuleRef): number {
  return left.layer - right.layer || compareText(left.ruleSet, right.ruleSet) || compareText(left.rule ?? '', right.rule ?? '')
}

function compareRefLists(left: readonly BillingRuleLintRuleRef[], right: readonly BillingRuleLintRuleRef[]): number {
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    const order = compareRefs(left[index]!, right[index]!)
    if (order !== 0) return order
  }
  return left.length - right.length
}

const SELECTOR_PARAMETERS = ['selector', 'excluded', 'required', 'permitted'] as const

function selectorOf(rule: BillingRule, key: string): Selector | undefined {
  return rule.parameters[key] as Selector | undefined
}

function isEveryCode(selector: Selector): boolean {
  return selector.codes.length === 1 && selector.codes[0] === '*'
}

/** Two systems may name the same line when either is unstated or both are equal. */
function systemsMeet(left: string | undefined, right: string | undefined): boolean {
  return left === undefined || right === undefined || left === right
}

/** Whether the selector selects a line of `code` in `system` (unstated: any system). */
function covers(selector: Selector, system: string | undefined, code: string): boolean {
  return systemsMeet(selector.system, system) && (isEveryCode(selector) || selector.codes.includes(code))
}

/** The codes both selectors can select (`*` for every code), in the order of the left selector. */
function sharedCodes(left: Selector, right: Selector): readonly string[] {
  if (!systemsMeet(left.system, right.system)) return []
  if (isEveryCode(left) && isEveryCode(right)) return ['*']
  if (isEveryCode(left)) return [...new Set(right.codes)]
  return [...new Set(left.codes)].filter((code) => isEveryCode(right) || right.codes.includes(code))
}

/** Whether every line the inner selector selects is one the outer selector selects. */
function within(inner: Selector, outer: Selector): boolean {
  return (outer.system === undefined || outer.system === inner.system) && (isEveryCode(outer) || (!isEveryCode(inner) && inner.codes.every((code) => outer.codes.includes(code))))
}

function scopeOf(rule: BillingRule): BillingCountingScope | undefined {
  return rule.parameters.countingScope as BillingCountingScope | undefined
}

/** Whether every pair of lines the inner scope puts together is one the outer scope puts together too. */
function scopeWithin(inner: BillingCountingScope | undefined, outer: BillingCountingScope | undefined): boolean {
  if (outer === undefined) return true
  if (inner === undefined) return false
  return inner.window === outer.window && inner.subject === outer.subject && (outer.site === undefined || outer.site === inner.site)
}

/** A rule no exception or modifier can lift: it holds for every line it selects. */
function unconditional(rule: BillingRule): boolean {
  return rule.parameters.exceptWhen === undefined && rule.parameters.modifierExceptions === undefined
}

function periodsOverlap(left: BillingRule, right: BillingRule): boolean {
  return (left.effectiveEnd === undefined || right.effectiveStart === undefined || right.effectiveStart <= left.effectiveEnd)
    && (right.effectiveEnd === undefined || left.effectiveStart === undefined || left.effectiveStart <= right.effectiveEnd)
}

/** Whether the outer rule holds on every date the inner rule holds. */
function periodWithin(inner: BillingRule, outer: BillingRule): boolean {
  return (outer.effectiveStart === undefined || (inner.effectiveStart !== undefined && outer.effectiveStart <= inner.effectiveStart))
    && (outer.effectiveEnd === undefined || (inner.effectiveEnd !== undefined && inner.effectiveEnd <= outer.effectiveEnd))
}

/** Dead selectors: a system or a literal code that no catalog coding carries. */
function lintSelectors(rules: readonly LayerRule[], catalog: readonly BillingRuleLintCatalogCode[], report: Report): void {
  const systems = new Set(catalog.map((item) => item.system))
  const codings = new Set(catalog.map((item) => `${item.system}|${item.code}`))
  const codes = new Set(catalog.map((item) => item.code))
  for (const entry of rules) {
    for (const parameter of SELECTOR_PARAMETERS) {
      const selector = selectorOf(entry.rule, parameter)
      if (selector === undefined) continue
      if (selector.system !== undefined && !systems.has(selector.system)) {
        report('SELECTOR_SYSTEM_UNKNOWN', [entry], { parameter, system: selector.system })
        continue
      }
      if (isEveryCode(selector)) continue
      for (const code of new Set(selector.codes)) {
        const known = selector.system === undefined ? codes.has(code) : codings.has(`${selector.system}|${code}`)
        if (!known) report('SELECTOR_CODE_UNKNOWN', [entry], { parameter, ...(selector.system === undefined ? {} : { system: selector.system }), code })
      }
    }
  }
}

/**
 * Contract code lists that permit nothing: one whose `permitted` system differs from its selector's, so
 * every selected line is refused, and two lists bound to a shared Contract that select common lines but
 * permit no common code, so every such line is refused by one of them.
 */
function lintCodeLists(rules: readonly LayerRule[], report: Report): void {
  const lists: LayerRule[] = []
  for (const entry of rules.filter((item) => item.rule.class === 'contract-code-list')) {
    const selector = selectorOf(entry.rule, 'selector')!
    const permitted = selectorOf(entry.rule, 'permitted')!
    if (selector.system !== undefined && permitted.system !== undefined && selector.system !== permitted.system) {
      report('CONTRACT_CODE_LIST_BINDING_INVALID', [entry], { problem: 'system-mismatch', selectorSystem: selector.system, permittedSystem: permitted.system })
    } else {
      lists.push(entry)
    }
  }
  forEachPair(lists, (left, right) => {
    const contracts = new Set(left.ruleSet.appliesTo?.contracts ?? [])
    if (!(right.ruleSet.appliesTo?.contracts ?? []).some((item) => contracts.has(item))) return
    if (!periodsOverlap(left.rule, right.rule) || sharedCodes(selectorOf(left.rule, 'selector')!, selectorOf(right.rule, 'selector')!).length === 0) return
    if (sharedCodes(selectorOf(left.rule, 'permitted')!, selectorOf(right.rule, 'permitted')!).length === 0) report('CONTRACT_CODE_LIST_BINDING_INVALID', [left, right], { problem: 'empty-intersection' })
  })
}

/**
 * An `enrollment-required` rule whose enrollment fact its rule set does not declare: a host reads only
 * declared facts from FHIR, so the rule could only ever need review. The decoder already refuses a fact
 * declared in another form than `valueAs: 'enrollment'`.
 */
function lintEnrollmentFacts(rules: readonly LayerRule[], report: Report): void {
  for (const entry of rules.filter((item) => item.rule.class === 'enrollment-required')) {
    const fact = (entry.rule.parameters.enrollment as { fact: string }).fact
    if (!(entry.ruleSet.factSources ?? []).some((declaration) => declaration.fact === fact)) report('ENROLLMENT_FACT_UNDECLARED', [entry], { fact })
  }
}

/** A mutual exclusion that selects one of its own excluded codes: a line of that code always excludes itself. */
function lintSelfExclusions(rules: readonly LayerRule[], report: Report): void {
  for (const entry of rules.filter((item) => item.rule.class === 'mutual-exclusion')) {
    const selector = selectorOf(entry.rule, 'selector')!
    const excluded = selectorOf(entry.rule, 'excluded')!
    const codes = [...new Set(excluded.codes)].filter((code) => covers(selector, excluded.system, code))
    if (codes.length > 0) report('SELF_EXCLUSION', [entry], { codes: JSON.stringify(codes), wildcard: isEveryCode(selector) })
  }
}

/** Whether the rule holds on the date; `undefined` stands for a date before every effective start. */
function holdsOn(rule: BillingRule, date: string | undefined): boolean {
  if (date === undefined) return rule.effectiveStart === undefined
  return (rule.effectiveStart === undefined || rule.effectiveStart <= date) && (rule.effectiveEnd === undefined || date <= rule.effectiveEnd)
}

/**
 * A companion requirement that every admissible companion of some selected code breaks: on one date, for
 * each required code, a mutual exclusion forbids it beside the selected code (either code excluding the
 * other) within a scope that contains the companion's scope, so the selected code can never be billed on
 * that date. A wildcard selector is checked for every code the exclusions name. The dates checked are the
 * starts of the requirement and of its exclusions, where every set of rules that ever holds together does.
 */
function lintCompanionContradictions(rules: readonly LayerRule[], report: Report): void {
  const exclusions = rules.filter((item) => item.rule.class === 'mutual-exclusion' && unconditional(item.rule))
  for (const entry of rules.filter((item) => item.rule.class === 'companion-required' && unconditional(item.rule))) {
    const selector = selectorOf(entry.rule, 'selector')!
    const required = selectorOf(entry.rule, 'required')!
    const applicable = exclusions.filter((item) => periodsOverlap(item.rule, entry.rule) && scopeWithin(scopeOf(entry.rule), scopeOf(item.rule)))
    const candidates = isEveryCode(selector)
      ? applicable.flatMap((item) => ['selector', 'excluded'].flatMap((key) => {
        const named = selectorOf(item.rule, key)!
        return systemsMeet(named.system, selector.system) ? named.codes : []
      })).filter((code) => code !== '*')
      : selector.codes
    const dates = [entry.rule.effectiveStart, ...applicable.map((item) => item.rule.effectiveStart).filter((date) => date !== undefined && holdsOn(entry.rule, date))]
    for (const code of new Set(candidates)) {
      for (const date of new Set(dates)) {
        const forbidding = new Set<LayerRule>()
        const everyForbidden = [...new Set(required.codes)].every((companion) => {
          const found = applicable.find((item) => {
            if (!holdsOn(item.rule, date)) return false
            const excludes = selectorOf(item.rule, 'selector')!
            const excluded = selectorOf(item.rule, 'excluded')!
            return (covers(excludes, selector.system, code) && covers(excluded, required.system, companion)) || (covers(excludes, required.system, companion) && covers(excluded, selector.system, code))
          })
          if (found !== undefined) forbidding.add(found)
          return found !== undefined
        })
        if (everyForbidden) {
          report('MUTUAL_EXCLUSION_COMPANION_CONTRADICTION', [entry, ...forbidding], { code })
          break
        }
      }
    }
  }
}

function forEachPair(rules: readonly LayerRule[], visit: (left: LayerRule, right: LayerRule) => void): void {
  for (let left = 0; left < rules.length; left += 1) {
    for (let right = left + 1; right < rules.length; right += 1) visit(rules[left]!, rules[right]!)
  }
}

/** Pairwise checks of one class: multiplier bounds and thresholds, and patient-attribute predicates. */
function lintPairs(rules: readonly LayerRule[], report: Report): void {
  const multipliers = rules.filter((item) => item.rule.class === 'bounded-multiplier')
  forEachPair(multipliers, (left, right) => {
    if (!periodsOverlap(left.rule, right.rule)) return
    const shared = sharedCodes(selectorOf(left.rule, 'selector')!, selectorOf(right.rule, 'selector')!)
    if (shared.length === 0) return
    const thresholds = [left.rule.parameters.standardThreshold, right.rule.parameters.standardThreshold]
    if (thresholds.every((value) => value !== undefined) && thresholds[0] !== thresholds[1]) report('STANDARD_THRESHOLD_COLLISION', [left, right], { code: shared[0]!, thresholds: JSON.stringify(thresholds) })
    if (!unconditional(left.rule) || !unconditional(right.rule)) return
    const upper = (entry: LayerRule) => (entry.rule.parameters.maximum as number | undefined) ?? Number.POSITIVE_INFINITY
    const lower = (entry: LayerRule) => entry.rule.parameters.minimum as number
    if (upper(left) < lower(right) || upper(right) < lower(left)) report('BOUNDED_MULTIPLIER_CONTRADICTION', [left, right], { code: shared[0]! })
  })
  const attributes = rules.filter((item) => item.rule.class === 'patient-attribute-constraint' && unconditional(item.rule))
  forEachPair(attributes, (left, right) => {
    if (left.rule.parameters.attribute !== right.rule.parameters.attribute || !periodsOverlap(left.rule, right.rule)) return
    const shared = sharedCodes(selectorOf(left.rule, 'selector')!, selectorOf(right.rule, 'selector')!)
    if (shared.length === 0) return
    type Predicate = { valueIn?: readonly unknown[]; minimum?: number; maximum?: number; unit?: string }
    const one = left.rule.parameters.predicate as Predicate
    const two = right.rule.parameters.predicate as Predicate
    let contradictory = false
    // Value lists never contradict: a list-valued fact can hold a member of each. Bounds read one quantity.
    if (one.valueIn === undefined && two.valueIn === undefined && one.unit === two.unit) {
      const lowest = Math.max(one.minimum ?? Number.NEGATIVE_INFINITY, two.minimum ?? Number.NEGATIVE_INFINITY)
      const highest = Math.min(one.maximum ?? Number.POSITIVE_INFINITY, two.maximum ?? Number.POSITIVE_INFINITY)
      contradictory = lowest > highest
    }
    if (contradictory) report('PATIENT_ATTRIBUTE_CONTRADICTION', [left, right], { attribute: String(left.rule.parameters.attribute), code: shared[0]! })
  })
}

interface CodedPredicate {
  readonly fact: string
  readonly system?: string
  readonly polarity: 'include' | 'exclude'
  readonly scope?: 'line' | 'account'
  readonly valueIn: readonly (string | { readonly code: string; readonly match?: 'prefix'; readonly qualifiers?: Readonly<Record<string, readonly unknown[]>> })[]
}

const CODED_PREDICATE_PARAMETER: Readonly<Record<string, string>> = { 'procedure-finding-requirement': 'procedure', 'diagnosis-requirement': 'diagnosis' }

function predicateOf(entry: LayerRule): CodedPredicate {
  return entry.rule.parameters[CODED_PREDICATE_PARAMETER[entry.rule.class]!] as CodedPredicate
}

type CodedMember = CodedPredicate['valueIn'][number]

type QualifierValues = Readonly<Record<string, unknown>>

function memberQualifiers(member: CodedMember): Readonly<Record<string, readonly unknown[]>> {
  return typeof member === 'string' ? {} : member.qualifiers ?? {}
}

/**
 * Every qualifier combination an entry that fully meets the member can carry: one value per qualifier
 * the member names. A member without qualifiers has the one empty combination.
 */
function qualifierCombinations(member: CodedMember): readonly QualifierValues[] {
  return Object.entries(memberQualifiers(member)).reduce<QualifierValues[]>(
    (combinations, [name, values]) => combinations.flatMap((combination) => [...new Set(values)].map((value) => ({ ...combination, [name]: value }))),
    [{}],
  )
}

/**
 * Whether the forbidding member meets every entry that meets the admitted member with the given
 * qualifier combination: the admitted code lies within the forbidding member (an exact code equal to it
 * or starting with its prefix, a prefix starting with its prefix), and each qualifier the forbidding
 * member names is pinned by the combination to a value it lists.
 */
function memberForbids(forbidding: CodedMember, admitted: CodedMember, combination: QualifierValues): boolean {
  const code = typeof admitted === 'string' ? admitted : admitted.code
  const prefix = typeof admitted !== 'string' && admitted.match === 'prefix'
  const forbiddenCode = typeof forbidding === 'string' ? forbidding : forbidding.code
  const within = typeof forbidding !== 'string' && forbidding.match === 'prefix' ? code.startsWith(forbiddenCode) : !prefix && code === forbiddenCode
  return within && Object.entries(memberQualifiers(forbidding)).every(([name, values]) => Object.hasOwn(combination, name) && values.some((listed) => Object.is(combination[name], listed)))
}

/** Whether the selector selects a line of `code` in `system`, where an unstated line system is one no selector names. */
function selectsLine(selector: Selector, system: string | undefined, code: string): boolean {
  return (selector.system === undefined || selector.system === system) && (isEveryCode(selector) || selector.codes.includes(code))
}

/**
 * A procedure or diagnosis requirement that the exclusions of the same class always break together: on
 * one line and one date, exclusions that read the same fact in the same scope, in every system or in the
 * requirement's own, and that no exception or modifier can lift, forbid every admissible member of the
 * requirement, in each qualifier combination it admits, between them, so no documented entry satisfies the requirement without breaking one of
 * them (cognovis/fhir-billing-core#56). The lines checked are each code both selectors name, in the
 * requirement's selector system or, when it names none, in each system an exclusion names and in a
 * system none names; the dates checked are the starts of the requirement and of its exclusions.
 */
function lintCodedPredicates(rules: readonly LayerRule[], report: Report): void {
  const coded = rules.filter((item) => Object.hasOwn(CODED_PREDICATE_PARAMETER, item.rule.class) && unconditional(item.rule))
  const exclusions = coded.filter((item) => predicateOf(item).polarity === 'exclude')
  for (const include of coded.filter((item) => predicateOf(item).polarity === 'include')) {
    const required = predicateOf(include)
    const selector = selectorOf(include.rule, 'selector')!
    const applicable = exclusions.filter((exclude) => {
      const forbidden = predicateOf(exclude)
      // An exclusion of one system forbids nothing a requirement of any system admits in another.
      return exclude.rule.class === include.rule.class && forbidden.fact === required.fact && (forbidden.scope ?? 'line') === (required.scope ?? 'line')
        && (forbidden.system === undefined || forbidden.system === required.system) && periodsOverlap(include.rule, exclude.rule)
    })
    if (applicable.length === 0) continue
    const codes = new Set(applicable.flatMap((item) => sharedCodes(selector, selectorOf(item.rule, 'selector')!)))
    const systems = selector.system !== undefined ? [selector.system] : [...new Set([undefined, ...applicable.map((item) => selectorOf(item.rule, 'selector')!.system)])]
    const dates = new Set([include.rule.effectiveStart, ...applicable.map((item) => item.rule.effectiveStart).filter((date) => date !== undefined && holdsOn(include.rule, date))])
    const found = [...codes].flatMap((code) => systems.flatMap((system) => [...dates].map((date) => {
      const active = applicable.filter((item) => holdsOn(item.rule, date) && selectsLine(selectorOf(item.rule, 'selector')!, system, code))
      const forbidding = new Set<LayerRule>()
      // Each qualifier combination of each admissible member needs a forbidding exclusion; different
      // exclusions may forbid different combinations of one member.
      const everyForbidden = required.valueIn.every((member) => qualifierCombinations(member).every((combination) => {
        const by = active.find((item) => predicateOf(item).valueIn.some((forbidden) => memberForbids(forbidden, member, combination)))
        if (by !== undefined) forbidding.add(by)
        return by !== undefined
      }))
      return everyForbidden ? { code, forbidding } : undefined
    }))).find((entry) => entry !== undefined)
    if (found !== undefined) report('CODED_PREDICATE_CONTRADICTION', [include, ...found.forbidding], { class: include.rule.class, fact: required.fact, code: found.code })
  }
}

function refOf(entry: LayerRule): BillingRuleLintRuleRef {
  return { layer: entry.layer, ruleSet: entry.ruleSet.id, rule: entry.rule.id }
}

/** The shared gates of a rule other than its counting scope; dominance needs them equal. */
function gates(rule: BillingRule): string {
  return canonicalizeJson({ requiredFacts: rule.requiredFacts, exceptWhen: rule.parameters.exceptWhen, modifierExceptions: rule.parameters.modifierExceptions })
}

/**
 * Whether the base rule fires on every line, on every date and with at least the effect with which the
 * layered rule fires, so the layered rule can never change a decision.
 */
function dominates(baseRule: BillingRule, layered: BillingRule): boolean {
  if (baseRule.class !== layered.class || gates(baseRule) !== gates(layered) || !periodWithin(layered, baseRule)) return false
  if (baseRule.effect !== 'reject' && layered.effect === 'reject') return false
  const outer = baseRule.parameters
  const inner = layered.parameters
  if (canonicalizeJson(outer) === canonicalizeJson(inner)) return true
  const selectorWithin = within(inner.selector as Selector, outer.selector as Selector)
  switch (layered.class) {
    case 'quantity-limit':
      return selectorWithin && canonicalizeJson(inner.countingScope ?? null) === canonicalizeJson(outer.countingScope ?? null) && (inner.maximum as number) >= (outer.maximum as number)
    case 'mutual-exclusion':
      return selectorWithin && within(inner.excluded as Selector, outer.excluded as Selector) && scopeWithin(scopeOf(layered), scopeOf(baseRule))
    case 'companion-required':
      return selectorWithin && within(outer.required as Selector, inner.required as Selector) && scopeWithin(scopeOf(baseRule), scopeOf(layered))
    case 'bounded-multiplier': {
      if (inner.standardThreshold !== undefined) return false
      const innerUpper = (inner.maximum as number | undefined) ?? Number.POSITIVE_INFINITY
      const outerUpper = (outer.maximum as number | undefined) ?? Number.POSITIVE_INFINITY
      return selectorWithin && (inner.minimum as number) <= (outer.minimum as number) && innerUpper >= outerUpper
    }
    default:
      return false
  }
}

/** An overlay or contract rule that a base rule outdoes; the first such base rule is named. */
function lintDominance(rules: readonly LayerRule[], report: Report): void {
  const bases = rules.filter((item) => item.role === 'base')
  for (const entry of rules.filter((item) => item.role !== 'base')) {
    const dominating = bases.find((item) => dominates(item.rule, entry.rule))
    if (dominating !== undefined) report('OVERLAY_RULE_DOMINATED', [dominating, entry], { class: entry.rule.class })
  }
}
