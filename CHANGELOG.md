# Changelog

All notable changes to this project will be documented in this file.

## [0.50.0] - 2026-12-18

### Added

- The fact-source origin `authorization-contract` with `valueAs:
  'authorization-grant'` states, per line, whether the billing performer holds
  an authorization recorded in a FHIR Contract that covers the line's service.
  The declaration names the membership List by identifier (`membershipList`),
  the `Contract.type` coding of the instrument (`instrument`), a restricted path
  ending in `coding('<system>')` to the Contract's scope codings and a
  `scopeMapping` (an `edition`, the billed `system` and each literal billed
  `code` with its non-empty qualifying `scopes`), all covered by the rule-set
  digest. `BillingAuthorizationScopeMapping` documents the host projection: the
  billing performer on the service date, the service organisation and site from
  the line's Encounter, a known removal from the membership List as `false` and
  an incomplete membership read, an unmapped code or an unknown system as
  `source-unavailable` (cognovis/fhir-billing-core#62).
- `CompiledRuleSet.authorizationGrants` lists the rule set's authorization-grant
  facts with the billed system and codes of their scope mappings. A line-scoped
  rule reads such a fact as its grant fact from the line alone: a
  line whose coding the mapping does not name reads it as `source-unavailable`
  whatever it states, a line that states none as `not-supplied`, and a value
  that is not one boolean as `source-unavailable`. It never takes a case value
  (cognovis/fhir-billing-core#62).

### Changed

- The decoder and the rule-set JSON Schema refuse an authorization-grant
  declaration with `absent`, `perBilledCode` or `groupPath`, without one of its
  three members, with a mapping code `*` or an empty scope set, and the three
  members on any other form. Only the decoder refuses a billed code mapped
  twice, a `prior-authorization-required` rule whose grant fact is declared this
  way with a `grant.valueIn` other than `[true]`, and any other read of such a
  fact: in `requiredFacts`, `exceptWhen`, `agreementOverride`, `scopeAxes`, an
  evidence source or another class fact. Existing rule sets keep their semantics and digests; an evaluator
  before 0.50.0 refuses the unknown origin and fails closed.

## [0.49.0] - 2026-12-16

### Added

- The rule class `enrollment-required` allows its codes only while the patient
  has an `active` EpisodeOfCare entry that names one of `enrollment.programs`
  and, with `enrollment.organization`, the billing practice or site as its
  managing organization. It reads `enrollment.fact` and the organization fact
  on the line, else on the case. No such entry, an empty list or
  `known-absent` blocks with `ENROLLMENT_REQUIRED`. A missing, `not-supplied`
  or `source-unavailable` fact, a non-list value, an unreadable or unknown
  entry member with no enrolling entry beside it, or an unreadable organization
  fact is `ENROLLMENT_INDETERMINATE`, never allowed, whatever `requiredFacts`
  says (cognovis/fhir-billing-core#60).
- The fact-source origin `episode-of-care` with `valueAs: 'enrollment'`: one
  `BillingEnrollment` entry (`status`, `programs`, `managingOrganization`) per
  EpisodeOfCare of the Account's patient whose period covers the service date.
  Its path is `type.coding('<system>')`, or starts at an `extension('<url>')`
  and ends in `coding('<system>')`; it refuses `absent`, and either member requires the
  other (cognovis/fhir-billing-core#60).
- The composition linter warns with `ENROLLMENT_FACT_UNDECLARED` when an
  enrollment rule reads a fact its rule set does not declare
  (cognovis/fhir-billing-core#60).

### Changed

- The rule-set JSON Schema gains `$defs/ruleClassParameters/enrollment-required`,
  which refuses `countingScope` and requires `mustUnderstand: true`. The decoder
  refuses an enrollment fact declared in another form than `valueAs:
  'enrollment'`, and an organization fact declared in a form that yields no
  strings (`boolean-present`, `group-member`, `enrollment` or
  `perBilledCode`). An evaluator before 0.49.0 refuses the class as an
  unsupported must-understand rule and fails closed.

## [0.48.0] - 2026-12-16

### Added

- The rule class `practitioner-volume-quota` caps one practitioner role's
  volume of a code group in one calendar quarter, counted across patients,
  such as a statutory seat's examinations. It reads a quota snapshot
  (`BillingPractitionerQuotaSnapshot`: `quarter`, `practitioner`, `site`,
  `limit`, `billedCount`, `pendingCount`, optional `baselineCount` with its
  in-quarter cutoff `baselineAsOf`) from the line's fact named by
  `quota.fact`, else the case fact. Lines of one quota are blocked with
  `PRACTITIONER_QUOTA_EXCEEDED` when `used` plus their quantity exceeds
  `limit`. A missing, malformed or incomplete snapshot, or two lines of one
  quota stating different snapshots, is `PRACTITIONER_QUOTA_UNAVAILABLE` with
  `details.field`, never allowed; `known-absent` states that no quota applies
  (cognovis/fhir-billing-core#58).
- `PRACTITIONER_QUOTA_CAPACITY` is an advisory on every result with a decided
  quota, whatever the outcome: `quarter`, `practitioner`, `site`, `limit`,
  `used`, `remaining` (`max(0, limit - used)`) and `candidateQuantity`
  (cognovis/fhir-billing-core#58).

### Changed

- The rule-set JSON Schema gains `$defs/ruleClassParameters/practitioner-volume-quota`,
  which refuses `countingScope`. An evaluator before 0.48.0 refuses the class as
  an unsupported must-understand rule and fails closed.

## [0.47.0] - 2026-12-15

### Added

- A `diagnosis-requirement` rule may read its diagnosis fact at
  `diagnosis.scope: 'account'`: on the case facts alone, so a line value can
  neither narrow nor widen the set. The new native fact `account.diagnoses`
  names every diagnosis of the billing case (the Account) across its
  Encounters; a producer that cannot prove that set complete leaves it
  `source-unavailable`, and the rule is `DIAGNOSIS_INDETERMINATE` for both
  polarities. Without `scope`, the rule reads the line's value first, as
  before (cognovis/fhir-billing-core#56).
- A `diagnosis` or `procedure` `valueIn` member may carry `match: 'prefix'`:
  it admits every documented code that starts with its code, the category
  itself included, such as `M54` for M54.1 and M54.16. The decoder refuses a
  member that lies within a prefix member, so members stay disjoint. An
  `add-one-of` resolution names a prefix member with `match: 'prefix'`
  (`BillingResolutionCode.match`, `BillingCodedMember`)
  (cognovis/fhir-billing-core#56).
- `BILLING_ILLNESS_CASE_WINDOW` (`illness-case`) names the counting window of
  an illness case such as the EBM Krankheitsfall: the evaluated calendar
  quarter and the three before it. The host supplies it as an ordinary
  counting window; without it a rule scoped to it is
  `COUNTING_SCOPE_UNAVAILABLE` (cognovis/fhir-billing-core#56).
- The composition linter reports `CODED_PREDICATE_CONTRADICTION` (error): an
  `include` rule of one coded class and the `exclude` rules on the same fact
  and scope that together, on one line and date, forbid every code the
  requirement admits, qualified members included
  (cognovis/fhir-billing-core#56).

### Changed

- The rule-set JSON Schema gains `$defs/diagnosisPredicate` (with `scope`) and
  `$defs/codedMembers` (with `match`), lists `account.diagnoses` among the
  native facts a fact source may not declare, and names the decoder-only
  constraint `disjoint-prefix-members`. An evaluator before 0.47.0 refuses
  `scope` and `match` and fails closed; a rule set without them keeps its
  digest.

## [0.46.0] - 2026-12-11

### Added

- `BILLING_FACT_SOURCE_ORIGINS`, the decoder and the JSON Schema accept the
  fact-source origin `charge-item`: the line's own ChargeItem, so a rule set
  can declare a line fact such as the site in `ChargeItem.bodysite` and ship
  its code system without Core naming one. The group-member form stays bound
  to `performer-role` (cognovis/fhir-billing-core#53).

### Changed

- A site-scoped rule reads its `requiredFacts` and `exceptWhen` per selected
  line when a selected line states one of those facts: the line's value takes
  the place of the case fact, an exempt line is not counted, and a line whose
  gate fact cannot be read gets the gate finding on that line yet still counts
  on its site. Before, the gates were read once on the case facts, so one
  tooth's exception could exempt another tooth. A case whose lines state no
  gate fact evaluates as before (cognovis/fhir-billing-core#53).

### Fixed

- The release workflow keeps GitHub's latest release in place: it marks the
  previous latest release explicitly, creates the new release before uploading
  its assets, logs the previous latest tag and checks it again after 30
  seconds (cognovis/fhir-billing-core#40).

## [0.45.1] - 2026-12-11

### Fixed

- The per-version npm dist-tag ends in the version with underscores
  (`fbc-47-billing-0_45_1`). Forgejo's npm registry refuses a dist-tag that its
  version parser reads as a version, and it read `fbc-45-billing-0-45-0` as
  version 45. So the 0.45.0 release published only
  `@cognovis/fhir-billing-types@0.45.0`, without a dist-tag. 0.45.1 carries the
  0.45.0 content for all three packages; use 0.45.1, not 0.45.0
  (cognovis/fhir-billing-core#47).

## [0.45.0] - 2026-12-11

### Added

- A counting scope may divide its window by a sub-subject site:
  `countingScope.site` names the line fact that states the sites a line is
  performed on (such as a tooth, a jaw or a quadrant), one non-empty string or
  a non-empty list of unique non-empty strings, plain or in a `known`
  billing-fact envelope. `quantity-limit`, `mutual-exclusion`,
  `companion-required` and `quota-degression` (`BILLING_SITE_SCOPED_CLASSES`)
  take it and then count and compare only lines sharing a site; every other
  class, the decoder and the JSON Schema refuse it. A finding on a line names
  its site in `details.site`. A selected, excluded or required line without a
  readable site makes the rule `COUNTING_SCOPE_UNAVAILABLE` (`needs-review`)
  for that line and decides nothing else. The rule's gates and a quota's
  `scopeAxes` are read first, so a rule that does not apply asks for no site
  (cognovis/fhir-billing-core#45).
- `@cognovis/fhir-billing-rules` exports the IO-free composition linter
  `lintBillingRuleComposition` and `lintBillingRuleSet`. It decodes each layer
  of a base, overlay and contract composition strictly and reports typed,
  deterministically ordered findings (`BILLING_RULE_LINT_CODES`): unreadable
  or misbound layers, contract code lists that permit nothing, dead selector
  systems and codes against an optional catalog, `mutual-exclusion` versus
  `companion-required` contradictions on one date (site-scope aware), disjoint
  `bounded-multiplier` and `patient-attribute-constraint` bounds, self-excluding
  `mutual-exclusion` rules (including `"*"` selectors), overlay or contract
  rules a base rule dominates, and different `standardThreshold` values for one
  code (cognovis/fhir-billing-core#45).

### Consumer effect

- Additive: payload schema 2, rule semantic major 4 and every existing digest
  are unchanged, and a rule set without `site` evaluates exactly as on 0.44.0.
- A 0.44.0 or older evaluator accepts a site-scoped rule and ignores `site`,
  counting the whole window: it rejects more than intended for exclusions and
  limits, and can accept a companion billed on another site. A rule set that
  uses `site` needs engine 0.45.0 or later.
- `engineVersion` changes from `'0.44.0'` to `'0.45.0'`.

## [0.44.0] - 2026-11-23

### Added

- A `contract-participation` rule can require participation in any one of
  several contracts: it takes exactly one of `contract` (unchanged) and
  `contracts`, a non-empty array of unique non-empty strings. A `contracts`
  rule passes a case whose contracts include any listed entry; otherwise
  each selected line gets `CONTRACT_PARTICIPATION_REQUIRED` with
  `details.contracts`, the entries as a JSON array string in configured
  order (for example `["urn:a","urn:b"]`; `details` admits only scalar
  values). The rules package refuses a rule with both, neither, an empty
  array, a duplicate, a non-string, an empty or a missing (sparse) entry
  with a `BillingInputError` naming the rule; the JSON Schema states the
  same with `oneOf`. The types package exports
  `BillingContractParticipationParameters`. A `contract` rule decides,
  reports and digests exactly as on 0.43.0. `BILLING_RULE_CLASS_DEFINITIONS`
  now lists only `selector` as always required for the class
  (cognovis/fhir-billing-core#37).

### Fixed

- `BILLING_CORE_VERSION`, which results and conformance records report as
  `engineVersion`, had stayed at 0.42.0 since that release; it is now the
  release version, 0.44.0, and a test keeps it equal to `VERSION`.

### Consumer effect

- Additive for rule sets. A 0.43.0 or older decoder refuses a `contracts`
  rule (`contract must be non-empty`) and so fails closed. A rule that
  carried an undocumented `contracts` member beside `contract` (accepted
  and ignored before, since the class keeps unknown parameters) is now
  refused at compile time, as the work order requires.
- `engineVersion` and the type `typeof BILLING_CORE_VERSION` change from
  `'0.42.0'` to `'0.44.0'`; a consumer that compares records by
  `engineVersion` sees the new value.

## [0.43.0] - 2026-11-10

### Changed

- `resolveCatalogUnitPrices` prices a line at 0.00 when the catalog table
  publishes 0.00 for its code, instead of refusing the evaluation. A code
  without a table entry still fails closed, and a `unitPriceUnknown` entry
  still leaves the line unknown. ADR-004 no longer forbids a zero amount
  (cognovis/fhir-billing-core#33).

## [0.42.4] - 2026-11-06

### Added

- Ship a README in the `@cognovis/fhir-billing-types`, `-rules` and `-engine`
  tarballs with the anonymous install, entry points, a runnable example and the
  license. The packed portability check runs each example in Node and Bun.

## [0.42.3] - 2026-11-06

### Fixed

- Prepare the neutral-header release with a DCO-signed release commit and
  consistent publication metadata. Preserve the unsuccessful 0.42.1 and
  0.42.2 release tags unchanged.

## [0.42.2] - 2026-11-06

### Fixed

- Prepare the neutral-header release with matching per-version publication
  metadata. The unsuccessful 0.42.1 release tag is preserved unchanged.

## [0.42.1] - 2026-11-06

### Changed

- Render the guide header with a plain-text cognovis home link instead of the
  gematik logo. Retain the pinned rendering template, its Apache-2.0 licence
  and gematik copyright attribution.

## [0.42.0] - 2026-11-06

### Added

- **cognovis/fhir-billing-core#16**: a draft 2020-12 JSON Schema for `BillingRuleSet` files and the rule-set Library payload (`$defs/libraryPayload`), `$id` `https://fhir.cognovis.de/billing-core/schema/billing-rules/v2` (`BILLING_RULE_PAYLOAD_SCHEMA_URI`). Each of the 16 known rule classes has its own `parameters` schema selected by `class`; `factSources` and `appliesTo` are covered; a rule of an unknown class is accepted with any `parameters` object, as the decoder accepts it (the engine then refuses it when `mustUnderstand` is true). Constraints the schema cannot express (unique ids, period order and the like) are listed in `$defs/decoderOnly`.
- The schema ships in `@cognovis/fhir-billing-rules` as the export `@cognovis/fhir-billing-rules/schema/billing-rule-set.schema.json` and as the release asset `billing-rule-set.schema.json`; the release workflow takes the asset from the packed rules archive and verifies its sha256 before attaching it.
- `decodeBillingRuleSet` accepts a non-blank `$schema` string in a bare rule-set file and drops it; it is never part of the payload digest. A rule-set Library payload carrying `$schema` is still refused.
- `tests/rule-set-schema.test.ts` judges a shared fixture set (one valid fixture per class and one per decoder rejection reason) with the schema and the decoder and requires identical verdicts. The README section "Rule classes" is generated from the schema by `scripts/rule-class-reference.mjs` and checked in `npm test`.
- `fhir-billing-check` accepts a file with `$schema` once its SDK in `cognovis/chp` runs on `@cognovis/fhir-billing-rules` 0.42.0 or later. Published under the fresh `fbc-16-billing-0-42-0` npm tag.

## [0.41.1] - 2026-11-06

### Removed

- **cognovis/fhir-billing-core#212**: `@cognovis/fhir-billing-types`, `-rules` and `-engine` no longer declare the optional peer dependency on `@cognovis/fhir-sdk`. They declare no dependency of any kind on a cognovis SDK; `npm run check:engine-manifests` (`scripts/engine-manifest-guard.mjs`) enforces it in CI and before packing in the release workflow. The engine API and behaviour are those of 0.41.0.
- The billing SDK (`packages/sdk`, `@cognovis/fhir-billing-sdk`) is no longer in this repository. It is built and published from `cognovis/chp` (`fhir-foundation/packages/fhir-billing-sdk`) since 0.37.1. The SDK part of 0.41.0 (contract-bound edition selection) is ported there by cognovis/chp#2048.
- Published under the fresh `fbc-212-billing-0-41-1` npm tag.

### Added

- `CONTRIBUTING.md`: DCO sign-off, cognovis GmbH as owner, maintainer and licensor; the README states the Apache-2.0 license.

## [0.41.0] - 2026-11-05

### Added

- **cognovis/fhir-billing-core#127** (ADR-005): contract-bound catalog editions. A native edition's manifest can name the Contract canonicals whose own tariff it is in `contracts` (`url` or `url|version`, unique); `buildBillingLibrary` writes one `depends-on` related artifact per Contract, and `decodeBillingLibrary` refuses an edition whose `depends-on` links are not exactly its manifest's Contracts, including one bound by only one of the two. A bound edition is built from its whole inventory (`catalogDefinitions`, plus `ruleSet` and `configuredRules` for its Library members); any other member is refused. Each catalog definition entry of a bound edition carries the definition's billed coding in the new extension `BILLING_CATALOG_DEFINITION_CODING_EXTENSION` (`catalog-definition-coding`, in the IG). The member-set digest covers the sorted Contracts and each entry's coding as `{ scheme: 2, members, contracts }`, so the admission record binds the Contract assignment and the codings the edition holds; an unbound edition keeps its digest and needs no re-admission. `billingCatalogEditionDigest` takes the Contracts as an optional second argument.
- The SDK selects a contract-bound edition only for a case whose Applicable Contract it is bound to: for each billed coding, the bound editions that hold it (by an admitted entry coding or a found member definition) are its only candidates, otherwise the unbound editions are, as before. An edition bound to other Contracts is never a candidate, also not through an explicit `catalog`; such an edition and its admission record are evidence when it holds a billed coding. When several editions are in force, and for every edition an explicit `catalog` sets aside (outside the selector, or matching it but excluded by the Contract), every native edition an admission record of the tenant targets is digest-checked and must be bound by such a record before a result that relied on its members or Contracts is returned (one admission search per edition set aside, run at once and awaited after the selected editions are admitted); an edition no record of the tenant targets behaves as before, and an evaluation without a tenant that sets a native edition aside fails closed with `SNAPSHOT_UNAUTHORIZED`. An explicit `catalog` that selects another edition while an edition bound to the Applicable Contract holds a billed coding yields `SNAPSHOT_AMBIGUOUS`. Two overlapping in-force editions bound to the same Contract that hold the coding yield `SNAPSHOT_AMBIGUOUS`, also when one of them covers every billed coding; a versioned binding to a Contract without `version` yields `SNAPSHOT_INCOMPATIBLE` (`contract-version-missing`). `selection.contractBoundEditions` (`BillingContractBoundEditionSelection`) names the edition and binding of every line a bound edition evaluates. Every in-force candidate edition is now read in full before selection, also a single one.
- SDKs before 0.41.0 refuse a contract-bound edition; producers upgrade before they load one. Published under the fresh `fbc-127-billing-0-41-0` npm tag; `latest` and the GitHub latest release stay where they are.

## [0.40.0] - 2026-11-05

Delivers cognovis/fhir-billing-core#196 of the Billing Core 0.34 batch cognovis/fhir-billing-core#187: the remaining EBM case kinds.

### Added

- **cognovis/fhir-billing-core#196**: four counting pairs that span Accounts, built on the same case grouping as the Behandlungsfall of 0.39.0:
  - `quarter`/`patient-per-site-and-insurer` is the Betriebsstättenfall (EBM I 3.3). It groups by site (`ChargeItem.performingOrganization`) and insurer, whoever performed the line.
  - `quarter`/`patient-per-physician-number-and-insurer` is the Arztfall (EBM I 3.4). It groups by physician number and insurer, independent of the site. The physician number is the one identifier value of the line's single performing Practitioner in the systems the host passes in the new optional input `physicianNumber: { systems }`. A German host passes the LANR systems.
  - `quarter`/`patient-per-practice-physician-group-and-insurer` is the Arztgruppenfall (EBM I 3.5). It groups by KV-Arztpraxis, physician group and insurer. The physician group is the one `PractitionerRole.specialty` code, in the system of the new optional input `physicianGroup: { system }`, on the performer's in-force roles at the line's site. The SDK searches `PractitionerRole?practitioner=..&organization=..` for it. A German host writes the EBM Arztgruppe there.
  - `day`/`patient-per-practice` is the Behandlungstag (EBM I 3.8.5). It groups by KV-Arztpraxis and calendar day, whatever the insurer. The day is `ChargeItem.occurrence`; for in-vitro diagnostics the writer records the specimen-collection date there.

  Exported types: `BillingPhysicianNumber`, `BillingPhysicianGroup`. An unknown site, practice, physician number, physician group or insurer fails closed with `COUNTING_SCOPE_UNAVAILABLE`, exactly as for the Behandlungsfall. This also covers a line of another Account that cannot be ruled out and a line whose date cannot be placed in the window. Every Practitioner and role read is evidence. Existing pairs keep their meaning, including `day`/`patient`.
- **cognovis/fhir-billing-core#196**: the advisory reason `ACCOUNT_OWNER_PRACTICE_DIFFERS` with `details` `{ owner, ownerPractice, practice }`. It appears when a rule set uses a pair keyed by KV-Arztpraxis and the evaluated Account's owner belongs to another KV-Arztpraxis on a line's service date than the line's site. Like `CATALOG_PARTIAL` it accompanies an `allow` or a rule `block` and never changes the decision or the resolved KV-Arztpraxis. An owner whose practice is unknown or cannot be read gives none. The reason is added to the `billing-reason` CodeSystem and `BILLING_REASON_CODES`. Consumers that switch exhaustively on reason codes must handle it.

### Fixed

- Charge retirement now also searches the patient's billed lines without any occurrence, and keeps a neighbor line whose date names no month as a possible target-quarter line. A case companion, the Behandlungsfall included, is therefore never retired while such a dependent may share the case. Such a line on an Account the SDK cannot read makes the retirement `unavailable`.

Published under the fresh `fbc-196-billing-0-40-0` npm tag. `latest` and the GitHub latest release stay where they are.

## [0.39.0] - 2026-11-05

Delivers cognovis/fhir-billing-core#147 of the Billing Core 0.34 batch cognovis/fhir-billing-core#187 (counting scope: the Behandlungsfall).

### Added

- **cognovis/fhir-billing-core#147**: the counting pair `quarter`/`patient-per-practice-and-insurer`, the EBM Behandlungsfall (EBM I 3.1, BMV-Ä §21 para. 1): the lines of one patient at sites of one KV-Arztpraxis in one calendar quarter under one insurer count together across Accounts, so two Scheine of one case cannot each bill a once-per-case GOP. A line's site is only its `ChargeItem.performingOrganization`; its KV-Arztpraxis is the `organization` of the site's one in-force `OrganizationAffiliation` with a practice-membership code whose period contains the service date, never a BSNR or the Account owner. Core names no membership code: the host passes them in the new optional input `practiceMembership: { system, codes, otherCodes? }` (exported type `BillingPracticeMembership`); a German host on de.cognovis.fhir.praxis 0.101.12 passes the `organization-relationship` system with `kv-arztpraxis-membership` and `uebag-membership` as codes and `company-membership` as other code. The insurer is the payor of the Coverage each line's Account selects on its service date. No, several or an unknown-coded membership, a line without `performingOrganization`, or an unknown or incomparable insurer returns `unavailable` with `COUNTING_SCOPE_UNAVAILABLE`. `BillingSnapshotProfiles` gains the optional `organizationAffiliation` descriptor; without it or without `practiceMembership` every rule of the pair is `unavailable`. The SDK searches `OrganizationAffiliation?participating-organization={site}`, searches the patient's billed ChargeItems without any occurrence (`occurrence:missing=true`), and reads other Accounts and their Coverages only when a rule set uses the pair; a billed line of the patient whose service date names no month is uncertain in every case it may belong to; every such read is evidence and the search a receipt. Existing pairs, `treatment-case`/`patient` included, keep their meaning. Charge retirement does not resolve the pair: retiring the required companion of a dependent that may share the case is `unavailable` there.

## [0.38.0] - 2026-11-05

### Changed

- **cognovis/fhir-billing-core#131** (child of cognovis/fhir-billing-core#187): the native fact `patient.age` is the completed age on the line's service date in every unit an age bound uses, `[{ value, unit: 'a' }, { value, unit: 'mo' }, { value, unit: 'wk' }, { value, unit: 'd' }]`, instead of whole years alone. A month is completed on the day of a later month with the birth day's number, or on the first day of the next month when that month is shorter (born 31 January: 0 months on 28 February, 1 on 1 March); a week is 7 completed days; the birth date is day 0. A `patient-attribute-constraint` bound compares against the quantity in its own unit, inclusive on completed units, never against a conversion: 01715- and 01717-shaped month bounds and 01709-shaped day bounds are decided, and a 34-month-old (2 years) no longer passes a 26-month maximum. Year bounds keep their verdicts. A partial or missing birth date stays `source-unavailable` in every unit. The engine compares a quantity-list fact only member by unit: a bound in an unlisted unit, an invalid member or a repeated unit is `PATIENT_ATTRIBUTE_UNIT_UNAVAILABLE`; a single quantity is compared as before. Consumers that read `case.facts['patient.age']` or a line's `patient.age` as one `{ value, unit }` must read the list. An older engine reads the list as no quantity and fails closed. Published under the fresh `fbc-131-billing-0-38-0` npm tag; `latest` and the GitHub latest release stay where they are.

## [0.37.0] - 2026-11-03

### Removed

- **cognovis/fhir-billing-core#213**: the artifact cache's host persistence port. `createBillingArtifactCache` no longer accepts `persistence`, the SDK no longer exports `BillingArtifactPersistence` and `BillingArtifactPersistenceScope`, and the cache no longer has `flush()`. With the port goes its storage bound (cognovis/fhir-billing-core#160: 30 timer samples of 50 ms per storage call). The cache is held in process memory only; its entries, bounds, `clear()`, `forget()` and warm-up are unchanged. No consumer passes a persistence port: cognovis/chp removed its persistent layer in cognovis/chp#1803 after the bounded warm-up met 2 s (product owner decision on cognovis/chp#603). A host that still passes `persistence` from untyped code gets a memory-only cache. Published under the fresh `fbc-213-billing-0-37-0` npm tag; `latest` and the GitHub latest release stay where they are.

## [0.36.0] - 2026-11-03

### Added

- cognovis/fhir-billing-core#214 (ADR-004): one ChargeItemDefinition can
  state several guarded price alternatives and an optional unguarded
  publisher base in native `propertyGroup` entries (expression kind
  `billing-price-alternative`). Each line is priced at the one alternative
  whose guard its facts satisfy, or at the publisher base when none matches.
  An unknown guard fact, no match without a base, or an `unvalued` outcome
  leaves the unit price unknown, also on a line with an explicit price.
  More than one match returns `unavailable` with
  `PRICE_APPLICABILITY_UNAVAILABLE` and the new explanation key
  `catalog-price-alternative-ambiguous`; consumers with exhaustive
  explanation-key maps must handle it. `selection.priceAlternatives`
  (`BillingPriceAlternativeSelection`) names each line's outcome. A
  definition with one unguarded base, and ADR-003's guarded base, price as
  before. Earlier SDKs refuse alternatives as `SNAPSHOT_MALFORMED`.

### Changed

- The four npm units take `@cognovis/fhir-sdk` 0.23.3, the current latest, as
  their first peer floor and development dependency.

## [0.35.0] - 2026-10-30

### Added

- cognovis/chp#1577: `evaluateChargeRetirement` evaluates the Account after an
  exact stored ChargeItem retirement PUT. It binds the intended mutation,
  target version and all resource, search and catalog evidence through the
  conditional writer contract. A rejecting companion rule blocks when a
  remaining dependent line on the evaluated Account loses its required companion;
  removing an exclusion's cause can allow. Directed checks also protect neighbor
  dependents in the retired line's patient-day, patient-quarter and
  patient-quarter-per-physician windows, retaining original configured-rule
  editions and binding the extra resource/search evidence in the same writer.
  Coverage is A's supplied original authority plus store-derived neighbor
  authority; unknown B-specific host selections and overlays remain outside that
  proof (see README). This is one PUT, with the existing conflict/compensation
  contract. Hypothetical evaluation stays non-authorizing.
- Reject unrelated content changes and stale target versions. Add public
  unavailable explanation keys `retirement-charge-invalid`,
  `retirement-target-mismatch` and `retirement-mutation-changed`;
  `resource-version-conflict` also covers a stale supplied retirement version
  and conflicting membership from a repeated complete retirement search.
  `SELECTION_DIVERGES` also covers a definitive selection block on the original
  Account when its resulting Account was evaluable (`stage: original-retirement`).
  Consumers with exhaustive explanation-key maps must handle the new keys.
  Existing selection/refusal precedence and catalog admission still apply,
  including when the last billed line is retired.
- Directed retirement reasons preserve engine effects and ChargeItem references,
  filter source details and use `Account/{id}` for dependency/dependent Accounts.
  Partial-catalog advisories follow all blocking reasons; source refusals retain
  their actual digest, admission and overlay causes. Contract-decidable held-back
  codings do not independently refuse a retirement. Counting retirements read
  the original target's quarter and prepare neighbor sources even when the
  resulting Account selects no spanning-window rule (see README cost model).
- Preserve a known retirement rule block across later directed source, read,
  selection or receipt failures, retaining the typed cause with an unavailable
  writer. `BillingRuleBlockReasonCode` now includes evaluation-failure codes.
  Stable reason order is rejecting reasons, undecided contributions, then
  partial-catalog advisories. Directed compilation uses `rule-set-invalid`,
  matching ordinary compilation.
- Directed companions retain each source's own coding-key and historical
  coding-system scope, including the retired provider's original eligibility.
  Ambiguous Account references retain possible neighbor sources. A required
  target-quarter billed line without an assignable Account source refuses with
  `SNAPSHOT_INCOMPATIBLE` / `reference-invalid` and its ChargeItem identity;
  outside-quarter and non-counting rows do not trigger this discovery refusal.
- Directed retirement discovers Patient Accounts and their complete memberships,
  including own dependents absent from the patient ChargeItem search. Only
  target-quarter counting participants open source preparation. Own Patient
  fallback never supplies another source's history provider. All discovery and
  membership receipts bind the same writer, including empty/historical results;
  a needed neighbor Account without an assignable single Patient refuses with
  `SNAPSHOT_INCOMPATIBLE` / `reference-invalid` naming its `subject` field.
  Necessary query failures remain typed and non-authorizing. The read-only bundle
  client supports native `Account.patient` search over Account subjects.
- Publish all four units under `chp-1577-billing-0-35-0`, preserving existing
  registry and GitHub latest pointers and all nine FHIR SDK compatibility targets.

## [0.34.5] - 2026-10-29

### Fixed

- cognovis/chp#1564: export one billing-performer selector shared by provider
  fact projection and host authorization checks. Canonical PPRF selects the
  billing-responsible PractitionerRole; without PPRF exactly one distinct
  literal Practitioner/PractitionerRole actor is required. Missing, invalid
  and ambiguous assignments return explicit refusal reasons.
- Preserve the separate physician counting-window contract. Prove provider
  facts against distinct SPRF/PPRF doctors and selector refusal controls.
- Keep the latest FHIR SDK 0.23.2 as the first peer/development target. Publish
  all four units under the immutable chp-1564-billing-0-34-5 tag, preserving
  existing registry and GitHub latest pointers.

## [0.34.3] - 2026-10-26

### Fixed

- **cognovis/fhir-billing-core#205**: the IG defines the SDK's catalog-member
  digest and admission extensions, with a synthetic catalog-edition example.
  The `price-component` CodeSystem defines exactly the SDK's `unvalued` marker,
  demonstrated on a synthetic unvalued definition. Source and release checks
  reject undefined emitted extension URLs, owned CodeSystems and marker codes.
- All four npm units accept FHIR SDK `^0.22.0` and preserve every older peer
  branch. The SDK development dependency is exactly `0.22.0`; the other three
  units keep their transport peer optional. Packed public consumers prove all
  eight targets in Node and Bun.
- The IG and four npm units share 0.34.3. Publish the npm units with the explicit
  `fbc-205-billing-0-34-3` tag; preserve previous npm tags and GitHub latest.

## [0.34.2] - 2026-10-26

### Fixed

- **cognovis/fhir-billing-core#200**: first published in 0.34.2, native
  publisher-unvalued definitions retain unknown unit prices, including with
  explicit line prices. A versioned `propertyGroup.applicability` guard
  restricts the base to known context; unsupported or unknown payer/provider
  conditions return `PRICE_APPLICABILITY_UNAVAILABLE`. Alternative conditional
  prices are not evaluated. ADR-003 records the carrier contract for #187.
- **cognovis/fhir-billing-core#202**: the synthetic catalog-edition example is
  draft and experimental, so installing the IG cannot expose it as an active
  runtime catalog. Package guards inspect the final IG archive and all four
  npm units, including catalog editions embedded in example Bundles.
- The IG and all four npm units share 0.34.2. The npm units use the fresh
  fm-249-billing-0-34-2 tag; existing dist-tags and GitHub latest are preserved.

## [0.34.1] - Not published

This version was prepared but not published. Its #200 changes first ship in
0.34.2; no 0.34.1 Git/npm tag or `latest` promotion occurred.

## [0.34.0] - 2026-10-26

### Added

- `BillingArtifactCache.forget(changes)` invalidates the cached definitions
  whose configured-rule search receipts changed, their dependent rule sets,
  and changed catalog members without clearing unrelated entries
  (cognovis/fhir-billing-core#140). The next evaluation reads forgotten
  definitions again and records fresh receipts. `clear()` still drops the
  complete cache.
- The Billing Core IG and the four npm units share version 0.34.0. The npm
  units use the fresh `fm-249-billing-0-34-0` tag; existing npm tags and the
  GitHub latest release remain unchanged.

## [0.33.1] - 2026-10-26

### Fixed

- **cognovis/fhir-billing-core#183**: `@cognovis/fhir-billing-sdk` accepts FHIR SDK `^0.21.0` while preserving the six older caret branches. The development dependency is pinned to 0.21.0, and the compatibility declaration places the current npm `latest` first with the remaining exact targets in increasing order. The packed public consumers prove every target in Node and Bun. Billing evaluation behavior is unchanged.

## [0.33.0] - 2026-10-26

### Added

- **cognovis/fhir-billing-core#128**: the SDK selection record names the rules the engine skipped because their class is unsupported and `mustUnderstand` is `false`. Every evaluated rule set's entry (`ruleSet`, `ruleSets`, `contractRuleSets`, `decisiveContractRuleSet`, `overlays`, `decisiveOverlay`) carries their sorted ids as `ignoredRuleIds`, omitted when it has none, so a host can show an inexpressible contract rule as unsupported. The decision, reasons and writer preconditions are unchanged. See README, "Skipped rules".
- **cognovis/fhir-billing-core#90**: `evaluateHypotheticalAccount` gives one verdict for a hypothetical Account line set: the stored ChargeItems without the ids in `withdrawnChargeItems`, plus every ChargeItem in `candidates`, evaluated together. It returns one `BillingAccountResult` with the reasons, evidence and search receipts `evaluateBillingAccount` gives, so a mutual exclusion between two candidates and a missing companion after a withdrawn base code are decided. A withdrawn id that is not a stored ChargeItem of the Account is `unavailable` (`withdrawn-charge-item-unknown`); a candidate without an id or with another candidate's id is `unavailable` (`candidate-id-missing`, `candidate-id-duplicate`). The result carries no writer preconditions. See README, "Billing SDK".

- **cognovis/fhir-billing-core#54**: rule class `contract-code-list` (`selector`, `permitted: { system?, codes }`) represents a Contract's list of allowed codes in its contract rule set. Each selected line whose code is not in the list is `CONTRACT_CODE_NOT_PERMITTED` (`contract-code-not-permitted`, new in `BILLING_REASON_CODES` and the `billing-reason` CodeSystem), and the reason names the Contract in `details.contract`. The class is refused outside a rule set that declares `appliesTo.contracts`, with `effectiveStart` or `effectiveEnd`, and with any parameter besides `selector` and `permitted` (including `countingScope`, `exceptWhen` and `modifierExceptions`). See README, "Contract code lists".

### Fixed

- **cognovis/fhir-billing-core#54**: a billed coding that no in-force catalog edition contains no longer makes the result `unavailable` with `SNAPSHOT_MISSING` before the Contract's rule sets are read. The SDK holds the coding back, keeps its lines out of the editions' cases, and lets the contract rule sets evaluate them with an unknown unit price. When a contract code list blocks every such line, the result is a rule `block`. Otherwise the coding's `SNAPSHOT_MISSING` stands as an `unavailable` contribution beside any other block, so the result is never `allow`.
- **cognovis/fhir-billing-core#90**: a stored line that `evaluateProspectiveCharge` replaces (same id) no longer takes part in the requested artifact-profile check (`artifacts.profiles`): it can neither satisfy a requested profile nor make the result `SNAPSHOT_INCOMPATIBLE` with a country profile of its own. It stays read evidence. A ChargeItem the Account search returned never counts as another Account's history line.

## [0.32.1] - 2026-10-25

### Fixed

- **cognovis/fhir-billing-core#160**: the artifact cache's 1,500 ms bound on each `BillingArtifactPersistence` call counts 30 timer samples of 50 ms instead of wall-clock time. A host event-loop stall delays the next sample but counts as one, and the timeout waits one more event-loop turn after the last sample, so a healthy storage answer that arrives late only because the host's event loop stalled is used instead of being discarded as a cache miss (cognovis/chp#1271 measured partial warm restarts under load). A backend that never answers is still abandoned after 30 samples and treated as a miss. Published under the fresh `fbc-160-billing-0-32-1` npm tag; `latest` and the GitHub latest release stay where they are.
- **cognovis/fhir-billing-core#86**: a read the FHIR store answers with HTTP 410 Gone (a deleted resource, as Aidbox answers after a FHIR DELETE) is `SNAPSHOT_MISSING` with the explanation `resource-missing`, as HTTP 404 is. A deleted Condition, Patient or Practitioner leaves its fact `source-unavailable` instead of making the evaluation `unavailable` with `SNAPSHOT_MALFORMED`.

## [0.32.0] - 2026-10-24

### Changed (breaking)

- **cognovis/fhir-billing-core#165** (security review F1/F2, [ADR-002](docs/adr/ADR-002-member-set-digest-scheme-2.md)): a native catalog edition's member-set digest, the one an admission record binds, is scheme 2 (`billingCatalogEditionDigest`). It covers each catalog definition's content digest (`billingCatalogDefinitionDigest`, extension `catalog-definition-digest` on the definition's `composed-of` entry) and each definition's configured-rule members digest. An admission therefore binds every definition's prices and which configured rules depend on each definition.
  - A definition of a native edition is used only with the content its edition entry names. A price changed in the store is `DIGEST_MISMATCH`, also when the definition's own `catalog-digest` identifier was recomputed.
  - A configured rule moved away from a billed definition, with the edition's members digests rewritten, changes the admitted digest and is `SNAPSHOT_UNAUTHORIZED` (`admission-missing`).
  - `buildBillingLibrary` requires `catalogDefinitions` (every ChargeItemDefinition member) for a catalog edition.
  - **Hard cutover:** an edition still carrying a scheme-1 digest is `SNAPSHOT_UNAUTHORIZED` with the new explanation `edition-digest-outdated`. `decodeBillingLibrary` refuses it with the cause `digest-scheme-v1`. Every native edition must be re-imported by its producer and re-admitted per tenant before a host adopts 0.32.0. Legacy editions keep scheme 1.

## [0.31.2] - 2026-10-23

### Fixed

- **cognovis/fhir-billing-core#165** (security review 2026-10-23): an own ChargeItem counts in counting windows only for the Account's Patient. A line whose subject names another patient is unplaced, so its rules are `COUNTING_SCOPE_UNAVAILABLE` instead of the line forming its own window and escaping a cap, and the history search no longer reads that other patient's lines. Patient references are compared in normal form (relative, versioned, absolute under `fhirBaseUrl`). Another Account's billed line whose subject is the patient in versioned or absolute form now counts, and one whose patient the SDK cannot read makes the window unavailable instead of being dropped.
- **cognovis/fhir-billing-core#165**: a supporting Observation that is `entered-in-error` or `cancelled`, or names another patient, counts like no Observation, so it no longer satisfies a required fact or waives a rule. A stored line that the prospective charge replaces no longer contributes its Observation facts to the case.
- The release workflow publishes from a job that holds the npm token and runs no build or dependency code, and only archives whose sha256 the build job recorded at packing. uv is installed through the SHA-pinned `setup-uv` action instead of a piped installer.
- 0.31.2 also ships the 0.31.1 FHIR SDK `^0.20.0` peer widening: the 0.31.1 release run failed on the SDK boundary test timeout fixed afterwards, so 0.31.1 was never published.

## [0.31.1] - 2026-10-23

### Changed

- **cognovis/fhir-billing-core#161**: `@cognovis/fhir-billing-sdk` admits the published FHIR SDK caret `^0.20.0` alongside the preserved `^0.15.12` latest and development floor and the existing `^0.16.1`, `^0.17.2`, `^0.18.0` and `^0.19.0` carets (`^0.15.12 || ^0.16.1 || ^0.17.2 || ^0.18.0 || ^0.19.0 || ^0.20.0`, declared in `cognovis.fhirSdkCompatibility`). The Practice Workspace moves to FHIR SDK 0.20.0 (cognovis/chp#1330). The same four packed npm units prove public types, evaluator decisions and refusals under all six SDK versions in Node and Bun. The 0.31.0 evaluator, artifact cache and catalog behavior is unchanged. Published under the fresh `fbc-161-billing-0-31-1` npm tag; `latest` and the GitHub latest release stay where they are.

## [0.31.0] - 2026-10-20

### Added

- **cognovis/chp#1131**: A catalog definition without a base price whose informational price component is coded `amount-at-booking` (`https://fhir.cognovis.de/praxis/CodeSystem/billing-price-component`) evaluates. Its line is priced by its own `priceOverride`, the amount entered at booking; without one the unit price is unknown (`unitPriceUnknown: true`), never zero. Before, such a definition, as the Reference Data Adapter emits it for a Kundenkatalog `amountAtBooking` entry, made the Account `unavailable` with `SNAPSHOT_MALFORMED` (`catalog-definition-price-invalid`). A definition with neither a base price nor that marker is still refused. A test pins that an Account mixing official GOÄ lines and Kundenkatalog lines evaluates each line against its own edition and still applies the official GOÄ rules to the official lines. Published under `chp-1131-billing-0-31-0`; existing npm and GitHub latest pointers are preserved.

## [0.30.0] - 2026-10-18

### Added

- **cognovis/fhir-billing-core#157**: Optional asynchronous, host-owned artifact persistence through `BillingArtifactPersistence`, with versioned canonical records, validation on restoration, bounded batches and generation-fenced invalidation across processes. Fresh cache handles reuse reference content while retaining current tenant admission, dates, evidence and receipts. Corruption and backend failures fall back to FHIR. No database driver or patient/decision persistence is added. `cache.flush()` completes queued best-effort persistence. Published under `fbc-157-billing-0-30-0`; existing npm and GitHub latest pointers are preserved.

## [0.29.1] - 2026-10-16

### Changed

- **cognovis/fhir-billing-core#155**: `@cognovis/fhir-billing-sdk` admits the published FHIR SDK carets `^0.18.0` and `^0.19.0` alongside the preserved `^0.15.12` latest and development floor and the existing `^0.16.1` and `^0.17.2` carets (`^0.15.12 || ^0.16.1 || ^0.17.2 || ^0.18.0 || ^0.19.0`, declared in `cognovis.fhirSdkCompatibility`). The Practice Workspace moves to FHIR SDK 0.19.0 (cognovis/chp#924). The same four packed npm units prove public types, evaluator decisions and refusals under all five SDK versions in Node and Bun. The 0.29.0 evaluator, artifact cache and edition-discovery behavior is unchanged. Published under the fresh `fbc-155-billing-0-29-1` npm tag; `latest` and the GitHub latest release stay where they are.

## [0.29.0] - 2026-10-15

### Changed

- **cognovis/fhir-billing-core#145**: With an artifact cache, catalog-edition discovery is pinned by the store's admission records. Each evaluation sends the admission sweep `Provenance?_profile=<billing-admission>&_elements=id,meta` (versioned, read by `id` and `meta`) and reuses the editions the last `Library?identifier=<artifact-kind>|catalog-edition` search found while the sweep's identities are unchanged and the discovery is at most `editionDiscoveryMaxAgeMs` old (new `createBillingArtifactCache` option, default 300,000). On Aidbox's package registry that search builds every edition in full before `_elements`, so it cost 57 ms for one 9.87 MB edition, 106 ms for 6 and 262 ms for 16 editions of 78 MB (Aidbox 2608.1, synthetic). A warm evaluation now sends none. Its discovery took 0.7, 0.9 and 3.6 ms (median) at 1, 6 and 16 editions through the SDK, against 69, 136 and 296 ms with 0.28.2, and at most 10.2 ms over 50 warm calls at 16 editions (0.28.2: at most 350 ms). With a cache the edition-discovery receipt is the admission sweep, cold and warm alike, so a writer's pre-commit re-run of the receipts no longer repeats the heavy search. Without a cache nothing changes. A newly admitted, changed or withdrawn admission record changes the sweep receipt, and the selected edition stays bound by its digest precondition, so a writer still detects both before its commit. A full read that contradicts the reused discovery fails that call with `SNAPSHOT_STALE` and drops it. Residual. A write to an edition that changes no admission record (for example a non-selected edition becoming active and overlapping) is not seen until the maximum age or `clear()` (README, "Edition discovery pinned by admission records").

### Fixed

- README: Aidbox's package registry ignores `_elements` on a read by id, so the #146 meta-only pre-commit read of an EBM edition returns the full edition (about 10 MB, from Aidbox's read cache), not about 170 bytes. The fast path's decision is unaffected.

## [0.28.2] - 2026-10-14

### Fixed

- **cognovis/fhir-billing-core#149**: The packed compatibility matrix names the `@cognovis` registry in each consumer's own `.npmrc`. In the release workflow, the Bun consumer resolved `@cognovis/fhir-sdk` from the public npm registry, because Bun does not read the npmrc that `actions/setup-node` writes. The check failed closed, so the tag v0.28.1 published nothing: no npm unit, no GitHub release, no pointer change. 0.28.2 carries the 0.28.1 changes below unchanged, under the fresh `chp-515-billing-0-28-2` npm tag. Locally, the matrix now also passes without a user npmrc.

## [0.28.1] - 2026-10-14 (not published)

### Changed

- **cognovis/fhir-billing-core#149**: `@cognovis/fhir-billing-sdk` admits the explicitly verified FHIR SDK carets `^0.16.1` and `^0.17.2` alongside the preserved `^0.15.12` latest and development floor (`^0.15.12 || ^0.16.1 || ^0.17.2`, declared in `cognovis.fhirSdkCompatibility`). The peer-floor gate accepts only exact, published, increasing and nonoverlapping targets that match the peer range. The same four packed npm units prove public types, evaluator decisions and refusals under all three SDK versions in Node and Bun. The 0.28.0 evaluator, artifact cache and writer-precondition behavior is unchanged. This supersedes cognovis/fhir-billing-core#141 (PR #142, 0.16.1 only).
- Publish this immutable compatibility patch with the fresh `chp-515-billing-0-28-1` npm tag and a GitHub release that leaves the existing latest release unchanged. The release workflow passes the tag explicitly and verifies that every existing npm pointer is unchanged.

## [0.28.0] - 2026-10-14

### Changed

- Publish the four npm units at 0.28.0. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer floor at `^0.15.12`, the current latest. A writer that uses `verifyCatalogMemberVersion` needs results evaluated by 0.28.0: preconditions of 0.27.0 or older carry no `lastUpdated`, so the helper answers `reread` for them.

### Added

- **cognovis/fhir-billing-core#146**: A writer verifies a catalog member bound by digest without reading it in full. `CanonicalDigestEvidence` and the member's `WriterPrecondition` carry `lastUpdated`, the store's `meta.lastUpdated` of the content the digest was taken from, when the store stated one (Aidbox does for package-registry members, which have no `meta.versionId`). The new `verifyCatalogMemberVersion(precondition, current, phase)` is a pre-commit fast path: with `phase` `pre-commit` it takes a meta-only read (`id`, `meta`, `url`, `version`) and returns `ok` when it is the bound `Type/id` with the bound canonical, no `meta.versionId` and the bound `lastUpdated`, else `reread`: the writer then reads the member in full and decides with `verifyCatalogMemberPrecondition`, unchanged. With `post-commit` it always returns `reread`: the post-commit verification stays a binding full re-read and digest check (new type `CatalogMemberCheckPhase`). On a 2,001-member edition served from the artifact cache, a pre-commit check of the edition and rule-set Libraries reads 340 bytes instead of 378,743 (about 10 MB per EBM edition on an installation). The pre-commit fast path trusts `meta.lastUpdated`, as the artifact cache does for a cached edition; a direct database write that keeps it is caught by the binding post-commit digest check, which marks and compensates the ChargeItem (README, "Writer contract for digest preconditions"). The digest, receipt identities and decisions are unchanged.

### Fixed

- **cognovis/fhir-billing-core#144**: The artifact cache remembers a resource type whose store refused `_total`, as it remembered one that answered it. A later evaluation with the cache sends that type's searches once, without `_total`, so a warm evaluation on Aidbox no longer sends the Library edition search the package registry answers with HTTP 500 and then retries it (12 instead of 13 requests per warm prospective evaluation in the synthetic far stack). The first evaluation or `warmBillingArtifactCache` after the cache is created or cleared still probes once, so a host that warms its cache sends no refused search on a booking. Searches without a cache probe once per evaluation, as before. Library searches are not sent without `_total` unconditionally, because a search without an accurate total must read a link-less search to its empty page and runtime stores' receipts would change. Searches without `_total` keep the completeness rule: their pages must state a total the results reach, else the evaluation fails closed. Receipts record the query sent, which is the same as before.

## [0.27.0] - 2026-10-11

### Changed

- Publish the four npm units at 0.27.0. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer floor at `^0.15.12`, the current latest. Stored ChargeItems name a Practitioner as billing doctor, so a producer that declares `provider.ebmEligibility` on `from: 'performer-role'` (reference data adapter, https://git.cognovis.de/cognovis/reference-data-adapter/issues/168) needs hosts on 0.27.0 for a verdict; 0.26.0 leaves the fact `source-unavailable` on a Practitioner performer, and 0.25.x or older fails such a rule set closed.

### Added

- **cognovis/fhir-billing-core#134**: A `valueAs: 'group-member'` declaration on `from: 'performer-role'` resolves a ChargeItem performer that names a Practitioner to that Practitioner's PractitionerRoles at the Account's owner, so EBM provider-eligibility rules decide on the stored ChargeItems, which all name a Practitioner. The owner is `Account.owner` as a literal relative `Organization/<id>`; the SDK searches `PractitionerRole?practitioner=Practitioner/<id>&organization=Organization/<id>` through the `practitionerRole` descriptor (every page, once per Practitioner and owner in one evaluation), receipts the search in `searches` and the writer's receipts, and binds every returned role as evidence, so a stale check sees a role added, ended or changed afterwards; a failed search makes the evaluation `unavailable`. Candidate rule: a returned role counts only when its `practitioner` is the performer and its `organization` the owner, both literal relative references (a returned role with a versioned, absolute or otherwise unreadable `practitioner` or `organization` reference is unusable, not ignored); a candidate is one that is not `active: false`, whose `period` covers the service point, that carries exactly one coding of the `groupPath` system and whose entries are readable as for a PractitionerRole performer. When every candidate yields the same set of `(group, member)` pairs (duplicates collapse), that set is the fact. Three causes leave it `source-unavailable` (a rule of either polarity returns `unavailable`, never allow): `ambiguous-role` (candidates with different pair sets, or a role at the owner whose candidacy or entries cannot be read beside a candidate: a modifier extension or implicit rules, a period indeterminate on the service date, an unreadable sector coding, unreadable or missing specialty codings), `role-missing` (no candidate) and `account-owner-missing` (no literal owner Organization; no fallback). The fact carries the cause (`BillingFact.cause`, the new `BillingFactUnavailableCause` and `BILLING_FACT_UNAVAILABLE_CAUSES` in `@cognovis/fhir-billing-types`), and the engine copies it into the `PROVIDER_ELIGIBILITY_INDETERMINATE` finding details as `cause`; the engine refuses `cause` on another state or with another value. An inactive Practitioner, an unknown performer or a host without the `practitionerRole` descriptor stays `source-unavailable` without a cause. A PractitionerRole performer, other declarations, the `from: 'performer'` facts and `provider.qualifications` are unchanged, and so are the digests of rule sets. The bundle client serves PractitionerRole by `practitioner` and `organization`.

## [0.26.0] - 2026-10-11

### Changed

- Publish the four npm units at 0.26.0. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer floor at `^0.15.12`, the current latest. An SDK of 0.25.x or older refuses a rule set that carries the `group-member` form and fails it closed, so a producer declares the form (reference data adapter, https://git.cognovis.de/cognovis/reference-data-adapter/issues/168) only for hosts on 0.26.0.

### Added

- **cognovis/fhir-billing-core#130**: A fact-source declaration on `from: 'performer-role'` with `valueAs: 'group-member'` and the new member `groupPath` yields `provider-eligibility` entries `{ group, member }` that pair codings of the line billing doctor's own PractitionerRole, for example its care sector (`groupPath` `code.coding('urn:oid:1.2.276.0.76.5.237')`, group `urn:oid:1.2.276.0.76.5.237|<sector>`) with its BAR2 WBO specialty (`path` `specialty.coding('https://fhir.kbv.de/CodeSystem/KBV_CS_SFHIR_BAR2_WBO')`, one entry per distinct code), so a rule with `{ group, members }` qualifications decides a dual-sector specialty such as 080 per sector. Each path is walked up to its final `coding('<system>')` filter and every coding reached there (a CodeableConcept's codings or a bare Coding) is examined; a system or code is readable only as a string that is non-empty after trimming and equal to its trimmed form. A coding with an unreadable system (also a systemless sibling), a coding of the declared system with an unreadable code, no group coding, two or more group codings (identical or not), no specialty, a Practitioner performer or an invalid role leave the fact `source-unavailable` (a rule of either polarity returns `unavailable`, never allow); codings of another readable system are ignored and a repeated specialty code is one entry. Validation refuses the form on any other `from`, without `groupPath`, with a `path` or `groupPath` not ending in `coding('<system>')`, and with `absent` or `perBilledCode`, and refuses `groupPath` without the form. `BillingFactSourceDeclaration` gains `groupPath` and the `valueAs` value `group-member`; rule sets without the form keep their digests.

## [0.25.0] - 2026-10-10

### Breaking changes / migration

- **cognovis/fhir-billing-core#124**: The SDK decides a booking from FHIR alone. Native carriers (catalog editions, rule-set members, configured rules, contract and overlay rule sets) are admitted by admission records the producer writes into FHIR at import time, no longer by an entitlement policy the SDK asks at evaluation time. `evaluateBillingAccount`, `evaluateProspectiveCharge` and `evaluateCandidateCharges` refuse `policy` and `entitlementConcurrency` with `BillingInputError` before anything is read (the input type declares both as `never`, deprecated). Hosts pass the new input `tenant` (a non-empty string) and the new optional profile descriptor `admission` (`Provenance`) in `BillingSnapshotProfiles`; without either, every native carrier is `SNAPSHOT_UNAUTHORIZED` (`entitlement-evidence-missing`), as without a policy before. Legacy carriers (admission extensions) are evaluated only without `tenant`; with one they are `SNAPSHOT_UNAUTHORIZED` (`entitlement-policy-not-applicable`), as with a policy before. `BillingEntitlementRequest`, `BillingEntitlementDecision`, `BillingEntitlementPolicy` and `BundleEntitlementPolicyOptions` stay exported as deprecated types only; `DEFAULT_ENTITLEMENT_CONCURRENCY`, `bundleEntitlementPolicy` and `BUNDLE_ENTITLEMENT_AUTHORITY` are removed, so the SDK contains no entitlement resolver. Migration: drop the policy, pass `tenant` and the `admission` descriptor, and let the producer write the admission records for every admitted edition (and contract or overlay rule set) of the tenant, and delete them for every edition it no longer admits: a record admits for as long as it is in the store.
- What a denial means changed with the evidence. An edition no admission record of the tenant admits is `SNAPSHOT_UNAUTHORIZED` (`admission-missing`, naming the edition), as a policy failure was, instead of an `EDITION_UNENTITLED` the policy's `not-entitled` produced; two matching records are `SNAPSHOT_AMBIGUOUS` (`admission-ambiguous`). An edition record that binds another or no rule set leaves the rule-set axis withheld (`EDITION_UNENTITLED`), as before. A contract or overlay rule set without a matching record is that rule set's `SNAPSHOT_UNAUTHORIZED` contribution (it is no longer evaluated with its entitlement withheld). A configured rule used that is not admitted with its configured-rule digest fails the evaluation closed with `SNAPSHOT_UNAUTHORIZED` (`configured-rule-not-admitted`, `details.configuredRule` naming the first by `url|version`, `details.notAdmitted` their count) instead of `EDITION_UNENTITLED`. Decisions and reasons of a correctly admitted edition are those of 0.24.6 with a policy that entitled every artifact.
- Independent FHIR searches of one call are in flight at once (the edition and rule-set searches, the billed codings' definition searches and exact definition searches, the Contract's rule-set searches, the candidate editions' reads); receipts, the first failure and the `_total` probe keep the order and count of searches sent one after another. The rule-set discovery search asks for `_elements=id,meta,url,version,identifier` only, as it only names the edition's members. The engine finds a rule's lines through the case's lines by code and builds each counting scope's lines once per case, so a case's cost no longer grows with rules times lines. The artifact cache also keeps the admitted configured rules of an edition's shards as one union, and the merged rule set under the definitions it was merged from. With every `Library` search answering after 250 ms, a warm evaluation of the live-shape benchmark takes about 300 ms, unchanged over 20 calls.
- Native catalog editions are discovered with `_elements=id,meta,url,version,status,effectivePeriod,identifier,publisher`, without members and content, and the edition needed in full is read by id (`GET Library/<id>`, one more request per call without a cache) or taken from the artifact cache while the store reports the same `meta.versionId` and `meta.lastUpdated` and the same selection elements; the edition search receipt is the light search's. A store must answer `_elements` on `Library`; the bundle client serves it. Residual: an edit that bypasses the FHIR API and leaves the edition's metadata unchanged is not noticed until a cold read; the admission record, every configured rule's digest and the per-rule boundary are still checked on every call.
- A configured rule two billed definitions share is resolved over each definition's own `depends-on` copies; when they resolve to different copies (for example a second active copy only one definition links), it is `SNAPSHOT_AMBIGUOUS` (`catalog-member-ambiguous`), as an evaluation of that definition alone reports, with or without the artifact cache.
- Evidence and receipts change: each native edition adds the receipt of its `Provenance?target=Library/<id>&_profile=<billing-admission>` search, and the admitting record is evidence the writer binds with `If-Match`; configured-rule members are no longer searched one by one: each is resolved over the copies the definition's `depends-on` configured-rule search returned (grouped by `url|version`, with the active-copy rule), so the member-search receipts of 0.24.6 are gone and only the configured-rule search receipts remain. This is safe because every copy used must be admitted with exactly its configured-rule digest, and a copy that does not depend on the definition is not one of its rules; a configured rule whose only copy depending on the definition is retired is `SNAPSHOT_STALE`. A writer token bound by 0.24.x for an Account with native carriers is a conflict after the upgrade (fail closed: evaluate again). A store must answer `target` with `_profile` on `Provenance`; the SDK sends no `url` value list (Aidbox does not OR one).

### Added

- Admission record contract in `@cognovis/fhir-billing-types`: `BILLING_ADMISSION_PROFILE`, `BILLING_ADMITTED_CONFIGURED_RULES_PROFILE`, `BILLING_ADMISSION_TENANT_EXTENSION`, `BILLING_ADMITTED_ARTIFACT_EXTENSION`, `BILLING_ADMITTED_CONFIGURED_RULES_EXTENSION`, `BILLING_ADMITTED_DIGEST_EXTENSION`, `BILLING_ADMITTED_CONFIGURED_RULE_SYSTEM`, `BILLING_ADMITTED_CONFIGURED_RULES_SHARD_SIZE` (5,000 entries per record-2 shard), and the types `BillingAdmittedArtifact`, `BillingAdmittedArtifactKind` and `BillingAdmittedConfiguredRule`. The README describes the records in "Admission records".
- `@cognovis/fhir-billing-rules` exports the producer's encoder `encodeBillingAdmission` (record 1, and the admitted configured rules as record-2 shards of at most `BILLING_ADMITTED_CONFIGURED_RULES_SHARD_SIZE` = 5,000 entries with ids `<configuredRulesId>-<n>`, each bound into record 1 by reference and its own digest, in shard order; output `{ admission, configuredRules?: Record<string, unknown>[] }`), the SDK's strict decoder `decodeBillingAdmission`, `billingAdmittedConfiguredRulesDigest`, `billingAdmittedConfiguredRulesUnion` (the union of shards given in binding order, refusing overlapping or out-of-order shards), and the types `BillingAdmissionInput`, `BillingAdmittedConfiguredRulesShard`, `EncodedBillingAdmission`, `DecodedBillingAdmission`, `DecodedBillingAdmissionRecord` and `DecodedBillingAdmittedConfiguredRules`.
- `@cognovis/fhir-billing-sdk` exports `createBillingArtifactCache({ store, maxConfiguredRules?, maxEntries?, maxRules? })` with `BillingArtifactCache` (`store`, `size`, `clear()`) and `BillingArtifactCacheOptions`: an opt-in, host-held cache for one FHIR store (`store`, its base URL, required; a call passing the cache must pass the same store as `fhirBaseUrl`, else `BillingInputError`; one cache serves every tenant of its store), bounded (at most 10,000 configured rules by default, `maxConfiguredRules`, the least recently used evicted, a definition that lost one read again with identical results; other entries at most 250,000 entries and 400,000 rules and members), content-addressed cache (input `artifactCache`) of admitted configured-rule shards, what each billed definition's configured-rule search found, each resolved and admitted configured rule under its digest, merged rule sets and the last checked catalog edition of each id, never Account-side data. A later call with the same cache skips the configured-rule searches and the decoding of their members, also for definitions whose rules overlap, and returns the same decision, reasons, evidence and receipts; a hit introduces its members as the search would, so the result does not depend on the definitions billed before. A catalog edition is taken from the cache, without reading it in full, while the edition the discovery search returns shares every selection element (including the member-set and source-publication digests) and the same `meta.versionId` and `meta.lastUpdated` with the cached copy; what is derived from its content is then computed once. Every call-dependent check (each cached member a member of the current edition and admitted with the digest it is cached under, active and in force on `asOf`, the edition's admission record) still runs. On a synthetic store of the live shape (five editions in force, two of 52,000 members, 3,800 configured rules on three billed definitions, answers serialized and parsed again) an evaluation takes about 720 ms cold and 40-50 ms warm under Bun. The README describes it and its residual in "Artifact cache".
- `@cognovis/fhir-billing-sdk` exports `warmBillingArtifactCache({ client, profiles, tenant, asOf, fhirBaseUrl, artifactCache, priorityCodings?, onlyPriorityCodings?, concurrency?, signal?, onProgress? })` with `WarmBillingArtifactCacheInput`, `BillingArtifactCacheWarmup` and `BillingArtifactCacheWarmupEdition`: it fills a cache before the first booking through the code an evaluation runs cold (the admitted editions in force, their shards and every definition's configured rules, priority codings first), counts a failing definition and goes on, yields between definitions, honours `signal` and stops at the cache bounds, checks the bounds before every entry it makes (also an edition's shards, union and content) and never evicts, leaves the priority codings' rules most recently used, resolves every member over each definition's own copies and enters a definition only when that succeeds, and returns what it did; with `onlyPriorityCodings` it warms only the priority codings' definitions and counts the codings without one. An edition without an admission record of the tenant is reported and nothing of it is cached. A cached configured rule keeps its frozen Library and its frozen decoded payload: about 10 KiB per rule of 4.3 KB under Bun, 9 KiB under Node. The first evaluation of a new combination of billed codes builds the merged rule set from the frozen rules without copying them (`defineBillingRuleSet` validates deep-frozen rules and takes them as they are instead of copying), and a catalog membership checked by the decoder and the reader in turn is sorted and hashed once: about 90 ms after a priority warm-up on the realistic benchmark (435 ms before), then about 36 ms; the warm-up also caches the checked content of editions in force beside an admitted one that the tenant has no admission record for (`selectionCandidate`), which an evaluation reads to select the edition, and nothing else of them. The README states these, the live figure (about 40 KB per Library of resident memory after a full warm-up) and the bounds.
- `bundleAdmissionRecords(bundles, { tenant })` (with `BundleAdmissionOptions`) returns the admission records that admit exactly the native Libraries of the bundles; `evaluateBundleConformance` serves them with the bundles. A Library the bundles already carry a record for that declares the admission profile and the tenant gets no generated record, also when that record does not decode, so a malformed supplied record fails closed. The bundle client serves `Provenance` by `target`.
- Explanation keys `admission-missing`, `admission-ambiguous`, `admission-record-invalid`, `admitted-configured-rules-mismatch` and `configured-rule-not-admitted`, and the reason detail `configuredRule`.

### Changed

- Publish the four npm units at 0.25.0. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer floor at `^0.15.12`, the current latest. Consumers move with cognovis/fhir-billing-core#124: the reference data adapter writes the admission records (0.1.27) before a host on 0.25.0 evaluates.
- `canonicalizeJson` (rules package; the SDK's evidence, receipt and writer digests use it) writes the same bytes about twice as fast: plain JSON data is copied with members in canonical key order and written by the native serializer; any other value (a non-plain object, an integer-like key, an array hole, a function, symbol or bigint) takes the previous writer. Each catalog member is digested once per evaluation. `tests/canonical-json.test.ts` compares it with the 0.24.6 implementation on 20,000 random values, on values JSON cannot carry and on every fixture resource and payload.
- The configured-rule search of a definition requests the pages its known total still needs up to four at once (`CONFIGURED_RULE_PAGE_CONCURRENCY`) and takes them in page order with the checks of reading them one after another.
- The SDK source names no producer of reference data and has no entitlement call path; `tests/sdk-admission-records.test.ts` checks its source and `package.json`.

## [0.24.6] - 2026-10-10

### Fixed

- **cognovis/fhir-billing-core#120**: A GKV Account billing EBM GP codes against the 2026-Q4 edition (`2026-10-01--2026-12-31-sdebm-850`) is decided instead of stopping with `SNAPSHOT_PAGINATION_LIMIT` (`resourceType` `Library`). The edition binds 45,545 configured rules to its definitions (52,469 members); one definition carries up to 5,414 of them (03104), 03220 carries 3,489, 03230 881, 03005 208, 03324 108, and 51030 and 51032 167 each. Aidbox 2608 serves the configured-rule search 100 per page, so 03220 needed 35 pages and 03104 55, beyond the limit of 20 pages every search had. The configured-rule search (`Library?identifier=<artifact-kind>|configured-rule&depends-on=<url>|<version>`) now asks for `_count=1000` and may read `ceil(<edition members> / 1000) + 1` pages, never fewer than 20: every member of the edition at 1000 per page and the empty page that ends a search paged with `_page` (54 pages for `sdebm-850`). Only an edition member counts as a rule of the definition, so every rule of the definition fits; 03220 now takes four pages and the empty fifth instead of 36. Hits that are no member, configured rules of another edition that reuses the definition version, are paged too and count against the bound: a definition whose combined hits need more pages fails closed with `SNAPSHOT_PAGINATION_LIMIT`, as does a store that ignores `_count` and needs more pages of its own size than the bound (under the 54 pages of `sdebm-850`, 03220 at 100 per page fits in 36, while 03104 needs 56 and fails closed). Every other search keeps its limit of 20 pages. Each found member is still resolved by its own exact `Library?url=<url>&version=<version>` search, now up to eight at once (`CONFIGURED_RULE_MEMBER_CONCURRENCY`) instead of one after another; receipts, resources and the failure that ends an evaluation follow the sorted member keys as before. A definition with 3,489 configured rules thus sends six configured-rule requests plus 3,491 member searches (its 3,489 rules and the fixture's two other members), and the AC1 Account (03005, 03220, 03324) about 3,805 member searches; every configured rule used keeps its own entitlement request. The receipt of the configured-rule search records `_count`, so a writer token bound by 0.24.5 for an Account evaluated from configured rules is a conflict after the upgrade (fail closed: evaluate again). The in-memory bundle client accepts a positive `_count` on every search as a page-size request, never a filter, and still answers in one page. Known limitation: every found member adds its own search receipt and the configured-rule receipt names every hit, so the result and the writer token grow with the members; one definition with 3,489 configured rules gives a result of about 9 MB (`JSON.stringify` of the result). `tests/sdk-configured-rule-edition.test.ts` covers a definition with 3,489 configured rules on an Aidbox-like store (link-less pages, `_total` refused, `_count` honoured, default 100), deciding `allow` and `block` in six configured-rule requests (the refused `_total` request, its retry, pages 2 to 4 and the empty page 5) and 3,491 member searches, more than one and at most eight at once, with the same receipts in the same order whatever order the member searches finish in; the same store ignoring `_count` failing closed under a small edition's bound of 20 pages; 4,000 configured rules of another edition on the billed definition ignored within the bound and 20,000 failing closed beyond it; and an endless search failing closed after 20 pages for a small edition and after 54 pages for an edition of 52,469 members.

### Changed

- Publish the four npm units at 0.24.6. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer floor at `^0.15.12`, the current latest. No consumer pin moves here.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-10 from tag `v0.24.6` (landing commit `847ddbdabe8a140d452402b9ca4558a01208d651`) by release run [38065775169](https://github.com/cognovis/fhir-billing-core/actions/runs/38065775169). The four tarballs attached to the GitHub release `v0.24.6` have the same SHA-1 as the registry metadata. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.12`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.6 | `sha512-eMz6gpeHlL1shsfRFzjweEbd5ryd3uWvdNsRFrEZAC0Jflw92BjQyNKOOL+B3uMaoY3ZV2QvmTlas3PhPbc1Lg==` | `a365dbf13ba97fd138206f414a4dbca79311e29c` |
| `@cognovis/fhir-billing-rules` | 0.24.6 | `sha512-+bkkgwv+Mg5Ig1fOfAiahRSKd1HusBL1TzWyyaRmiXn8dlbv9ukBo7QzVvk4MlAEHGbr56g08nKZFwPiVHXWJQ==` | `7b5941ea5497f7bfb9579c9af54611c0124db568` |
| `@cognovis/fhir-billing-engine` | 0.24.6 | `sha512-ciZkqxY7QhVjWe40pGNmN+H+d+zOX3/SuS2iaWhcxrjJYeTKNRsVLyNMSdrNqdKch8ST1iab8C4dR68TJcfnCA==` | `8d237f078e851256ab79c9cea71adb2ea711fb3f` |
| `@cognovis/fhir-billing-sdk` | 0.24.6 | `sha512-23pJkhOcVWt+dlC0GvzuTCZyhVKMKB3HEiroMu9UDYIPZjboJOFiJ97APcqiez7JxaFaOEjPOilwXEyu0ubkVQ==` | `26ccdf0897ffbdd9ce4d43caf7b60ca1e8950d9b` |

## [0.24.5] - 2026-10-10

### Fixed

- **cognovis/fhir-billing-core#116**: An EBM evaluation with genuine billing entitlements no longer asks the tenant entitlement policy one request after another. An edition without a rule-set member is entitled by one `configured-rule` request per configured rule used (0.24.0), and the SDK awaited them sequentially: one EBM preflight for 51030+51032 made 168 sequential policy calls and took over 200 s, so a booking behind a 150 s gateway timeout failed. Now `evaluateBillingAccount`, `evaluateProspectiveCharge` and `evaluateCandidateCharges` (across all its candidates) send each distinct entitlement request to `policy` at most once per call, and ask the catalog-edition request and every rule request of an edition, and the editions of a multi-edition Schein, concurrently, at most `entitlementConcurrency` at once. The new optional input `entitlementConcurrency` (exported default `DEFAULT_ENTITLEMENT_CONCURRENCY`, 2) bounds the requests in flight to `policy` within one call; a value that is not a positive safe integer throws `BillingInputError`. Each request may wait up to about `entitlementConcurrency` times the resolver's per-request time, and the speed-up depends on the resolver serving requests concurrently: a host raises the bound only when its resolver answers concurrently and its transport timeout covers that wait (against a resolver that answers one request after another at about 1.1 s each, a bound of 8 made a 5 s capability timeout abort 164 of 168 requests). The default of 2 stays until the reference-data adapter answers faster: with adapter 0.1.25, `billing-entitlements.resolve` takes about 1.1 s per request and answers one request at a time, so the 51030+51032 preflight still takes about 165 s (187 s with 0.24.4). The bound may go up only once https://git.cognovis.de/cognovis/reference-data-adapter/issues/143 makes `resolve` fast and concurrent; the goal of a preflight below 60 s is tracked there. Every configured-rule member is still entitled by its own request (canonical, version and configured-rule digest); no request is merged or dropped, and no answer outlives the call. Verdicts are unchanged: the rule-set axis is entitled only when every rule request is, and when requests fail the evaluation fails with the failure of the first in order, edition by edition (an edition's catalog-edition request, then its rule requests, then the next edition's), whichever the policy answers first; that failure decides as soon as it and every earlier request are answered, without waiting for later ones, and the rule sets of editions admitted before it stay attested. Each answer is copied before the next request may reach the policy, the caller's input is read as given (inherited fields included, `policy.tenant` read when each request is built) and a `null` policy behaves as before. A policy may now receive further requests, of the same or a later edition, after one of them failed. Consumers need no change; a host whose policy cannot take parallel requests sets `entitlementConcurrency: 1`. The README describes this in "Entitlement requests". `tests/sdk-entitlement-requests.test.ts` covers one policy call per distinct request within each operation (a rule set two editions share), one request per configured-rule member with its own canonical, version and digest, the in-flight bound (3 of 11, the default 2), invalid bounds, a denied member and a failing member giving the sequential verdict, the earliest failure in order winning, an earlier failure deciding while a later request never answers (within an edition and across editions, at concurrency 1 and the default), an earlier edition's attestation kept, a policy that reuses one decision object, an input with inherited fields, a live `tenant` getter, a `null` policy on legacy carriers, and wall time following the bound (17 requests of 40 ms at concurrency 4 in about five rounds).

### Changed

- Publish the four npm units at 0.24.5. `@cognovis/fhir-billing-sdk` raises its `@cognovis/fhir-sdk` peer floor to `^0.15.12`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-10 from tag `v0.24.5` (landing commit `1e600e53ee8b0f1761673ee298f6dce1cf53ff0b`) by release run [38032026304](https://github.com/cognovis/fhir-billing-core/actions/runs/38032026304). The four tarballs attached to the GitHub release `v0.24.5` have the same SHA-1 as the registry metadata. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.12`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.5 | `sha512-g1eLPwq1jvG/W8bgYwZ/n5f+z4Syh4SdKfjW6Cdb9GANjcFuhXvUiqQa/via7FCFYUI0g9BtSk3bqOv1y5LAug==` | `4824b1f6bb82ce93f7550bd7f6dc5cd1369c22b2` |
| `@cognovis/fhir-billing-rules` | 0.24.5 | `sha512-WUHCn1O1TIPPD5Iqwmmh+bje9sOjmpmQyRuz+H7Ol5Tq/3oFGSMJDAQvJGNq3Mnne6hJleJ/mBlHLI2BxvS57Q==` | `8b1b3432757278cdbd89e273362c75b8db5ef80f` |
| `@cognovis/fhir-billing-engine` | 0.24.5 | `sha512-YMZjLwXP7CxtHMq69cI5Jl9nhcN7pACApMh6Qcpj4+2sdH+0P74f7Hzx3m2jSdq/r+yDvDQ6z3Q7BC7rqn3qxw==` | `abd83bd4965d653a7c8a6bc5126012d315f6d475` |
| `@cognovis/fhir-billing-sdk` | 0.24.5 | `sha512-dzDde78JYYl2Dg4KijfuteTgoVrRzwVcbit4MXq2Cys+8PdUfjUFUQ8H2Rhz2Lw1sgdG/Kr3O68uIc871Mqetg==` | `909223a85dfe2003bf8798afb19e299d2fa9d0d3` |

## [0.24.4] - 2026-10-10

### Fixed

- **cognovis/fhir-billing-core#112**: A stored ChargeItem of the evaluated Account with status `not-billable`, `aborted` or `entered-in-error` is no longer an evaluated line, so it no longer makes the whole Account `unavailable` with `SERVICE_DATE_MISSING`, with or without a service date. Such a line no longer selects a Coverage or Contract, adds no `selection.serviceDates`, contributes no coding to catalog edition resolution, has no Observation facts read through its `supportingInformation` and no native or declared facts projected, and gets no line in the engine case (`case.lines[]`), so no line verdict. Before, an undated placeholder of this kind (for example the per-Schein `not-billable` ChargeItems an adapter writes without `occurrence[x]`) kept every billable line of its Account undecided. It remains read evidence: it stays in `snapshot.resources` and `snapshot.evidence`, its search receipt is unchanged, and a prospective charge that replaces it by id still binds its version in the writer's mutation precondition. The 0.7.0 rule still holds for every evaluated line: a stored line with status `billable`, `billed`, `planned`, `unknown`, any other or no status, and every prospective charge needs a readable service date, else the result is `unavailable` with `SERVICE_DATE_MISSING`. Counting windows are unchanged (these statuses already took no place in them). An Account whose stored lines all have one of these statuses has no evaluated line: like an Account without ChargeItems it is checked at `asOf`, still passes the catalog-edition and rule-set admission gates and evaluates no placeholder line. The README states the evaluated-line rule where it describes `evaluateBillingAccount`, service dates, edition resolution and counting windows. `tests/sdk-coverage-contract-selection.test.ts` covers undated `not-billable`, `aborted` and `entered-in-error` siblings (with an unread Observation) deciding the billable line, dated siblings with a coding no edition defines and a date no Coverage covers, undated `billable`, `planned` and `unknown` siblings and an undated prospective charge still `unavailable`, equal verdicts with and without an undated `not-billable` sibling, an Account whose only stored lines are undated `not-billable`, `aborted` and `entered-in-error` lines deciding as the same Account without ChargeItems, and a prospective charge replacing a `not-billable` stored line, whose unread Observation is never read and whose version the mutation precondition binds.

### Changed

- Publish the four npm units at 0.24.4. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer at `^0.15.11`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-10 from tag `v0.24.4` (landing commit `1a420888bfef9b546df24deeecb08943d4131c7c`) by release run [38016567902](https://github.com/cognovis/fhir-billing-core/actions/runs/38016567902). The four tarballs attached to the GitHub release `v0.24.4` have the same SHA-1 as the registry metadata. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.11`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.4 | `sha512-pJCykwY2v6zsCr043jkMaRRSmD6XWNrkWnmcGegmBhlSNuUZ5bAk8JykkQg54WLeA+KwW10GMPN12OXPa9lQ6A==` | `b0ab683d5cf95b6d8098241a9bc7c2764a88b3a3` |
| `@cognovis/fhir-billing-rules` | 0.24.4 | `sha512-BCtSAvCYdtgW4gzlqpd1wNroN3LXADi3Bi7Z/bhLQ3tSzRA+fsxMwJn2+I9YJA85ea+CvF2+SNpaL74OKvnt0A==` | `b8064f0ec5780320b8c79ccff11da9e062bba2dc` |
| `@cognovis/fhir-billing-engine` | 0.24.4 | `sha512-oz/PASNu6xkV90KUerXDuOC5dx3YC5YX7+DWtEKdL7Izs5ZJZSjNAkRKcdIHqm5t/EPYm4BT9TxOHbd3i/eS2A==` | `534152138aff5d4d0166f1bcbf3ebc4fc6c33584` |
| `@cognovis/fhir-billing-sdk` | 0.24.4 | `sha512-t32lrcUT+y1sNoyn8bxQ1slc69KzB/m8ZZzK7cwmZbbXx0JSM5Wup/4wek5Jw05Urrfi0OUL/n/JSl1BZWnepg==` | `a24a015826a0b32a98705472712d9d1ab9e0e930` |

## [0.24.3] - 2026-10-09

### Fixed

- **cognovis/fhir-billing-core#106**: Billing SDK searches longer than one page read completely from Aidbox 2608.1. Its paging links name the container-internal origin (`http://aidbox:8080/fhir/...&_page=2`), which `@cognovis/fhir-sdk` refuses as a continuation that leaves the configured FHIR origin, so every search longer than one page was `unavailable` with `SNAPSHOT_MALFORMED` (`fhirSdkCode: transport`, explanation `fhir-request-failed`): every billed EBM code with more than 100 configured-rule Libraries, such as 51030 with 167, could not decide. `searchResources` still follows the store's `next` links as long as fhir-sdk accepts them, so a standard store that pages through its own continuations and ignores or rejects `_page` needs nothing else. When fhir-sdk refuses a continuation before sending it (an `FhirSdkError` with code `transport` and no HTTP status, classified from its structured fields), or when a page has no `next` link while the known total (accurate, else the largest advisory one) exceeds the results collected (Aidbox answers Library searches without paging links), the SDK requests the remaining pages itself as the same query with Aidbox's 1-based `_page` parameter and never follows a server URL for that search again. The supported store contract for that fallback is `_page` with a page size that stays the same between requests and a page past the end answered with no entries. Completeness is proven only by an accurate total the results equal, by the end of the `next` chain, or, paging by number without an accurate total, by an empty page past the end; an advisory total never ends paging by number, and the results must reach the largest one stated. The search fails closed with `SNAPSHOT_PAGINATION_INCOMPLETE` for a repeated resource (a store that ignores `_page` repeats its first page), a page that adds nothing while an accurate total is unmet, results short of the largest advisory total, and a search that states no total; with `SNAPSHOT_MALFORMED` (or the typed failure of its HTTP status) for any other failure of a `next` request, a rejected `_page` request and a malformed `next` link; and with `SNAPSHOT_PAGINATION_LIMIT` beyond 20 pages. The first request, the search receipts (which record the first page's query) and single-page searches are unchanged; paging by number without an accurate total costs one extra request for the empty page. Residual, as before: a single link-less first page whose results reach an understated advisory total is accepted as complete. The README text on search completeness states the contract. `tests/sdk-far-canonicals.test.ts` covers a same-origin cursor `next` chain with `_page` rejected (HTTP 400) or ignored, a failing `next` request without fallback, the container-internal origin falling back to `_page` and deciding as the runtime store, a rejected `_page` after that fallback, link-less pages with a larger and with an understated advisory total read to the empty page, a store that keeps answering past the page limit, and a store that ignores `_page`; `tests/sdk-configured-rule-edition.test.ts` covers a link-less configured-rule search (`identifier=...|configured-rule` with `depends-on`) with an accurate total and with `_total` refused by HTTP 500 and an exact or understated total, deciding `allow` and `block` as the unpaged store, and failing closed when the store states more results than it serves.

### Changed

- Publish the four npm units at 0.24.3. `@cognovis/fhir-billing-sdk` keeps its `@cognovis/fhir-sdk` peer at `^0.15.11`, the current latest.
- Live evidence for #106 (cognovis/fhir-billing-core#107): on a synthetic Reetfurt Aidbox 2608.1 with EBM edition `2026-10-01--2026-12-31-sdebm-850`, 0.24.2 answered `unavailable` (`SNAPSHOT_MALFORMED`, `fhirSdkCode: transport`). This release decides EBM 51030 `allow` alone and `block` (`MUTUALLY_EXCLUSIVE_CODE_PRESENT`) with 51032 stored, reading the configured-rule Library search through `_page` 2 to 7. The `CATALOG_PARTIAL` reason beside that `allow` is unrelated to #106: the reference-data adapter declares the EBM edition partial for SDEBM content it does not decode yet (https://git.cognovis.de/cognovis/reference-data-adapter/issues/127).

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-09 from tag `v0.24.3` (merge commit `d572d362ea285d67442738e9be7187a92cecf24d`) by release run [37969172686](https://github.com/cognovis/fhir-billing-core/actions/runs/37969172686). The four tarballs attached to the GitHub release `v0.24.3` have the same SHA-1 as the registry metadata. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.11`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.3 | `sha512-5UDTQInRFE5CAbORk98hG16r7YwP2jGyDwhjkEEN9KXfR9Asfph3cg7QpOyfRtLqTiHXIddSZI1Un/eUJlMcUA==` | `2b5c8e09667e8f9ca57e86a75fddbbe46714d661` |
| `@cognovis/fhir-billing-rules` | 0.24.3 | `sha512-OZUHqrKyIztgCVBmNyXoe2K20Rncyapv5c9K1gxHBsr7Nhc0oS20va8PcxxSn6sYi/dshuORnPZ9Mrbpcq0n1Q==` | `4923f4967a5d38c7e1d5ef12821b31cfbebe4ff1` |
| `@cognovis/fhir-billing-engine` | 0.24.3 | `sha512-XcjVsh5bfw0ulm+tjm//seh3SZTTwvOfBMIAuo30Hs4FkRrSeOyVVs0tVbHfH0S3UT3jLzQeYFOaYlLFU9dRjQ==` | `5a62ef6d8d6390f939915b6143c224a4f749830f` |
| `@cognovis/fhir-billing-sdk` | 0.24.3 | `sha512-gjXN21tH9PdlBHVS/GKVEjQyVKBGGL84+mmBv8IP+v6YWF4Alb4NfD13PVGHruxGmDsjeB3gdcJVNcy7Pl0i6A==` | `d15daa913f55ecb17242c2230c94c9a24c934fb9` |

## [0.24.2] - 2026-10-08

### Fixed

- **cognovis/fhir-billing-core#99**: A catalog definition whose base price component carries a numeric `factor` (points) and no `amount`, as the reference-data adapter publishes every EBM definition while no EBM point value is configured, is no longer `SNAPSHOT_MALFORMED` (`catalog-definition-price-invalid`). It is a points-only price: the amount is unknown, not zero, and no price is computed from the points. Such a line enters the engine with the new `BillingLine.unitPriceUnknown: true` and without `unitPrice`, and is decided `allow` or `block` by every rule that needs no amount (quantity limits, mutual exclusions and every class except `value-limit`). A `value-limit` gives a selected line with an unknown unit price the new `needs-review` reason `UNIT_PRICE_UNAVAILABLE` (CodeSystem `billing-reason` under `NEEDS_REVIEW`, explanation key `unit-price-unavailable`) with its rule and line, so the SDK result is `unavailable` unless another rule blocks; other lines of the rule are compared as before, and no decision is taken from a guessed amount. Results, reasons, evidence, bundle records and the writer result show no euro amount for such a line: `case.lines[]` carries `unitPriceUnknown: true` instead of `unitPrice`. A cross-Account history line no longer enters the engine with a fabricated `0.00` when its amount is unknown: its unit price is the amount of its catalog definition when the SDK read that definition and it carries one, else the history ChargeItem's own well-formed explicit `priceOverride`, else `unitPriceUnknown: true`. This covers a history line on a points-only definition and a history line of a code whose definition the SDK does not read (the SDK reads only the definitions of the evaluated Account's own codings), so a counting-scoped `value-limit` over such a line gives `UNIT_PRICE_UNAVAILABLE` instead of `allow`; before, such a line of another code was compared as zero even under a priced edition. Only `value-limit` reads a history line's price. Unchanged from 0.24.1: a definition with an `amount` (with or without a `factor`), an explicit `ChargeItem.priceOverride` (also on a points-only definition, where a `value-limit` decides on it), a base component with neither `factor` nor `amount`, a non-numeric `factor` or a malformed `amount` (`catalog-definition-price-invalid`), and several base components, points-only ones included (`catalog-definition-price-ambiguous`). Only definitions with an amount take part in the currency check, so points-only definitions neither set nor break it, and an edition of points-only definitions has no currency. README "Catalog unit prices and points-only definitions", the standalone case and engine contract sections and the GLOSSARY entry "Points-only price" record the contract. `tests/points-only-price.test.ts` covers the engine line contract (the unknown value limit, a known line beside an unknown one, a quantity limit on an unknown line, exactly one of price and marker, the standalone JSON case) and the price table with points-only entries; `tests/sdk-points-only-price.test.ts` covers block and allow on a quantity limit and a mutual exclusion over points-only definitions, the value limit `unavailable`, a quantity block beside it, the absence of any amount in the result, evidence, bundle record and writer result, an explicit price on a points-only definition, an edition that mixes priced and points-only definitions, further price components beside the base, a quarter `value-limit` over a history line of another Account whose definition the SDK did not read (through `evaluateProspectiveCharge` and bundle conformance), of the same points-only code, and with its own explicit price (block and allow), and the unchanged definition with an amount, malformed and ambiguous base components and currency conflict, on synthetic code systems and the in-memory store.

### Changed

- Publish the four npm units at 0.24.2, together with the unpublished 0.24.1 changes (#95).
- `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.11`, the current latest (raised from `^0.15.10`; the v0.24.1 release run failed on the floor gate and published nothing).
- **cognovis/fhir-billing-core#99**: Consumer effect of the line contract in `@cognovis/fhir-billing-types` and `@cognovis/fhir-billing-engine`: `BillingLine.unitPrice` becomes optional and a line carries exactly one of `unitPrice` and `unitPriceUnknown: true` (both or neither is a `BillingInputError`; a standalone case line with neither stays a malformed case). Every case that 0.24.1 accepted evaluates unchanged. TypeScript code that reads `line.unitPrice.value` from an SDK result `case` or a `BillingCase` must handle an absent `unitPrice` (an unknown amount, never zero). `CatalogPriceTable.currency` becomes optional and a table entry carries exactly one of `unitPrice` and `unitPriceUnknown: true`; `resolveCatalogUnitPrices` fills a line with a numeric-zero placeholder or the marker from its entry and leaves it unknown for a points-only entry. `BILLING_REASON_CODES` gains `UNIT_PRICE_UNAVAILABLE` and `BILLING_UNAVAILABLE_MESSAGE_KEYS` gains `unit-price-unavailable`. An SDK before this change keeps every line of a points-only edition `unavailable` with `SNAPSHOT_MALFORMED`, so it fails closed. No version bump yet.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-09 from tag `v0.24.2` (merge commit `cb54f6560fb8beb4ea00e13f6ded4ecc0e1907be`) by release run [37890394009](https://github.com/cognovis/fhir-billing-core/actions/runs/37890394009). After publication, `node scripts/verify-release.mjs --published` ran from a checkout whose tree equals the tag. It passed every published-registry check: authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, and anonymous HTTP 200 for the four public units. The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The four tarballs attached to the GitHub release `v0.24.2` have the same SHA-1 as the registry metadata. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.11`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.2 | `sha512-741bfpbPXr9iCXsyIGjeqj02nwt5ChEJSqcQTEToWxmyIwvL6ZiMCSOh5DqUhJVryySCGRhlNFgDmad+fTKrhw==` | `6e2b21e7198c0f1faf429b92a228a9dddf2d0279` |
| `@cognovis/fhir-billing-rules` | 0.24.2 | `sha512-CJV27pGwak1xqR/iMATIBIwByP/uC6/kkHUWM4R92C6sOsBSi9hQ739EPIL5fhKiiwfDv+pbHZXyPBcJvv6/pA==` | `10237ed5a9a995d3b4cc02137efff051f12a908a` |
| `@cognovis/fhir-billing-engine` | 0.24.2 | `sha512-Xt4+gGo6HHIG3G54AaRwLc8lSPUyYZvjGvmK3s0KD5sGkJuWlBZTDAdXd41RXZTsYXSBI1vWI12FbG5W6dnnIQ==` | `6d567cdf70dd9ae718db7cdb9596af312ecab1bf` |
| `@cognovis/fhir-billing-sdk` | 0.24.2 | `sha512-VUTkU+LxR3xsaGi70FPqlypj5p7dzgoajLTjqkhaglT8JU8ApIz8V3cd4OAExmRsdLsyuj+biiNSHtnXe4g2lw==` | `0b0d3fac064a53a512dcbd392812d3771ed679cf` |

## [0.24.1] - 2026-10-08

Not published: the v0.24.1 release run (37746507334) stopped at the fhir-sdk peer floor gate before publishing any unit. The tag `v0.24.1` stays unchanged; the changes below are published in 0.24.2.

### Fixed

- **cognovis/fhir-billing-core#95**: `buildBillingLibrary` no longer refuses the per-code rule completeness declaration when a configured rule names a code the edition carries no catalog definition for, as exclusion and companion lists do. A configured rule's `depends-on` links must now cover exactly the named codes that have a definition among the given `definitions`; a named code without one needs no link. A code with a system is absent when no given definition carries it in that system, a code without a system when no given definition carries it in any system. Because absence is judged against the given `definitions`, they must now be every catalog definition of the edition: the builder also refuses an incomplete `definitions` inventory, that is a `composed-of` member that is neither a given definition, a given configured rule nor the edition's one rule-set Library (new optional build input `ruleSet`, the Library itself as `configuredRules` takes Libraries), a given definition that is no member or is given twice, and a `ruleSet` that does not decode as a rule-set Library or whose `url|version` is no member or is also a definition or configured rule. A bare canonical is not accepted as the rule-set member, so an omitted catalog definition cannot be classified as it. So a rule that names a code whose member definition is left out of `definitions` can no longer be declared without its link. Every other refusal stays: a configured rule that is no member, two Libraries with one rule id, a rule of a known class without explicit codes, a missed definition of a named code, and a link to a definition the rule does not name (so a rule naming only absent codes still cannot be declared). `decodeBillingLibrary` and the SDK never assumed that every named code has a definition (the SDK searches configured rules per billed definition) and are unchanged. Consumer effect: an edition whose rules name codes outside its catalog (the full-coverage per-code publication of the reference-data adapter, cognovis/reference-data-adapter#110) can now be built with the declaration and is evaluated from its configured rules instead of staying `unavailable`; the rule decides when billed through any named code the edition carries, with its full code lists. Editions that 0.24.0 already accepted build byte-identically. `tests/rules-library.test.ts` covers the accepted declaration with an absent named code (with and without a system), its decoding and digests, the unchanged refusals and the inventory refusals (an omitted member definition, also one no rule names, a non-member or repeated definition, an undeclared or second non-definition member) and the omitted definition classified as the rule-set member (as a canonical, a ChargeItemDefinition or a configured-rule Library), beside an accepted edition with a rule-set Library; `tests/sdk-configured-rule-edition.test.ts` covers an exclusion selecting A1 and excluding A2 and an absent X that blocks A1 with A2 and allows A1 alone, and that an edition leaving a named member definition out of `definitions` cannot be built, on synthetic code systems and the in-memory store.

### Changed

- The four npm units were planned at 0.24.1 with the `@cognovis/fhir-sdk` `^0.15.10` peer; the release did not publish (see above).

## [0.24.0] - 2026-10-08

### Fixed

- **cognovis/fhir-billing-core#53**: An edition whose aggregate rule set the reference-data adapter omits as `RULE_SET_OVERSIZED` (the EBM edition) is no longer `unavailable` on every line: when it declares per-code rule completeness and has no rule-set member, the SDK evaluates the configured-rule members of the billed codes. The declaration (identifier `BILLING_RULE_COMPLETENESS_SYSTEM`, value `configured-rule-per-code`) states the publication contract: one configured-rule Library per rule, whose `depends-on` links (now one or more, unique and sorted; a single-link Library decodes as before with its digest unchanged) name the catalog definition of every code the rule names in any role (selector, excluded, required), as the new `billingRuleNamedCodes` in `@cognovis/fhir-billing-rules` returns them; the edition's `composed-of` entry of each definition with configured rules carries the new extension `BILLING_CONFIGURED_RULE_MEMBERS_DIGEST_EXTENSION`, the `billingConfiguredRuleMembersDigest` of the configured rules depending on it (the member-set digest is unchanged). An edition with a rule that names no explicit codes (a `"*"` or code-less selector) must not declare it. `buildBillingLibrary` emits the declaration only with the new `configuredRules` and `definitions` inputs, computes the extensions and refuses the declaration for a configured rule that is no member, two Libraries with one rule id, a rule of a known class without explicit codes, or `depends-on` links that are not exactly the definitions of the codes the rule names (a class Core does not know keeps the publisher's links); `decodeBillingLibrary` returns `ruleCompleteness` and each entry's `configuredRuleMembersDigest` and refuses a malformed or misplaced extension. For each billed catalog definition the SDK sends one `Library?identifier=<artifact-kind>|configured-rule&depends-on=<url>|<version>` search through the `ruleSet` profile and keeps the hits that carry the `configured-rule` artifact kind, a `depends-on` link to that definition and are `composed-of` members of the edition (a hit that is no member, such as the configured rule of another edition that reuses the definition, stays in the search receipt and is not read or used). The members found must match the definition's declared digest, and a definition without one must find none, else `DIGEST_MISMATCH` with the new explanation key `configured-rule-members-mismatch`: a member missing from the store, a changed `depends-on`, a store that answers no hit where rules are declared, and a resolved copy that no longer depends on the definition all fail closed. Each member is resolved over all its copies and must be an active, in-force carrier whose configured-rule digest matches its payload. A rule found through several billed codes is one Library and is used once; two Libraries with one rule id are `SNAPSHOT_AMBIGUOUS` (`configured-rule-conflict`, `details.ruleId`). Because a rule is found through every code it names, a patient-scoped (`day` or `quarter`) exclusion whose selected code sits on another Account's line blocks the excluded code billed here, as the aggregate rule set does. A configured-rule payload may carry `factSources`, covered by its rule digest. The rules (ordered by id) and their fact-source declarations (ordered by fact) form one rule set, `<edition url>#configured-rules|<edition version>`, admitted, compiled and evaluated as a rule-set member, so a violated quantity limit or mutual exclusion blocks with its reason and an unsupported relevant rule stays `unavailable`. The evaluation also fails closed when the edition has neither a rule-set member nor the declaration (`SNAPSHOT_MISSING`, as before), when a configured rule is not active or in force (`SNAPSHOT_STALE`), fails its digest (`DIGEST_MISMATCH`) or resolves to another artifact kind (`SNAPSHOT_AMBIGUOUS`), when two configured rules declare one fact differently (`SNAPSHOT_AMBIGUOUS`, `fact-source-conflict`), and when a search exceeds the page limit (`SNAPSHOT_PAGINATION_LIMIT`). The tenant policy is asked for every configured rule used (`artifactKind: 'configured-rule'`, its canonical, version, configured-rule digest and the edition's sources); the rule-set axis is entitled only when each one is. `selection.ruleSet` names the merged rule set (edition canonical with `#configured-rules`, edition version, merged payload digest) and lists every configured-rule Library used in the new optional `configuredRules`; `snapshot.evidence`, the search receipts and the writer preconditions bind each of them. An edition with a rule-set member, also one that carries the declaration, and an explicit `ruleSet` are evaluated as before. Four explanation keys join `BILLING_UNAVAILABLE_MESSAGE_KEYS`: `configured-rule-invalid`, `configured-rule-conflict`, `configured-rule-members-mismatch` and `fact-source-conflict`. README "Editions with per-code configured rules" and the GLOSSARY entries "Per-code rule completeness" and "Configured-rule members digest" record the contract. `tests/rules-library.test.ts` covers `billingRuleNamedCodes`, multi-link configured rules and the declaring edition's builder and codec; `tests/sdk-configured-rule-edition.test.ts` covers the per-code quantity limit, a mutual exclusion naming three codes in one Library, a rule found through its excluded code, the cross-Account same-day exclusion against the aggregate rule set, a code without rules, the edition with a rule-set member beside the declaration, the relevance search and its receipts, a server that ignores `depends-on`, a blocking configured rule of another edition on a billed definition that is ignored, a missing member, a changed `depends-on`, a moved resolved copy, a store that answers no hit, every other fail-closed case, an unsupported relevant rule, the selection record, per-rule entitlement, evidence and writer preconditions, and facts resolved from a configured rule's own declarations, on synthetic code systems and the in-memory store.

### Added

- **cognovis/fhir-billing-core#53**: The catalog-edition carrier carries the per-code rule completeness declaration as the identifier `BILLING_RULE_COMPLETENESS_SYSTEM` (`https://fhir.cognovis.de/billing-core/sid/billing-rule-completeness`) with the value `BILLING_RULE_COMPLETENESS_CONFIGURED_RULE_PER_CODE` (`configured-rule-per-code`), both exported from `@cognovis/fhir-billing-types`. `buildBillingLibrary` emits it from the optional catalog-edition input `ruleCompleteness` together with the new inputs `configuredRules` and `definitions` (`BillingCatalogDefinitionCode`), and `decodeBillingLibrary` returns it and refuses another value or a repeated identifier. It is not a manifest member: the manifest, the member-set digest and the source-set digest are unchanged. `@cognovis/fhir-billing-types` exports `BILLING_CONFIGURED_RULE_MEMBERS_DIGEST_EXTENSION`; `@cognovis/fhir-billing-rules` exports `billingRuleNamedCodes` (with `BillingRuleNamedCode`), `billingConfiguredRuleMembersDigest`, `BillingCatalogEditionMemberLink` (a decoded edition entry with its optional `configuredRuleMembersDigest`) and `BillingLibraryResourceLink`. A configured-rule Library accepts one or more unique `depends-on` links, emitted sorted. A configured-rule payload (`BillingConfiguredRulePayloadV2`) may carry the optional `factSources` of the facts its rule names, validated as a rule set's and covered by the configured-rule digest; a payload without them keeps its digest. `bundleEntitlementPolicy` entitles the configured-rule Libraries of its bundles by canonical, version and configured-rule digest. `tests/rules-library.test.ts` covers the declaration, its refusals, the factSources digest and validation, the named codes, multi-link configured rules and the declaring edition's extensions and refusals.
- **cognovis/fhir-billing-core#55**: A local pre-push gate, `scripts/praxis-store-gate.mjs`, runs the SDK against a local MVZ Reetfurt praxis store Aidbox (`cognovis/mvz-reetfurt`, resolved through `ccore repo resolve`, seed `sha256:d71e75463b722aa925440637be34f7653253b3a26b734b427ade7b129f845745`, own compose project `fbc-praxis-gate` and port 18967, credentials from the local environment, never printed). It loads the synthetic conformance corpus under the id prefix `fbcg-`, asserts every corpus case's decision, reason code and rule id over HTTP as the in-memory corpus test does, runs the six #67 reference cases against the seed's fee-schedule catalogs with their recorded decisions and reason codes, holds every call to 30 s, prints one summary table and exits non-zero naming each failing case. It writes only to a store it verified as its own (`docker compose config`, `docker inspect` and `docker compose port`: gate volume, loopback port, pinned seed image), refuses a partially running or foreign project, resets every resource of its id prefix before loading, aborts a call at the budget and fails that case by name, stops only the containers it created (`down`, volume kept, also on SIGINT, SIGTERM and SIGHUP) unless `--keep` is given, and holds a per-project lock; `--expect-fail-demo` breaks one expectation on purpose. README "Local pre-push gate" documents command, prerequisites and what the gate proves. Not part of CI and not shipped: no npm unit packs `scripts/`, so this entry needs no release.

### Changed

- Publish the four npm units at 0.24.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.10`, the current latest.
- Consumer effect: additive. Editions without the declaration and every edition with a rule-set member evaluate as in 0.23.1. An SDK before this change ignores the declaration and keeps an edition without a rule-set member `unavailable` with `SNAPSHOT_MISSING`, and an older decoder refuses a configured-rule payload with `factSources` as an unknown member, so it fails closed. `BillingEntitlementRequest.artifactKind` gains `configured-rule`: a host entitlement policy must entitle configured-rule Libraries for such an edition to decide, otherwise it stays `unavailable` with `EDITION_UNENTITLED`. The EBM edition decides only once the reference-data adapter emits the declaration and the per-rule `factSources` (cognovis/reference-data-adapter#110). No version bump yet.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-08 from tag `v0.24.0` (merge commit `29dd7686cb4d80c18dc06e60a79321134220cea2`) by release run [37728017572](https://github.com/cognovis/fhir-billing-core/actions/runs/37728017572). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree. Its prohibited-content scan first stopped on a false positive in a code comment of `packages/rules/src/carrier.ts` (`factSources` ... `payload` matched the pattern for source download code); the comment is reworded after this release. A scratch copy of the script that ignored only that comment line then passed every published-registry check: authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, and anonymous HTTP 200 for the four public units. The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.10`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.24.0 | `sha512-KrUXU4xv+dvrJCxo9wTyOE575iWjNcfXDPrFMrJ3VixNHCnpPYmG7/rDfbdLz3x7CxQKbdYSe1CkcLdt+vJnrg==` | `97820e577647272744744731d2cd0051cd151b9a` |
| `@cognovis/fhir-billing-rules` | 0.24.0 | `sha512-hhJdQF/E0ZFNfbMrEvwmBuOzp8qg8X01katRiRpP4MWwcbF/u2J3K28fuHuWVdrWd0l2LLc+jBc5sOsahxIMmA==` | `942570fc2dbfd83e1b8f141426f843e1f396770f` |
| `@cognovis/fhir-billing-engine` | 0.24.0 | `sha512-V7qxzVua+q+93yZ2NW+fCHg0SWTn+n3Z9CQ4XgTdFALh7PqBTOufCRpWrg7ryr+33rrK1seVWPDl90j/DOb2Pw==` | `2947bf909c1365859d1d855083c84877eb3731d7` |
| `@cognovis/fhir-billing-sdk` | 0.24.0 | `sha512-kp/c9jwzzAhdU8QAcEG0cpfkQ35qVUNr87Pa7YxxYyjv8OG8nLdbjSIJ7N+eh1Z2uBmdlyOg87KAdXBpqeGPOA==` | `ef487cada0be89d4268e4c4754450bc1df1a7c89` |

## [0.23.1] - 2026-10-07

### Fixed

- **cognovis/fhir-billing-core#84**: What `fhir-billing-check evaluate` (typed and `--bundle`) and `compare` print, the part shared with an external rule-set author, carries no resource or case content beyond codes, reason codes, rule ids, rule sources and identifiers. Several paths carried it before: the bundle record's `selection` named a rejected Coverage or Contract with its `status` as the resource stated it; a finding's `details.factUnit` repeated the unit of the case's own quantity fact; typed case and line ids, `resolution.codes` systems taken from case lines or facts, and the ids of foreign records in `compare` differences were printed as given; and an error message on stderr repeated a refused input value (a Bundle `type`, an unresolvable reference, a duplicate or foreign case id) or the JSON parser's excerpt of the input. Every printed field now has its own allowlist grammar, because a check for whitespace alone admits token-shaped free text such as `Mueller,Franziska;F32.1(Depression)`: a case id prints as a FHIR id or `#<n>` fallback id, a line id as a FHIR id and a rule id in `[A-Za-z0-9._:-]{1,128}`, any other value as the stable stand-in `id:sha256:` followed by the first 16 hex digits of its SHA-256, which `compare` applies to both files before keying, so raw foreign ids and printed stand-ins key alike; a resolution or evidence-level coding keeps its `system` only as an absolute URI and is dropped when its `code` is not a FHIR code; `details` keeps numbers, booleans and identifier-grammar strings without `factUnit` (so `BILLING_INPUT_INVALID` is printed without `message`); the bundle `selection` keeps only its known fields in their grammars (relative references, FHIR id versionIds, canonicals, versions, `sha256:` digests, dates) and statuses, dispositions, roles and `blockedAt` only from their code sets (FHIR Coverage and Contract status codes for rejected candidates). An error message names an input value only when it is a FHIR id, a rule id, a `#<n>` id or an `http(s)://` or `urn:` canonical, otherwise `[text]`, names a `Bundle.type` only when it is a supported type, reports invalid JSON without the excerpt, and an error that is not a refusal of the input prints `unexpected error.` without its message or a stack trace (exit 2). Billed codes are printed as given in their FHIR code grammar, inner spaces included. The library contract is unchanged: `evaluateConformanceCases`, `evaluateBundleConformance` and `bundleConformanceRecord` return the full records, and SDK results keep `snapshot.resources` and `case`. README "What the CLI output carries" states the per-field rules. `tests/standalone-output-content.test.ts` runs the built command on bundles with a free-text marker in every free-text field (Patient name, narrative, coding and reference `display`, `note`, `reason.text`, Account name and description, Coverage and Contract `type.text`, Library and ChargeItemDefinition `title`, `description` and catalog `publisher`, Observation `valueString`, Condition `note`, a rejected Coverage's `status`), on an Account the SDK cannot evaluate, on refused inputs, on `compare` of marked and foreign records, on typed cases with marker fact values, and with token-shaped free text as a Coverage status, coding system, case, line and rule id, foreign record id, Bundle type, reference and duplicate case id, and on an injected unexpected error; it finds neither text in stdout or stderr while decisions, reason codes, rule ids, sources and identifiers stay. The checked-in expected records are unchanged: their identifiers already have their grammars. The input walk that collects the text an error message must not name visits array elements one by one, so an input array of 200,000 elements gets its normal input error rather than `unexpected error.` (a spread into one call exceeded the argument limit; covered by the same test file). `scripts/verify-packed-portability.mjs` runs the installed `fhir-billing-check` in the packed consumer outside the checkout on marked bundles (free text in every free-text field, token-shaped text in a rejected Coverage status, a Condition coding system and a Patient name), marked typed cases (marker fact values, case and line ids and coding systems), `compare` against foreign records with token-shaped ids, and an unsupported Bundle type, and requires neither text in stdout or stderr, the bundle decisions of the unmarked example, and the foreign case keyed by its stand-in.

### Changed

- Consumer effect: `fhir-billing-check` output only. A case, line or rule id outside its grammar is printed as its `id:sha256:` stand-in; a `BILLING_INPUT_INVALID` finding is printed without `details.message`, a `PATIENT_ATTRIBUTE_UNIT_UNAVAILABLE` finding without `details.factUnit`; a resolution coding without a `system` that is not an absolute URI, or without the entry when its code is not a FHIR code; a selection without values outside its field grammars (for example a rejected candidate's non-standard `status`); and an error message names a free-text input value as `[text]` and an unexpected error without its text. Decisions and blocking pairs are unchanged; `compare` keys ids outside their grammar by their stand-ins on both sides.
- Publish the four npm units at 0.23.1. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.10`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.23.1` (merge commit `1989fd0283a2a68b9eab080ae9944bdee93d5658`) by release run [37639218294](https://github.com/cognovis/fhir-billing-core/actions/runs/37639218294). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.10`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.23.1 | `sha512-6jZN80ka15QVicUFjP3ZJuJoKu8SpTfI+qRI3C0qwIweGA1jWIBPhzHvegKwxU6T6OrZB/ugQ3CoEyhIMfT0Cw==` | `3114416881fb6a14f042eae5dcd3245cec9a62c5` |
| `@cognovis/fhir-billing-rules` | 0.23.1 | `sha512-V4o0od7PZ0j+iSeapYZ0tISeD6d5TAU8gAyMqQkB2xA8lRRJ9zMXGHVmRFeFVNh+n/sV/P3e/vF2rkTZmjjvCA==` | `a1354cda385bd4c48d19de2a558a0a0c636768e4` |
| `@cognovis/fhir-billing-engine` | 0.23.1 | `sha512-2MojHwUjIZt5HrO5iy3UI2Az5NqT9YqrHJMbOgEqAwppTXMrr6LYqDv4CE8oquPPky6xqxPtxjTt1flra0k/MA==` | `9e728c43c4f55e8fe2d7431ed5e823586af682d2` |
| `@cognovis/fhir-billing-sdk` | 0.23.1 | `sha512-WO3sb8KZL+j6FtqIGwYq05o3+Xo+IbsuiJDZSKZwUIFzBdkbkpBP2jIPXnXorTycXHjXcQwr6glrfO8Bz09HEQ==` | `583982bdc07aebe09bd95376f0a7ab5047555a46` |

## [0.23.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#47**: A host can run overlay rule sets, rule sets a third party maintains beside the fee schedule's own rule set (for example a practice's own deterministic check of its fee schedule), and gets each overlay's verdict with its publisher. An overlay is a native rule-set Library bound to the catalog edition(s) it applies to in two parts that must agree, as a contract rule set is bound to its Contract: the digest-covered payload member `appliesTo.catalogEditions` (a non-empty list of unique catalog-edition canonicals, `url` or `url|version`) and one `depends-on` related artifact per entry; it is never a `composed-of` member of the edition. The carrier codec refuses links that name other editions than the payload and an `appliesTo` that names both `contracts` and `catalogEditions`. The host requests overlays with the new optional input `overlays: [{ ruleSet, role? }]` (`BillingOverlayRequest`, `role` `advisory` by default or `gate`) on `evaluateBillingAccount`, `evaluateProspectiveCharge` and `evaluateCandidateCharges`; the SDK never runs an overlay it was not asked for. Each overlay is read with one exact `Library?url=...[&version=...]` search (active-copy rule of #34, active and in force on every service date), checked against the editions selected for the Schein's lines, digest-checked, entitled through the tenant policy (`artifactKind: 'rule-set'`, canonical, version, digest, publisher, no sources) and evaluated on the lines of the editions it is bound to, with the same projected case (facts, counting windows, per-line data) as the fee schedule's rule set. It inherits the catalog admission of its bound edition: a partial edition adds `CATALOG_PARTIAL` to the overlay's `allow` or `block`, an edition that is not admitted (not entitled, unknown completeness, outside its period) makes the overlay `unavailable` with the withheld reason, so a gate never blocks over catalog data its edition does not admit. A cross-Account history needed only by overlays (or only by contract rule sets) is projected only into the rule sets that need it, inside their own failure boundary: a failed history search or an unreadable history line (for example quantity -1) is their `unavailable` verdict, and the fee schedule's rule sets project the history only when they need it themselves. `url` and `url|version` requests of the same canonical url are one overlay requested twice and fail the call as malformed. The result's new `overlays` (`BillingOverlayVerdict[]`) holds one verdict per request: `ruleSet`, `role`, `decision`, `reasons` (with `ruleId`, `sources` and `evidenceLevel` of the overlay rule, `details.ruleSet` naming the overlay on every reason of a `block` or `unavailable` verdict except `CATALOG_PARTIAL`, engine-withheld reasons included, and an `explanation` on every reason of an `unavailable` verdict), `canonical`, `version`, `digest` and `publisher` (only once the overlay decoded, matched its digest and was entitled). An `advisory` overlay never changes `decision`; a `gate` overlay's `block` makes `decision` `block` (its reasons name the overlay in `details.ruleSet` and `details.overlay: 'gate'`), and its `unavailable` makes `decision` `unavailable` unless another rule set already blocks. An overlay that is not entitled (`EDITION_UNENTITLED`), applies to no selected edition (`SNAPSHOT_INCOMPATIBLE`, `overlay-edition-not-selected`), fails its digest (`DIGEST_MISMATCH`), is missing (`SNAPSHOT_MISSING`, `overlay-missing`), not in force (`SNAPSHOT_STALE`), unbound (`overlay-not-bound`) or malformed is that overlay's `unavailable` verdict with its reason and explanation and, as advisory, leaves the decision unchanged. Every overlay read is in `snapshot.evidence`, the writer preconditions, the search receipts and the new `selection.overlays` (`BillingOverlaySelection`), also on an `unavailable` result and for a copy the version selection rejects (retired or ambiguous). When only a gate overlay reaches the decision, the new `selection.decisiveOverlay` names it, and the bundle record's `ruleSet` is that overlay, with the publisher of its verdict only. A bundle record now names a rule set's `publisher` only when the tenant policy entitled that rule set in the evaluation: an edition rule set or a decisive gate overlay the policy refused (or that failed its decode or digest) has no `publisher` in the record. When a failure stops the evaluation before the rule sets are evaluated, no `selection.overlays` or `selection.contractRuleSets` entry stays `evaluated`; such an entry is `unavailable`. `evaluateBundleConformance({ ..., overlays })` evaluates the overlays on every Account, the bundle client serves their search and `bundleEntitlementPolicy` entitles an overlay of the bundles; each record lists `overlays` (`BillingBundleOverlayVerdict`), which `compareConformanceRecords` ignores. Typed standalone evaluation and the `fhir-billing-check` CLI request no overlays. Seven explanation keys join `BILLING_UNAVAILABLE_MESSAGE_KEYS` (now 133): `overlay-request-invalid`, `overlay-missing`, `overlay-not-in-force`, `overlay-ambiguous`, `overlay-not-bound`, `overlay-edition-not-selected` and `overlay-in-edition` (an edition whose rule-set member is an overlay, `SNAPSHOT_INCOMPATIBLE` with `details.unsupported: 'overlay-rule-set-member'`). README "Overlay rule sets", the GLOSSARY entry "Overlay rule set" and ADR-001 record the design. `tests/sdk-overlay-rule-set.test.ts` covers the carrier binding and its refusals, the advisory overlay that blocks a line beside an unchanged `allow`, the gate overlay that blocks and the one that cannot decide, the refusals (not entitled, another edition or edition version, digest mismatch, changed rules, link and payload that disagree, `contracts` beside `catalogEditions`, an unbound rule set, a missing and a retired overlay, malformed requests), the evidence, receipts, selection and writer preconditions, a later failure that keeps the overlay read, lines of two editions, candidate charges equal to single calls, one added request per overlay on a 3-member and a 2,003-member edition alike, the bundle record and an overlay as an edition member, and the repair cases: a malformed history line needed only by an overlay (advisory: decision unchanged; gate: a fee-schedule block stays), retired overlay copies as evidence, overlay and contract rule-set status after an early failure, the publisher of a forged Library with a tampered digest, the admission inherited from a partial, an unentitled and an unknown-completeness edition, the `appliesTo` union type, `decisiveOverlay` and the bundle record's decisive rule set, `url` beside `url|version` requests, and `details.ruleSet` on every verdict reason.

### Changed

- Consumer effect: additive at run time, with one TypeScript break. A call without `overlays` returns exactly what 0.22.1 returns, except that an `unavailable` result of a failure before the rule sets were evaluated now reports a contract rule set resolved for evaluation as `unavailable` in `selection.contractRuleSets` instead of `evaluated`. TypeScript break: `BillingRuleSetAppliesTo` is now the union `{ contracts } | { catalogEditions }`, so code that reads `appliesTo.contracts` of a decoded rule set gets `readonly string[] | undefined` and must handle `undefined`. A 0.22.x or older decoder refuses a rule set with `appliesTo.catalogEditions` as an unknown member and so fails closed; rule sets without it keep their digest. A host that requests an overlay must support the token search parameters it already supports for catalog members (`url` and `version` on Library). Every resource read only for an overlay, also an advisory one, becomes evidence and a writer precondition: its Library copies, its search receipt (an unversioned request receipts the `url` search over every version of the overlay), the cross-Account history and the fact sources it alone needs. A change to any of them, for example a new overlay version under the same `url`, therefore makes a bound write conflict and re-evaluate.
- Publish the four npm units at 0.23.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.10`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.23.0` (merge commit `757235744e51d55fc2dc5f5e01b43e784b4002f3`) by release run [37632636970](https://github.com/cognovis/fhir-billing-core/actions/runs/37632636970). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.23.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:9c37429afe5c2310f5ad19a5162a14341dd9c0715c30cbd189125a6e9624aa69`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.10`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.23.0 | `sha512-xv5/xi+YeoFomKGL/rnrzBxXA06oHQzfltY1k/aRx62RBIbCdQYbSf5r+8ULyoXMjRiELC/wHIYbwwY0A+8TZQ==` | `ba9f085d66988eab7f3d7e4c297f89304e2ba243` |
| `@cognovis/fhir-billing-rules` | 0.23.0 | `sha512-RUsToNc9SgpWLOpFDBiov5WeEPHWRbuTlx1eZny0Za0wwIfaljFK/IVnivv7spUGkK2Oq+A6Apt9vvQb0zbNgQ==` | `a59fe62157fa5ac80e7d86c905a8d743e9ab4035` |
| `@cognovis/fhir-billing-engine` | 0.23.0 | `sha512-QrNUFfukIWZb4pKC4qANbibAFnaYaRUJhWVBOJ8rEGtQizrnZVT7jibU4Fp+PDhuVqS/xCPJ5KoRuajvO27KDw==` | `9a0d968809711859e825758413ee63cbcfa65e34` |
| `@cognovis/fhir-billing-sdk` | 0.23.0 | `sha512-JMY1fCGWCwAHJX8BE+vIzLz3CIyF184vglwalZtg61uSh8CnBBWG6EPy7GwMdX6McIk0zeDPuUpBbyHAttwQcg==` | `daf6e132e0a63eb721e16330b58ce519578123e8` |

## [0.22.1] - 2026-10-07

### Changed

- Publish the four npm units at 0.22.1 with the content of 0.22.0 (cognovis/fhir-billing-core#68, typed unavailable explanations) and `@cognovis/fhir-billing-sdk` peering on `@cognovis/fhir-sdk` `^0.15.10`, the current latest (dev pin 0.15.10). `@cognovis/fhir-sdk` 0.15.10 was released after the 0.22.0 tag, so the 0.22.0 release refused its `^0.15.9` peer floor. No code or behaviour change against 0.22.0.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.22.1` (merge commit `4c5683989fc42bffe5c3e7a42d6e7f4c07c844ef`) by release run [37625906870](https://github.com/cognovis/fhir-billing-core/actions/runs/37625906870). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.22.1` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:2d1940f91bdb895606f4381661e72078c7d9f9edb648c598659b573057c1dfd7`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.10`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.22.1 | `sha512-wZ83q2IT5VcT5CSVXggAKjvD4p0JfCVqmvY9dulC7iw84HPkyfmZiSh6bXrfKx/q/13MBWt1tqIgZ1wx3mn8gQ==` | `30b348b26998546c1cc8f8d4307b1700de5bed68` |
| `@cognovis/fhir-billing-rules` | 0.22.1 | `sha512-eJZ/7+Gyh+sIqqYL4ff0URHYf8RxscePwCLuBglN14RJkA8YV2RhAe41aRvu3riudjB9L1y0ICLXvBpapNSEJw==` | `56ff2ce529f66bf505c4f4ffc8a2e5925b89bebb` |
| `@cognovis/fhir-billing-engine` | 0.22.1 | `sha512-7uyzK6NgPWcCesXOR6YyfATP81tkn0VnJSoSP+eEJU/lM4hcvP1VCglUvNDJu3uvfz6Rk8G5RpxBxY4RXvabYw==` | `59151afa22db54e29ea1cfcacfe3ba982d49cc00` |
| `@cognovis/fhir-billing-sdk` | 0.22.1 | `sha512-f60I5MVaw0pAjohb+I3vtvh/fGAihaupZIfzN2NRSl+5uRCWyEb9sLtCw1irdpkQZ6a1u/Os0UPMVS8x4i1k/w==` | `c66f6302494d639c8038f9f9b2b66e01b940d2f3` |

## [0.22.0] - 2026-10-07

Tag `v0.22.0` was never published: release run 37625276765 stopped at the fhir-sdk peer-floor test (`tests/sdk-boundary.test.ts`), because `@cognovis/fhir-sdk` latest had moved to 0.15.10. Its content is published as 0.22.1.

### Added

- **cognovis/fhir-billing-core#68**: Every reason of an `unavailable` result carries a typed, payload-free `explanation`, so a host can tell a practice user and support which input to fix without the SDK passing on error messages. `explanation.key` comes from the closed, exported set `BILLING_UNAVAILABLE_MESSAGE_KEYS` (type `BillingUnavailableMessageKey`, 126 keys): one key per failure cause the SDK raises, one per engine reason code (its code in kebab case, for example `required-fact-unavailable`), and `unclassified` for a failure it cannot attribute (for example a `BillingInputError` the engine raises while it evaluates a case). `explanation.params` (`BillingUnavailableMessageParams`) holds only identifiers passed through from the failing input, each in its grammar or dropped: `resourceType` and `id` (FHIR grammars), `canonical` (absolute URI with optional `|version`), `system` (absolute URI: a scheme, then RFC 3986 characters or IRI letters and digits) and `code` (FHIR code, so `99 99` is kept). Engine reasons routed to needs-review (indeterminate or unavailable rules, rules configured with effect `needs-review`, withheld admission reasons) carry their key without parameters, in any result, because they already name their rule by `ruleId`. The three failures of the 2026-10-07 end-to-end check are distinct: a ChargeItem without `quantity` is `chargeitem-quantity-invalid` with the ChargeItem id, a billed coding in no in-force catalog edition `billed-coding-not-in-edition` with its system and code, native carriers without an entitlement policy `entitlement-evidence-missing` with the catalog edition's canonical. Snapshot failures are keyed at their raise site, selection reasons by their code (Coverage failures name the Account), canonical FHIR client failures by their discriminant and structured `status` field, and a `BillingInputError` of the rule codec or engine by its new typed `cause` (`digest-mismatch`, `digest-invalid`, `schema-version`, `semantic-major`, `modifier-extension`, `implicit-rules`, `duplicate`), else by the SDK call that let it through; the SDK no longer reads an HTTP status or a reason code from an error message. Reason `details` built from a resource or a client failure (`ruleSet`, `catalogEdition`, `contract`, `binding`, `descriptor`, `identity`, `validationPath`, `lineId`, `coverage`) are kept only in their identifier grammar, other string details only as tokens without whitespace. Free text from a resource and error message text enter no reason, explanation or detail; `snapshot.resources` and `case` keep carrying the read resources and the engine input under their existing contract and are outside that rule. The contract rule-set failures of #46 carry their explanation inside `block` and `unavailable` results, `evaluateCandidateCharges` results carry it per candidate, and bundle conformance record findings carry it unchanged (record comparison ignores it). README "Unavailable explanations" lists every key with its parameters and cause. `tests/sdk-unavailable-messages.test.ts` covers the key set and parameter grammar, the three failures, engine reasons of each kind and their record findings, a marker string in every free-text field of the read resources and carriers (`title`, `description`, `publisher`, link `display`), in thrown error messages and canonical client diagnostics, and in Library `url`/`version`, coding `system` and `code` where the grammar drops it, the `unclassified` key, the structured-status and codec-cause mapping, and the candidate, contract rule-set (`block` and `unavailable`) and bundle record paths.

### Changed

- Consumer effect: additive for decisions and codes. Every `unavailable` reason, every needs-review engine reason and every contract rule-set failure gains the optional `explanation` member, and the bundle conformance finding type gains `explanation`; decisions and reason codes are unchanged. `BillingInputError` gains the optional typed `cause`. A consumer that compares reasons with exact equality sees the new member: `SERVICE_DATE_MISSING`, for example, now reads `{ code, details: { lineId }, explanation: { key: 'service-date-missing', params: { resourceType: 'ChargeItem', id } } }`. A `details` string that does not have its identifier grammar (free text in a Library `url` or `version`, or in a client's `descriptor`, `identity` or `validationPath` diagnostic) is now dropped, and a client error whose message names an HTTP status but whose structured `status` field does not is `fhir-request-failed` (`SNAPSHOT_MALFORMED`) without status, no longer `resource-missing`/`SNAPSHOT_MISSING` for a 404 message.
- Publish the four npm units at 0.22.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

## [0.21.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#72**: The Billing SDK derives the counting window `treatment-case` with subject `patient`. By product decision (user, 2026-10-07) one billing Account (Schein) is one treatment case (Behandlungsfall): the window holds the evaluated Account's own counting lines of that patient, the prospective charge and stored lines with status `billable` or `billed`, with the patient taken from `ChargeItem.subject`, else `Account.subject`, as for the other windows. Lines of the patient's other Accounts never count in it, also in the same quarter, and a rule set whose counting scopes are only `treatment-case`/`patient` (or `session`/`patient`) sends no `ChargeItem?patient=...&occurrence=...` history search. A line without a patient stays unplaced, and so does a stored line whose `account` also references another Account (or an entry the SDK cannot assign): its treatment case is ambiguous, so a treatment-case rule it takes part in is `unavailable` with `COUNTING_SCOPE_UNAVAILABLE`, while other windows place it as before. `treatment-case` with any other subject, and every scope with a `qualifier`, stay `unavailable` with `COUNTING_SCOPE_UNAVAILABLE`. `tests/sdk-counting-windows.test.ts` covers the block of a second line on the same Account, the allow beside a line on another Account of the same quarter, the excluded statuses, the absent history search, the unsupported subjects and qualifier, a stored line on two Accounts, a rule set mixing `treatment-case` and `quarter` limits beside a billed and an unassigned history line, and `evaluateCandidateCharges` in the same window. README lists `treatment-case` among the windows the standalone bundle check derives.

### Changed

- Consumer effect: a rule scoped `treatment-case`/`patient` now decides (`allow` or `block`, for example `QUANTITY_CAP_EXCEEDED` for a second line of a once-per-case code on the Schein) where 0.20.0 returned `unavailable` with `COUNTING_SCOPE_UNAVAILABLE` whenever it applied to a line. Every other window, subject and qualified scope is unchanged, and so is the history search of `day` and `quarter` windows. README "Counting windows" records the decision and its source in the window table.
- Publish the four npm units at 0.21.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.21.0` (merge commit `e33ad6e2ddaaaa38a7e4355afc844d0333e62de6`) by release run [37619705756](https://github.com/cognovis/fhir-billing-core/actions/runs/37619705756). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.21.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:a8bba1f22573ce0f0734249a0b20ff22b5a448c0940ce2928f00ab5a65a6c229`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.21.0 | `sha512-iU0E9Kurb+7Uxog7pM3uS1+1X6jgQqCAf9fwLs8V3a2sihasxhW9WUr0KflVeDyQQpcK4xSW6N/tM1fHnm9iMA==` | `5cd554e02fba80135b309abd4a02867db8ac9e6d` |
| `@cognovis/fhir-billing-rules` | 0.21.0 | `sha512-lGOYTeOm1lGuAlhLOw3PocovNNXTQcNgQn8koNvEY7hTL6K4VAG9XW4ijUMB8L7yrSRqipTfjyMt+/jTM9fODA==` | `4e9c1752664712324414af59d833afe512bf23ab` |
| `@cognovis/fhir-billing-engine` | 0.21.0 | `sha512-HMi7jdTvPMdTFwUngatBcJcrOvEdW5QjHXY/jfoRHqnCAX5sjsRCHVTU/3rTO1HJFWBtdT6xH3B8rBvtRw3ung==` | `29a853356febfc3bafff7c7566bad96bb25f1675` |
| `@cognovis/fhir-billing-sdk` | 0.21.0 | `sha512-0ilrOopBg4PYWlLyRQ4lXHuGCShuwexFQbuqWGpj+JVLBUiePa5/8Jy/s+gtgOiyLTpAuZZVD2MZvjZ1PoNtgg==` | `37bb3964d3f9e12aa5568145e5b7b596262fcacc` |

## [0.20.0] - 2026-10-07

### Fixed

- **cognovis/fhir-billing-core#67**: An evaluation reads only the catalog members the billed lines need, so its FHIR requests no longer grow with the catalog edition's size. Every call used to search every `composed-of` member twice (ChargeItemDefinition and Library by `url` and `version`): 2 x members + 8 requests whatever was billed. On the Reetfurt praxis store one GOAE line (edition of 5,689 members) took 11,386 requests and 220 to 238 s, one GOZ line (431 members) 869 requests and 16 to 20 s, about 95 % of the time in those member searches.
  - Rule set: one `Library?identifier=<artifact-kind>|rule-set` search through the `ruleSet` profile, sent once per evaluation and shared by every edition, names the members whose `url|version` is in the edition; each is resolved over all its copies (below) and is the rule set only when the resolved copy carries the `rule-set` artifact kind. None is `SNAPSHOT_MISSING`, several `SNAPSHOT_AMBIGUOUS`, as before. A `url` or `url|version` selector reads that one member as a Library; a Library id selector is matched against the native rule-set members of the same search. A legacy rule set without the artifact-kind identifier is still reachable only through an explicit selector; an id selector that names no native rule-set member resolves every member as 0.19.0 did, over its ChargeItemDefinition and Library copies, and a member without any copy is `SNAPSHOT_MISSING`.
  - Catalog definitions: the billed coding's `ChargeItemDefinition?code=system|code` search (the one edition selection uses), sent once per coding and evaluation, names the members whose `url|version` is in the edition; each is resolved over all its copies and counts only when the resolved copy carries the billed coding. A coding without one is `SNAPSHOT_MISSING`, with several `SNAPSHOT_AMBIGUOUS`, as before. The member-set digest is still checked over the whole `composed-of` list.
  - Every used member is resolved over all its copies with one exact `url`+`version` search of its own type (ChargeItemDefinition or Library), receipted and sent at most once per evaluation, with the active-copy rule of #34: a single hit whatever its status, several hits the single `active` one, two or more `active` ones `SNAPSHOT_AMBIGUOUS`, several without an `active` one `SNAPSHOT_STALE`. A copy the discovery search does not match takes part: an active copy of the billed definition with another code, or an active copy of the rule set relabelled as a configured rule, is `SNAPSHOT_AMBIGUOUS`; a billed code only on a retired copy beside an active copy with another code is `SNAPSHOT_MISSING` for native and legacy editions, as in 0.19.0. A member of known type is never searched as the other type.
  - `tests/sdk-evaluation-cost.test.ts`: one billed line on a 201-member and a 2,001-member synthetic edition (definitions, one configured rule per definition, one rule set) takes 11 requests on both (409 and 4,009 with 0.19.0), with the decision, reasons, selection, evidence and writer preconditions of the billed members equal to the results recorded from the 0.19.0 source (`tests/sdk-evaluation-cost-0.19.0.json`); explicit `ruleSet` selectors take 11 (id, `Library/{id}`) or 10 (`url`, `url|version`) requests on both as well. `tests/sdk-member-resolution.test.ts` covers the copies the discovery search does not match, the legacy member without a copy and the single rule-set search of a two-edition Schein.
  - Praxis store (same seed): one GOAE line (GOAE 3500 at 1.4) takes 14 requests and 0.6 to 1.0 s instead of 11,386 requests and 220 to 238 s, one GOZ line (GOZ 2060 at 2.5, with one stored line) 15 requests and 0.6 to 0.9 s instead of 869 requests and 16 to 20 s, with the same decisions and reason codes.

### Added

- **cognovis/fhir-billing-core#67**: `evaluateCandidateCharges({ ...EvaluateBillingAccountInput, candidates })` checks several candidate ChargeItems against one Account in one call (types `EvaluateCandidateChargesInput`, `CandidateChargesResult`, exported from the SDK root). Each candidate is evaluated as the only addition to the Account's stored ChargeItems, never with another candidate; `results[i]` is exactly what `evaluateProspectiveCharge` returns for candidate `i` alone, its own mutation precondition included, and `evidence` and `searches` are the union of every candidate's evidence and receipts. Each distinct FHIR read, search and page and each distinct entitlement request is sent once for the call, a failure included: a read only one candidate needs fails that candidate, a failed shared read makes every candidate that reaches it `unavailable` with the same reason. Only classified failures stay local to a candidate (a snapshot failure, a `BillingInputError`, a canonical FHIR client failure), as they become `unavailable` in `evaluateProspectiveCharge`; any other error rejects the whole call, as it rejects the single call. Profile models a descriptor's `from` returns (objects with `toResource`) are not cloned; each candidate gets a clone of the model's plain resource. `tests/sdk-candidate-charges.test.ts`: ten candidates on two editions (allow, block, unavailable) equal single calls over the test store, the bundle client and an Account descriptor returning `toResource` models, and take 23 requests (the first candidate alone 13, two definition reads per further code; 100 as ten single calls).

### Changed

- Consumer effect: decisions, reasons, selection records and the evidence of every edition, rule set and billed definition are unchanged. Configured-rule Libraries are no longer read and no longer appear in `snapshot.evidence` or the writer preconditions: #38 bound them only because reading every member made them decide which member was the rule set; the rule-set search decides it now, and its receipt binds every rule-set Library it returned. The search receipts change shape: a `url`+`version` receipt only for each used member (the rule set and each billed definition), one `identifier=<artifact-kind>|rule-set` Library receipt (it lists every rule-set Library of the store, so adding or changing any rule-set Library makes a bound writer snapshot conflict and re-evaluate) and one `code` receipt per billed coding also when the edition is explicit or the only one in force. A writer that compares receipts must re-run the searches of the result it holds, as before. An unrelated member that is missing or has conflicting copies no longer makes the evaluation `unavailable`, because it is not read (except on the legacy id-selector path, which reads every member as 0.19.0 did); the member-set digest still binds the whole membership. The host's FHIR server must support the token search parameters `identifier` on Library and `code` on ChargeItemDefinition, which the SDK already required for native edition and contract rule-set discovery and for edition selection by coding.
- README documents the cost model (what a call reads and how it scales), the member reads, the configured-rule evidence change and `evaluateCandidateCharges`; ADR-001 records why edition membership stays the authority while only the needed members are read.
- Publish the four npm units at 0.20.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.20.0` (merge commit `ec3df0df6947ef94fa98c63789fe9495351ddb60`) by release run [37617956129](https://github.com/cognovis/fhir-billing-core/actions/runs/37617956129). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.20.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:272d2a57aa40f7320313d7edec27f620952aa2d0554f6b09033b6f30a6fd9a86`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.20.0 | `sha512-gd/GS0Z+sMopzEEBSiHhxqKfnEE8sD6ZbQYxjmYs/SAA8g6KwrSbe7DmIcHtRxKnVi79/jK6y+4CYNlFeHAqCA==` | `7ee855a13cf3c869e933630a744ff6055be2044b` |
| `@cognovis/fhir-billing-rules` | 0.20.0 | `sha512-gJyuJ9hDM5H5ow1hDYpzT8qOhPVlZYMv+SU7jfcgHB2fXXDVrsHSoy2LJIxEBcjwxjrFr2FOYCkPJ5UQtBaW/g==` | `8293462f50f636e11386f2112656c3fafb12abae` |
| `@cognovis/fhir-billing-engine` | 0.20.0 | `sha512-zPbU0rUZwEBQYHXkaFkFX9dvndgtpXSyOidrrqFxxlSCFF1VgghwR1a1x5oLU/YF+PG2U9Hq67Vjp/VN+I9A9w==` | `a590d5741583b5f7c077732c666da80ccf111d00` |
| `@cognovis/fhir-billing-sdk` | 0.20.0 | `sha512-vOXMjuXDS2ACtaJkLMXW5SutynUXcMfrtW2AAAc4prN2IriRsh21HyOH0D8M0kA/mGvtXOAHAuxEDEgd9w0uIg==` | `0b1e0c3d78a3b783bde21ae53558cb5163daed2b` |

## [0.19.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#46**: The Schein's selected Contract brings the rule sets that decide whether a code is allowed under that Contract, beside the fee schedule's rule set. Reimbursement and tariff coverage are not the SDK's question and stay out.
  - Binding: a contract rule set is a native rule-set Library with one base R4 `relatedArtifact` `{ type: 'depends-on', resource: '<Contract canonical>' }` per Contract (a `Contract.url` or `Contract.instantiatesUri` value, optionally `|version`) and the same Contracts in the new optional payload member `appliesTo: { contracts: [...] }` (`BillingRuleSetAppliesTo` of the types package; non-empty, unique, absolute canonicals). `defineBillingRuleSet`, `decodeBillingRuleSet`, `buildBillingLibrary` and `decodeBillingLibrary` validate it; the codec admits `depends-on` links on a rule-set Library only when the payload declares `appliesTo`, and then exactly one per Contract, naming it as written, and refuses any other link or a link and payload that disagree with a `BillingInputError`. `BillingRuleSetLibraryInput.relatedArtifacts` admits those `depends-on` links.
  - Digest: the rule-set digest input is `{ schemaVersion: 2, rules, factSources?, appliesTo? }`, available as `billingRuleSetDigest` of the rules package; canonical JSON drops an absent member, so every published digest is unchanged (checked against the synthetic dental fixture), and a changed binding changes the digest. `BillingRulePayloadV2.appliesTo` admits `undefined` for that reason. The engine's standalone typed path digests bare payloads the same way.
  - Resolution: after Coverage and Contract selection the SDK searches `Library?identifier=<artifact-kind>|rule-set&depends-on=<identity>` through the `ruleSet` profile for each canonical identity of the selected Contract, and `depends-on=<identity>|<version>` as well when the Contract states a `version` (for servers that match canonicals literally), and records each search in the receipts. A hit is bound when a `depends-on` link names the identity without version or with the Contract's version; a link to another version does not bind, and a versioned link of a Contract without version is `unavailable` (`SNAPSHOT_INCOMPATIBLE`). Every bound Library is evidence and in the selection record as soon as it is read. A failed search is the Contract's `unavailable` contribution (the failure's code, `details.contract` naming the canonical searched): the remaining searches stop, receipts and Libraries read so far stay, rule sets already found are still evaluated, and a fee-schedule `block` stays a `block`. Among the bound Libraries of one canonical, the one `active` and in force on every service date is evaluated and the others are `ignored`; none in force is `unavailable` (`SNAPSHOT_STALE`), never skipped, and several are `SNAPSHOT_AMBIGUOUS`. The evaluated one is decoded, digest-checked and entitled through the tenant policy (`artifactKind: 'rule-set'`, canonical, version, digest, publisher, empty `sources`). One that cannot be used is `unavailable` with its reason (`SNAPSHOT_MALFORMED`, `DIGEST_MISMATCH`, `SNAPSHOT_UNAUTHORIZED`); one the policy does not entitle is `unavailable` with `EDITION_UNENTITLED`, unless a rule blocks.
  - Evaluation: each contract rule set evaluates every line of the Schein after the fee schedule's rule sets, with its own native and declared facts and supplemental information per line (each line takes only its unit price from its edition), the same Observation facts, Contract identities and counting windows, and an admission on its own artifact (its rule-set axis and a neutral catalog axis of its own identity, so a withheld catalog edition is reported by that edition only). A failure while its facts are read or it is evaluated is its own `unavailable` contribution and never stops the other rule sets; so is a failed cross-Account history search that only contract rule sets need (when an edition's rule set needs the history, its failure makes the result `unavailable` as before). Its decision combines with the fee schedule's rule sets: any `block` is `block`, otherwise any `unavailable` is `unavailable`, otherwise `allow`. Every reason of a `block` or an engine-decided `unavailable` names its rule set when a contract rule set takes part (`details.ruleSet` and `details.catalogEdition` for an edition's, `details.ruleSet` and `details.contract` for a contract rule set's). The selection record gains `contractRuleSets` (`BillingContractRuleSetSelection`: `canonical`, `version`, `payloadDigest?`, `contract`, `status` of `BillingContractRuleSetStatus` `evaluated`, `unavailable` or `ignored`), present when the Contract has a bound Library, also on `unavailable`, and `decisiveContractRuleSet` when no edition's rule set reaches the result's decision; every contract rule set read and every resource read for its facts is in `snapshot.evidence` and the writer preconditions.
  - A catalog edition whose rule-set member declares `appliesTo` is `unavailable` with `SNAPSHOT_INCOMPATIBLE` (`details.unsupported: 'contract-rule-set-member'`).
  - The bundle client serves `depends-on` on Library (a canonical matches links with any version or none, `canonical|version` only that link) and fails a value list, an empty value or a second `|`; `bundleEntitlementPolicy` entitles a supplied contract rule set like any rule set. The test store `createMemoryTransport` answers `depends-on` the same way.
- The synthetic conformance corpus gains a selective contract with a contract rule set that does not permit `C-QTY`, a case it blocks although the corpus rule set allows it and a case that keeps the corpus verdict; the server-equality oracle compares both over the bundle client and the paged test store. `tests/sdk-contract-rule-set.test.ts` covers the block (AC1), another and an unbound Contract equal to the result without any contract rule set and to a result recorded with the published 0.18.0 SDK (AC2, `tests/sdk-contract-rule-set-0.18.0.json`), unentitled and digest-mismatched rule sets with and without a fee-schedule block (AC3), selection, evidence and receipts (AC4), per-line supplemental information and `patient.age` in a contract rule, a fact read failure, a failed contract search and a failed history search only a contract rule needs beside a fee-schedule block, evidence kept when a later search fails, versions not in force, withheld catalog editions, literal and filter-ignoring servers (new `dependsOn` mode of `createMemoryTransport`), the decisive contract rule set, versioned bindings, `instantiatesUri`, binding mismatches, ambiguity, digest stability and the bundle client search.

### Changed

- Consumer effect: a host whose selected Contract has no bound contract rule set sees the same decision, reasons, selection record, case and evidence as with 0.18.x; the receipts gain one `Library` search per Contract identity (two when the Contract states a `version`), which a writer snapshot must repeat. Its FHIR server must support the Library search parameter `depends-on` with a canonical value; a server that ignores it answers a wider search, whose hits without a matching link are left out. A Contract with a bound rule set can now `block` a code the fee schedule allows, or make the result `unavailable` when its rule set cannot be used or is not entitled; the host's tenant policy receives rule-set entitlement requests for contract rule sets with empty `sources`. Producers bind a contract rule set with both parts, the `depends-on` link and `appliesTo`. A 0.18.x or older evaluator refuses a rule set carrying `appliesTo` as an unknown payload member (`BillingInputError`; the SDK returns `unavailable`) and so fails closed until it is upgraded.
- Consumer effect (type): `BillingRuleBlockReasonCode` now includes the snapshot failure codes (`BILLING_SNAPSHOT_FAILURE_CODES`), because a rule `block` can carry a contract rule set's failure beside the blocking reasons. A consumer that switches exhaustively over the reasons of a rule `block` must handle them.
- README documents contract rule sets (binding, resolution, combination, what they are not); GLOSSARY defines contract rule set; ADR-001 records why the binding lives on the rule-set carrier and keeps Core country-neutral. Standalone typed evaluation evaluates the one rule set it is given and selects no Contract.
- Publish the four npm units at 0.19.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.19.0` (merge commit `1dc6aeb5768c5b0befb7d8fd5fc6010cf76fed32`) by release run [37611291395](https://github.com/cognovis/fhir-billing-core/actions/runs/37611291395). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.19.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:28a6cfb8df4b747e3cf35ee4ab9df192773826f09cffeffdbb516fa1ec52454f`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.19.0 | `sha512-f/wBce0IoygTICjt5CSEtbGdim+Fs0cGGVfeNmoG6S3WhWirqKblo0lOOmW3BxOPrBZrhl96rRzfqFaU1Uddog==` | `1dd829b814f5e6340162fec06fae2c06ccb7757b` |
| `@cognovis/fhir-billing-rules` | 0.19.0 | `sha512-tn6KOTPByNwrhTJ+ftnO7lm/pzy8EVzvy0tOFE+Z5fALQkI+A1Sw+pTxFFD22Q0ZRPXnzyWiX8XxT8/Kin59Mw==` | `293b80a152ba2afb39e37090b3cbd6c54a01a18f` |
| `@cognovis/fhir-billing-engine` | 0.19.0 | `sha512-E18AYGli21FvzQ70HWf8gYyx71G7DVxcGxhSFulO05BqbjIwMe8vyz/8+FOHSyq6dE7vg9+IeIAeao4O6BwF5Q==` | `b0c25909323f1127ee52a45faea27c73d0779c10` |
| `@cognovis/fhir-billing-sdk` | 0.19.0 | `sha512-JYyqA/b9GEkemHgq7pOPJi9pSVqU0j8EXElwfFmGsiSvwTif7F00DdF3y49DPLxdQUkpkP8TWDNGZ0SBe7pAUg==` | `4a9656b094d6fb5349d6353b547798616f20e509` |

## [0.18.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#51**: The SDK reads the patient, the lines' Encounters and diagnoses and the billing doctor from FHIR itself, so patient, diagnosis, setting, provider and authorization rules decide without host-supplied facts.
  - Native facts (`BILLING_NATIVE_FACT_NAMES` of the types package, re-exported from the SDK root with the type `BillingNativeFactName`): `patient.age` (whole years on each line's service date, its written calendar date as in selection, from a full `Patient.birthDate` of the single Patient in `Account.subject`, as `{ value, unit: 'a' }`; a year or year-month birth date is `source-unavailable`, a 29 February birthday is reached on 1 March of a common year), `patient.gender` (`Patient.gender`), `encounter.class` (`system|code` of the line's `ChargeItem.context` Encounter), `diagnoses` (one `{ code, system, clinicalStatus?, verificationStatus? }` entry per coding of each `Encounter.diagnosis.condition` Condition of the line's Encounter; an Encounter without a diagnosis list is `source-unavailable`, because Conditions may link only through `Condition.encounter`, which the SDK does not search; an `entered-in-error` or `refuted` Condition and a Condition of another Patient contribute nothing) and `provider.qualifications` (one `{ group: <coding system>, member: <code> }` entry per `PractitionerRole.specialty` and `Practitioner.qualification.code` coding of the line's single billing doctor `ChargeItem.performer.actor`; qualifications outside their period at the service are left out; an inactive Practitioner, an inactive or out-of-period role is `source-unavailable`; role and qualification periods use the bound rules of Coverage and Contract selection, so a bound with a zoned time compares as an instant against a zoned service time, and a timed bound on the date of a service it cannot be compared with leaves the doctor `source-unavailable`). Facts belong to the Account's Patient: a line whose `ChargeItem.subject` names another Patient gets no patient facts, and an Encounter that is `entered-in-error`, `cancelled` or of another Patient gives no facts.
  - `BillingSnapshotProfiles` gains the optional descriptors `patient`, `encounter`, `condition`, `practitioner` and `practitionerRole`. The SDK reads such a resource, by literal relative reference through its descriptor, only when a rule of the selected rule set names a fact from it; without the descriptor, through another reference form, or when the server does not have it, the fact is `source-unavailable` and the rule `unavailable`. Another read failure makes the evaluation `unavailable`. A resource with a `modifierExtension` or `implicitRules` is not read for facts. Every resource read for a fact is in `snapshot.evidence` and the writer preconditions; the reads add no search receipt. `evaluateBundleConformance` passes base R4 descriptors for all five.
  - Fact-source declarations: the rule-set payload accepts the optional top-level `factSources`, a non-empty array of `BillingFactSourceDeclaration` `{ fact, from, path, valueAs?, perBilledCode?, absent? }` (`from` one of `BILLING_FACT_SOURCE_ORIGINS`: `patient`, `coverage`, `account`, `encounter`, `performer` (the billing doctor's Practitioner, also reached through a PractitionerRole actor's `practitioner`, with only the qualifications valid on the service date) and `performer-role` (the PractitionerRole actor); both performer origins need the doctor valid on the service date like the native fact). `path` is a restricted grammar of element names (never `coding`, `extension` or an `Object.prototype` member name; steps read own JSON members only), `extension('<url>')` steps and a final `coding('<system>')` filter, parsed by the new `parseBillingFactSourcePath` of the rules package; `valueAs` is `code` (default), `system|code` or `boolean-present`; `perBilledCode` makes the fact a per-line boolean, true when a reached coding's code equals the line's billed code (for a doctor's approval per billed code), and a line billed in another system than `perBilledCode.system` is `source-unavailable` before any absence handling; a path that reaches nothing leaves the fact `source-unavailable` unless `absent: 'known-absent'`. `defineBillingRuleSet`, `decodeBillingRuleSet` and the rule-set Library codec refuse an empty array, an unknown key, an unknown `from` or `valueAs`, a malformed path, a fact name with `|`, a native or duplicate fact name, and `perBilledCode` with `valueAs` or without a final coding filter with a `BillingInputError`. Core contains no jurisdiction's canonical; the declarations travel with the rule set.
  - The rule-set digest input is `{ schemaVersion: 2, rules, factSources }`; canonical JSON drops an absent `factSources`, so every digest published before is unchanged, and a changed declaration changes the digest. `BillingRulePayloadV2.factSources` admits `undefined` for that reason.
  - Line facts in the engine: `BillingLine.facts` holds facts of one line. `patient-attribute-constraint`, `setting-constraint`, `prior-authorization-required`, `diagnosis-requirement`, `provider-eligibility` and `accompanying-information-required` decide a line that states its own value for the rule's fact, a `requiredFacts` name or the `exceptWhen` fact alone on its values, and a finding without a line then names it (the SDK states each Observation fact such a rule's `requiredFacts` or `exceptWhen` names per line, from the line's own Observations or as `not-supplied`, so another line's Observation never satisfies or exempts it); lines without one are evaluated together on the case fact as before. `BillingLine.information` holds a line's own supplemental information: when present, `accompanying-information-required` reads only it for that line, and a name it lacks is `not-supplied`. Both are validated like case facts, also in standalone cases. A case without them evaluates exactly as before.
  - Per-line projection: the SDK projects per-line native and declared facts (`patient.age`, `encounter.class`, `diagnoses`, `provider.qualifications`, declarations from `encounter` or `performer` or with `perBilledCode`) onto each line; the case-wide fact holds the value every line shares, else `source-unavailable`. When the rule set has `accompanying-information-required` rules, each line carries `information` from its own `ChargeItem.supportingInformation` Observations, so an Observation on another line of the Schein no longer satisfies the rule for this line; `ChargeItem.note` is not read. Observation facts stay merged case-wide for every other class; a name that separate lines give different values is `source-unavailable` case-wide instead of failing the evaluation as `SNAPSHOT_AMBIGUOUS`, while different values on one line still fail it.
  - The bundle client follows `Encounter.diagnosis.condition` and `PractitionerRole.practitioner` like `ChargeItem.context` (resolved to `Type/id` when it can be, an unresolved `urn:uuid` fails the load), so it never answers less than a server for the new reads.
- The synthetic conformance corpus gains a native or declared variant rule for each class whose facts moved to FHIR with #51 (`patient.age`, `encounter.class`, a declared `schein.type` on `Account.type`, a declared per-billed-code `authorization.grant` on `Practitioner.qualification`, `diagnoses`, `provider.qualifications`) and 15 cases driven by Patient, Encounter, Condition, PractitionerRole and Practitioner resources with expected decisions; the server-equality oracle compares them over the bundle client and `createMemoryTransport`. `tests/sdk-fact-projection.test.ts` covers the age boundary (17 the day before the 18th birthday, 18 on it and the day after, partial birth dates), provider and declared approval, diagnoses, declared Schein type, encounter class, line-scoped supplemental information, evidence, digest coverage and malformed declarations. The test descriptors include the five new ones.

### Changed

- Consumer effect: for a rule set that names no native or declared fact and has no `accompanying-information-required` rule, decisions, reasons, evidence and the projected case are unchanged, and no new resource is read, except that Observations of separate lines with different values for one name no longer make the evaluation `unavailable` (`SNAPSHOT_AMBIGUOUS`): only rules reading that name are `unavailable`. A rule naming `patient.age`, `patient.gender`, `encounter.class`, `diagnoses` or `provider.qualifications`, which was `unavailable` without a host-supplied fact, now decides from FHIR when the host passes the new descriptors; a host that passes none keeps the `unavailable` result. A rule set with `accompanying-information-required` rules now reads supplemental information per line: information on another line no longer satisfies the rule for a line, which is `unavailable` (`REQUIRED_FACT_UNAVAILABLE`) for that line instead of `allow`. Producers (the reference-data adapter and external rule-set authors) ship jurisdiction-specific facts as `factSources` with their rule sets. A 0.17.x or older evaluator refuses a rule set carrying `factSources` as an unknown payload member (`BillingInputError`; the SDK returns `unavailable`) and so fails closed until it is upgraded; a rule set without declarations keeps its digest and decodes on both. A consumer that deep-equals whole cases sees the new `facts` and `information` members on lines and the new case facts when a rule names them.
- README documents the facts the SDK reads (native facts with their FHIR source elements, declared facts and their grammar, per-line facts and supplemental information); GLOSSARY defines native fact and fact-source declaration; ADR-001 records why declarations keep Core country-neutral.
- The error for missing or stale IG build output also names `fhirscripts install --config-file`, which a fresh checkout needs before `npm run fhir:publisher` can build. No package change.
- Publish the four npm units at 0.18.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.18.0` (merge commit `356ee53dc5863b7c58ff9024902ba19161e74dd6`) by release run [37605663386](https://github.com/cognovis/fhir-billing-core/actions/runs/37605663386). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.18.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:03ba8e116e1ac4211f7fa95cef67a9fe478e9bb617286153afc1f95d41d6ba7c`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `cognovis-fhir` 2026.10.4 refuses this tree's `scripts/fsh-source-fingerprint.mjs` as an unbounded IG Publisher start, because its rebuild hint names `input-cache/publisher.jar`; the IG build therefore ran with the `v0.17.0` version of that file, which differs only in that hint, and the tag version was restored before the verification. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.18.0 | `sha512-Xy49vIk2yNVLSsuSdOr9+fMCNyX7KHtbctZLXhtzORDFNgsdbBcaE+hanpLvezC1qGcBajhZ+MteV7bXNJOsow==` | `d20aa02926b7ba2aa027efc0ac4977f9c8e11842` |
| `@cognovis/fhir-billing-rules` | 0.18.0 | `sha512-X8rRKkHSBZB8qL8zPWpc6TuRyfGCviR+LqreiekkfIG5Feq5W42+cHmUVDSfCMtURM0a0inPGbSAIBjco6lHWg==` | `bf68afd8d0e06829293fbc8628780dd465a8ff2e` |
| `@cognovis/fhir-billing-engine` | 0.18.0 | `sha512-7iPY0nu51BNZ58ZsYvWvK1lVnn/r8cHWObndrr8lt9J1eJggzhVbljiVWX7IzfUhcMgnupLX8xHphMQz8DRHJw==` | `233acb68a5a5aabc122e665da975d65328a60e01` |
| `@cognovis/fhir-billing-sdk` | 0.18.0 | `sha512-R8i4fZexd89Dgz1SB0iGutjMCgMqDk5lJKjbQjg1YQRb+hLgipnRLbzNp3/98SL2E+GmNuHEm+yHI/2mfPJtXQ==` | `c9b912387da206b36815eda50d1057574f26771e` |

## [0.17.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#45**: Rule provenance and the rule-set publisher.
  - `BillingRule.provenance` (payload schema 2, optional): `sources`, a non-empty list of `BillingRuleSource` (`kind` one of `BILLING_RULE_SOURCE_KINDS`: `statute`, `fee-schedule`, `contract`, `court-decision`, `authority-statement`, `commentary`, `author-assessment`; non-empty `citation`; optional `uri`; optional unique `codes` naming the fee numbers a source concerns), `evidenceLevel`, a `Coding` whose system the rule-set author chooses (Core defines no scale), and an optional `note`. Exported from the types package as `BillingRuleProvenance`, `BillingRuleSource`, `BillingRuleSourceKind` and the runtime list `BILLING_RULE_SOURCE_KINDS`; the SDK root re-exports the types and `Coding`.
  - `defineBillingRuleSet`, `decodeBillingRuleSet` and the configured-rule and rule-set Library codecs accept `provenance` and refuse an unknown key in it, in a source or in the evidence level, an empty `sources` list, an unknown `kind`, an empty `citation`, `uri` or `note`, a malformed `evidenceLevel` and empty, blank or duplicate `codes` with a `BillingInputError` naming the rule id. `defineBillingRuleSet` (and so `compileRuleSet`) now also refuses an unknown top-level rule key with the permitted list the carriers use, so a misspelled `provenence` fails on the typed API too. The rule-set digest covers provenance, so a changed citation is a new rule-set version. Provenance never changes evaluation.
  - Every reason a rule with provenance produces carries that rule's `sources` and `evidenceLevel`, as stated: on the engine's `BillingReason` (`evaluateBillingCase`, `evaluateBillingCaseFindings`), the SDK's `BillingDecisionReason` (including the `COUNTING_SCOPE_UNAVAILABLE` reasons the SDK reports for windows it cannot decide), and the findings of typed and bundle `fhir-billing-conformance/1` records. A rule without provenance yields reasons without either field.
  - `buildBillingLibrary` requires a non-empty `publisher` for kind `rule-set` (`BillingRuleSetLibraryInput.publisher`) and accepts an optional `contact`, a non-empty list of FHIR `ContactDetail` (`name`, `telecom` of `ContactPoint` with `system`, `value`, `use`, `rank`), exported as `BillingContactDetail` and `BillingContactPoint`. `decodeBillingLibrary` reads `publisher` and `contact` when present and still decodes a rule-set Library without them; the decoded value (`DecodedBillingRuleSetLibrary`) exposes them when present.
  - The publisher is carrier metadata outside the payload digest (the digest formula is unchanged), attested only by the entitlement policy. `BillingEntitlementRequest` gains the optional, informational `publisher` for artifact kind `rule-set`, set when the rule-set Library names one; policies need not echo it, and the echo check covers the existing keys only, so existing policies keep admitting. `bundleEntitlementPolicy` entitles a rule set only when the requested publisher equals the publisher of the supplied Library with the same digest, so a re-wrapped Library naming another publisher is `not-entitled` and its standalone FHIR evaluation `unavailable`. The standalone typed path has no policy and reports the publisher as declared.
  - The conformance record's `ruleSet` names the rule-set Library's `publisher`; a bundle record names it on `ruleSet` and on every `ruleSets` entry. It is omitted for a bare payload and for a Library without publisher. `compareConformanceRecords` ignores `publisher`, `sources` and `evidenceLevel`.
- The dental example in `fixtures/standalone/` demonstrates both: its rule set names an invented publisher and contact, `exam-consultation-exclusive` cites an invented fee-schedule section and court decision for `SD-0010`, and `restoration-requires-companion` an author assessment. The rule-set digest, `rule-set.json`, `artifacts.bundle.json`, `expected.jsonl` and `bundle-expected.json` change accordingly; `scripts/verify-packed-portability.mjs` requires the publisher and the sources in the packed typed and bundle records.

### Changed

- Consumer effect: decisions, reason codes, reason order, `details` and `resolution` are unchanged for the same inputs. A 0.16.x or older evaluator refuses a rule carrying `provenance` as an unknown key on the native carrier and bare-payload decode paths (`decodeBillingLibrary`, `decodeBillingRuleSet`, standalone evaluation), so a rule set published with provenance fails closed there (`BillingInputError`; the SDK returns `unavailable`) until the evaluator is upgraded; the 0.16.x typed `compileRuleSet` and the legacy carriers accept the rule and ignore its provenance. From 0.17.0, `compileRuleSet` refuses an unknown top-level rule key, so a typed caller that passed extra rule members gets a `BillingInputError`. A producer building rule-set Libraries with 0.17.0 must set `publisher` (cognovis/reference-data-adapter#104); rule-set Libraries already published without one keep decoding and evaluating, and their records name no publisher. A consumer that deep-equals whole reasons or records of a rule set with provenance or a publisher sees the new members.
- README documents rule provenance and the publisher; GLOSSARY defines rule provenance and rule-set publisher; ADR-001 records why provenance is neutral data that never changes evaluation.
- Publish the four npm units at 0.17.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.17.0` (merge commit `d87bc49579b8df05673a41856a0a31f3c214ce4f`) by release run [37597888995](https://github.com/cognovis/fhir-billing-core/actions/runs/37597888995). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.17.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:29361b4aa5fa2a89a4f9e8ca22268c4ad63106411d5045adf2fce4382f8c1a59`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.17.0 | `sha512-aKmnYSYspi61PviMfPoqY3QQl3HYitQjkJvebxWeV9xy7PuiDmSNXi2MGepVDXO+hOm4Mnb/xV2UhCrNa+v6bA==` | `9b87406a286a06be0b292174279b05ebe3bab881` |
| `@cognovis/fhir-billing-rules` | 0.17.0 | `sha512-FKK5Opv+GbNsdSVukrXa+jCrAaaCowOfoIhB8biRkiMPGgSWzcqTlKs/vye6/MbhOU6ZZzgZ0cKPQynbvPVGRw==` | `5e47b29982d17f8a3c0fa5f12a6190a234a87971` |
| `@cognovis/fhir-billing-engine` | 0.17.0 | `sha512-/ESJ/k4V4xiTQmbmkIV8altJl0vSF25Lp+CLzDUinG1SpCkxW90Cq82k29LMDnYOFO7KdTsI+X6LQcd4QYStcw==` | `1d7cf474b49f3f5ae4db7c1dfbfcfe089957c418` |
| `@cognovis/fhir-billing-sdk` | 0.17.0 | `sha512-H/qYXJ8keVh1QjwPw5OFeu854WERmKW6/OkPOEh0RYmntvExaEMHbmk5Iyvj7to+i69H1+yRJIR5xLDyeTMYLw==` | `7b283f8b120021575b2ad033a6af382f6bfe1005` |

## [0.16.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#44**: In-memory bundle evaluation in `@cognovis/fhir-billing-sdk`. A rule-set author evaluates FHIR Bundle cases through `evaluateBillingAccount`, the projection MIRA uses, without MIRA and without a FHIR server.
  - `createBundleFhirClient(bundles)` returns the canonical client of `@cognovis/fhir-sdk/client` (`createFhirClient`) over a read-only in-memory transport serving the resources of `collection`, `transaction`, `batch` or `searchset` Bundles. It answers reads and exactly the searches the SDK issues (ChargeItem by `account`, and by `patient`, `occurrence` date bounds and a `status` list for the patient's counting-window history, never narrower than a server; Library by `url`, `version`, `identifier`; ChargeItemDefinition by `url`, `version`, `identifier`, `code`; `_profile` and `_total=accurate` everywhere) in one page with an exact total, fails any other search parameter, a value list (unescaped comma) an escaped value or a token form other than `code` and `system|code` (system-only `system|`, `|code`, modifiers) with HTTP 400 instead of ignoring it, refuses every write, and never opens a network connection. It never answers less than a FHIR server holding the same resources; what it cannot represent fails the load with `BillingInputError`. The references the SDK follows are resolved to `Type/id` at load (by `fullUrl`, absolute or `urn:uuid`; as relative `Type/id`; or as an absolute URL under the client base or the entry's `fullUrl` base), and an unresolvable `ChargeItem.account`, `ChargeItem.supportingInformation`, `Account.coverage.coverage` or `Coverage.contract` fails the load instead of dropping the ChargeItem from the search. Transaction and batch entries must be `PUT Type/id` of their resource or `POST Type`; a searchset with a `next` link or a stated total above its matches fails as incomplete, and its `outcome` entries are skipped. Differing copies of one resource, a non-array `entry`, an entry without a resource or id, and another bundle type fail the load too. A runtime resource without `meta.versionId` is served with versionId `bundle-<16 hex digits of the SHA-256 of its canonical JSON>`, marked as derived from the supplied content; a stated versionId is kept; catalog members are served as supplied, so an unversioned one is bound by canonical and digest.
  - `bundleEntitlementPolicy(bundles, { tenant })`, a named, explicit opt-in: `entitled` only for its tenant and an artifact kind, canonical, version and digest equal to a catalog-edition or rule-set Library of the bundles (decoded with `decodeBillingLibrary`), `not-entitled` otherwise, with authority `urn:cognovis:fhir-billing-sdk:bundle-entitlement-policy` and the supplying `Bundle/<id>#Library/<id>` as evidence. The SDK keeps no allow-all default.
  - `evaluateBundleConformance({ bundles, asOf, tenant? })` and `bundleConformanceRecord(caseId, result)` map every Account, sorted by id, onto a `fhir-billing-conformance/1` record with `mode: "standalone-fhir"`, `caseId` the Account id, findings from the SDK reasons (rule reasons with the engine's effect, selection blocks `reject` without `ruleId`, evaluation failures `needs-review`), `ruleSet` for the decisive rule set, `ruleSets` when several catalog editions were used, `advisories` for `CATALOG_PARTIAL`, and the unchanged `selection`. Exported with the types `BillingBundleConformanceRecord`, `BillingBundleConformanceFinding`, `BillingBundleRuleSetIdentity`, `EvaluateBundleConformanceInput` and `BundleEntitlementPolicyOptions`.
  - `fhir-billing-check evaluate --bundle <file> [--bundle <file> ...] --as-of <date>` prints those records; `--bundle` and `--rule-set`/`--cases` are mutually exclusive. Only this path loads `@cognovis/fhir-sdk`. `compare` works across typed and bundle record files.
- `BillingDecisionReason` gains the optional `effect` (`reject` or `needs-review`) on every reason the engine produced for a rule `block` or an engine-decided `unavailable`, so blocking pairs are exact. The SDK reads the effect from the engine's `evaluateBillingCaseFindings` (0.15.0), also through the counting-window evaluation, where a derived `COUNTING_SCOPE_UNAVAILABLE` is `needs-review`.
- A synthetic conformance corpus (`tests/sdk-conformance-corpus.ts`, invented code systems only): one rule per class of `BILLING_RULE_CLASS_DEFINITIONS`, a native catalog edition with its ChargeItemDefinitions and digests, the rule-set Library, Coverage and Contract, and cases with expected decision, reason code and rule id. Every class has a case that decides `block` and one that decides `allow` or `unavailable`; a test fails when a class has none. CI evaluates it in memory, without Aidbox.
- `fixtures/standalone/artifacts.bundle.json`, `cases.bundle.json` and `bundle-expected.json`, the bundle form of the dental example and its checked-in records (a JSON array). `scripts/verify-packed-portability.mjs` runs `fhir-billing-check evaluate --bundle` from the packed units outside the checkout, requires the checked-in bundle records, and compares them with the typed records.
- Server-equality evidence in `npm test` (`tests/sdk-bundle-oracle.test.ts`): every corpus case and every dental bundle case is evaluated with `evaluateBillingAccount` over the bundle client and over `createMemoryTransport`, the independent paging test store of the SDK tests (one result per page on ChargeItem, Library and ChargeItemDefinition searches in turn); the same decision, reasons and selection are required, and the store's results are checked against the corpus expectations and the typed expected records. `createMemoryTransport` now splits its matches into pages of `pageSize`.
- A typed-only counting-window example (`fixtures/standalone/window-rule-set.payload.json`, `window-cases.jsonl`, `window-expected.jsonl`): a counting-scoped limit decides `block` with both window lines reported, `allow`, and `unavailable` with `COUNTING_SCOPE_UNAVAILABLE` without the window. The packed check requires its checked-in records.

### Changed

- The dental example in `fixtures/standalone/` uses line ids unique across cases (`<caseId>-<n>`), and its quantity limit is no longer counting-scoped: the case `window-limit` became `quantity-limit` (one line of quantity 2, rule `scaling-quantity-limit`), and the clean case carries no counting window. The example's `calendar-year`/`patient` scope is a typed case's explicit window that the SDK does not derive from FHIR data (it derives `session`, `day` and `quarter` windows since 0.15.0), so a counting-scoped example rule could not decide on its bundle form. The rule-set digest and `expected.jsonl` change accordingly; the typed-only window example keeps a counting-scoped limit under packed proof.
- Documented deviation: a native rule-set Library whose declared digest does not match its payload is `unavailable` with `SNAPSHOT_INCOMPATIBLE`, not `DIGEST_MISMATCH`, because `decodeBillingLibrary` rejects the carrier before the SDK's own digest comparison. This is unchanged SDK behaviour against a server as well; catalog members and editions with a mismatched digest yield `DIGEST_MISMATCH`.
- Consumer effect: additive only. Outcomes, reason codes, reason order and `details` are unchanged for the same inputs. A consumer that deep-equals whole SDK decision reasons sees the new `effect` member. A bundle record, like a typed standalone record, is a conformance result for rule-set authors, never an admitted production verdict; MIRA keeps using `evaluateBillingAccount` and `evaluateProspectiveCharge` against its FHIR server.
- README documents bundle evaluation; GLOSSARY defines bundle client, bundle entitlement policy and conformance corpus; ADR-001 records the bundle client and policy.
- Publish the four npm units at 0.16.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.16.0` (merge commit `3931df8ec0259442da637d519a797d0bf1ada29f`) by release run [37593688218](https://github.com/cognovis/fhir-billing-core/actions/runs/37593688218). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.16.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:b1b2ca836f35cc94f6682feb9f98324f2b79cb030f5be444297f685086def3a4`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.16.0 | `sha512-6TQUA738fDLx3K0XVdAiJvIX5tm0OwN5JQ45VAg+C8n4KoV8NCOLVF2dJdugV9UPVFLqvePtTLdX/MLCngxXoA==` | `820f5ebfdf6a52f10e828ee4babe22fe1264992d` |
| `@cognovis/fhir-billing-rules` | 0.16.0 | `sha512-iBVnX5Ed2u4kcjUohr7tEWJ30LPRusFxPSVFhx70TxLcWjRbQ35+jojXs1APuHufBFYp9FO8H33gmaGtudyOMA==` | `33b27b8b3377405fa9dd583d995a000d0efe2875` |
| `@cognovis/fhir-billing-engine` | 0.16.0 | `sha512-6+dg3ekJIgOmQexPvceC+Lt8+7xZjv5CJNrcHDcXEBpAmfACa2MU64gIaJj2q0dzM4FzQQ5WVoHgjvBTlR+r7A==` | `27a0d7c8199787343f2e4417e9b19c39320aabdf` |
| `@cognovis/fhir-billing-sdk` | 0.16.0 | `sha512-J5Mu8xM1YZXutvON2Cw/xgtmQtQpaxc8g5ZenxF8JwfY+1gZnq99dh67K5YYTZFqbfnaS8805n1ViLFnV4fRZw==` | `f59bf24b30b317e838384c110087f46de8138724` |

## [0.15.0] - 2026-10-07

### Fixed

- **cognovis/fhir-billing-core#39**: The Billing SDK derives the counting windows rules name by `countingScope` `{ window, subject }`, so counting-scoped rules decide instead of returning `COUNTING_SCOPE_UNAVAILABLE`. Before, the SDK keyed every window by the raw service date and Patient reference (`{ window: '2026-08-14', subject: 'Patient/x' }`), which never matches the window vocabulary, so every counting-scoped rule, for example the EBM once-per-session quantity limits, was `unavailable`. The engine contract is unchanged: windows are `{ scope, lineIds }` matched exactly against `rule.parameters.countingScope`. Derived (README, "Counting windows"):
  - `session`/`patient`: lines with the same Encounter in `ChargeItem.context` and the same patient. A line without a literal `Encounter/{id}` context cannot be placed, and the session is never guessed from the date.
  - `day`/`patient`: lines with the same service date and the same patient, counting the patient's `billable` or `billed` ChargeItems of that date on other Accounts (the quarter search below).
  - `quarter`/`patient`: lines of the same calendar quarter and patient, counting the patient's `billable` or `billed` ChargeItems of that quarter on other Accounts. These are read with `ChargeItem?patient=&occurrence=ge&occurrence=le&status=billable,billed`, paged to completion or failed closed. The bounds are one day wider than the quarter on each side, and the SDK keeps only lines whose local service date lies in the quarter, so a server comparing an offset datetime in UTC cannot drop a boundary line.
  - A history line counts when every account reference is assigned to another Account of this server: a literal relative `Account/{id}`, its versioned form `Account/{id}/_history/{v}`, or either as an absolute URL under the new optional input `fhirBaseUrl`. A line with a reference to the evaluated Account is that Account's. A line without an `account`, or with any reference the SDK cannot assign (another server's URL, an absolute URL without `fhirBaseUrl`, a contained or identifier-only reference), is never ignored: every rule it and an Account line of its day or quarter window take part in is `unavailable` with `COUNTING_SCOPE_UNAVAILABLE` for that window.
  - Of the Account's own lines only the prospective charge and stored lines with status `billable` or `billed` count in windows; `entered-in-error`, `not-billable`, `aborted` and `planned` lines take no place in a window.
  - `quarter`/`patient-per-physician`: as `quarter`/`patient`, per single performing Practitioner (`ChargeItem.performer[].actor`), across practices insofar as the store holds their lines. When any line of the patient's quarter has no performer, several Practitioners, or any performer that is not a literal relative `Practitioner/{id}` reference (PractitionerRole, absolute or versioned URL, identifier, another resource type), the physician is unknown and the window is unavailable.
  - Every other window or subject (`treatment-case`, `rolling-days`, `calendar-year`, `tooth`, ...) and every scope that carries a `qualifier` stay `unavailable` with `COUNTING_SCOPE_UNAVAILABLE`. No Core or DE profile marks an Account as a treatment case, and the adapter defines the `rolling-days` qualifiers (`anchorSection`, `windowMultiple`, `anchorDirection`) only structurally. The engine ignores a qualifier when it matches, so a qualified scope gets no window.
  - The rule set is compiled and admitted once as a whole: a rule set admission withholds (for example `UNSUPPORTED_RULE`) is `unavailable` before any window is derived, and a counting-scoped rule of it never blocks.
  - Because the engine admits one window per scope per case and an Account holds several sessions, days or quarters, a rule set with counting-scoped rules is evaluated in parts. The rules without a counting scope run once over the Account's lines; the rules of each counting scope run once per derived window over that window's lines; and the lines a scope cannot place run together without a window. A `mutual-exclusion` or `companion-required` rule (or a rule class the SDK does not know) that an unplaced line takes part in is `unavailable` with `COUNTING_SCOPE_UNAVAILABLE` for the scope when a line it could share a window with takes part too, or those lines were not all read, so an excluded code without an Encounter beside the selecting code is never `allow`. The other classes read only selected lines, whose unplaced evaluation is already `COUNTING_SCOPE_UNAVAILABLE`. The results combine by the effect the engine gives each finding, never by the rule's `effect`: any rejecting finding is a `block`, else any review finding is `unavailable`, else `allow`. So `ACTUAL_MULTIPLIER_UNAVAILABLE` of a rejecting rule is `unavailable`, and a threshold finding has its `aboveThresholdEffect`. A rule set without counting-scoped rules is evaluated exactly as in 0.14.0.
  - Lines of other Accounts join only day and quarter windows, only of the evaluating edition's own coding systems (a GOZ quarter limit counts GOZ history, never GOAE). In such a window a finding naming an Account line counts; a finding naming only another Account's line, or no line, counts only when an Account line of the window takes part in the rule (the rule selects, excludes or requires its code) and the rule names no Account line itself. So an Account line that another Account's line excludes in the quarter blocks, while another Account's own excess, a conflict only between other Accounts, or a missing fact of a rule only other Accounts' lines meet does not decide this Account.
  - Every history ChargeItem read is versioned runtime evidence in `snapshot.evidence` and an `If-Match` writer precondition. Its search is receipted, so a line billed concurrently on another Account invalidates the writer through `assertWriterSnapshot`. History is read only when a rule set uses a window spanning Accounts.

### Added

- `EvaluateBillingAccountInput.fhirBaseUrl` (optional): the FHIR base URL the client reads, used only to assign absolute history account references to this server's Accounts.
- `@cognovis/fhir-billing-engine` exports `evaluateBillingCaseFindings(compiled, input)`, which returns `{ result, findings }`: `result` is exactly what `evaluateBillingCase` returns, and `findings` lists each reason with the effect the engine gave it (`reject` or `needs-review`; admission reasons are `needs-review`). Additive; `evaluateBillingCase` is unchanged.

### Changed

- The result's `case` no longer carries `countingWindows`. The SDK derives the windows per counting scope during evaluation, and the former date-keyed windows matched no rule.
- Consumer effect: for MIRA, counting-scoped rules now return `allow` or `block` where they were `unavailable`. On the synthetic Reetfurt seed these are the 1,433 `session`/`patient` and 9 `day`/`patient` EBM quantity limits. The 2 `rolling-days` rules stay `unavailable`. A check with a day- or quarter-scoped rule reads the patient's other Accounts for the quarter and binds those lines, so MIRA's writer sees a conflict when another Account of the patient changes in the same quarter. Reasons of a `block` may now name lines with `lineId` from a counting window, including another Account's line that conflicts with this Account's line. MIRA keeps calling `evaluateProspectiveCharge` once per candidate code; there is no batch API (product-owner scope boundary, 2026-10-07).
- Review risk: payment. A session window spanning two sessions would block a legitimate second session's code; one splitting a session would allow a code twice (`tests/sdk-counting-windows.test.ts`).
- README documents the counting windows and their FHIR sources.
- Publish the four npm units at 0.15.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.15.0` (merge commit `6a9c79ec0fc93fd899583b840990fd5f418f2a1c`) by release run [37590735896](https://github.com/cognovis/fhir-billing-core/actions/runs/37590735896). After publication, `node scripts/verify-release.mjs --published` passed from a checkout of the merge commit tree, with that tree's IG build output: 4 npm tarballs and 13 FHIR resources, private registry responses verified. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.15.0 | `sha512-bkHBz97giCFsbqC7DWg+kmKJ3spK0ECuZsHWZ/WqpdD8nTrgiZI4mS2WhxBujb+5un7eC6waArNGZpt91SDhkw==` | `55cc543b16a93924a4c5f50c92308f13eec5c164` |
| `@cognovis/fhir-billing-rules` | 0.15.0 | `sha512-6JSIztaI9sJTOCp6qq5a3wOxelVQ9+S4dCcNkAlFqNaFIu4gsnUb5BRvbn/2BxEMKNp4DMmGcISy50zLElQeDg==` | `95c21d84b0f2a447afcefa1af6bde15d753d6a22` |
| `@cognovis/fhir-billing-engine` | 0.15.0 | `sha512-jqguRviO3NvhZ3Nq19L0GdFyj+fbZooUNs9k8rH7GwZHATssyTkNBeN2nYtYK2k7SdDHCbkoP6n5/xeHYGGJFA==` | `d059b95930cc94262b4e72af10323ba773cdb1df` |
| `@cognovis/fhir-billing-sdk` | 0.15.0 | `sha512-Hbtca1+c9sQ2/MuwOs2Fw5oczQEyPAhYZEIvJl2kv9UYbZW9JqPiKxiyqHqFu3NlrhTJM+QcvE5vpSqy9d2G6w==` | `80f053365f7067cf09c68271a503179f509ed334` |

## [0.14.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#50**: Block reasons name the codes that would resolve them. `BillingReason` gains the optional `resolution: { action: 'add-one-of' | 'remove'; codes: readonly BillingResolutionCode[] }` with `BillingResolutionCode = { system?, code, lineId?, qualifiers? }`, beside the string-valued `details`. `COMPANION_CODE_REQUIRED` lists the rule's `required` codes (`add-one-of`, in configured order); `DIAGNOSIS_NOT_SATISFIED` and `PROCEDURE_FINDING_NOT_SATISFIED` list the admissible `valueIn` codes for polarity `include` (`add-one-of`, with the predicate's system and each member's qualifier alternation when it declares one) and, for polarity `exclude`, every present case entry with an admissible code that did not definitively mismatch, including entries ambiguous for the predicate (`remove`, code and system as supplied, in supplied order); `MUTUALLY_EXCLUSIVE_CODE_PRESENT` lists exactly the reason's own line when it matches the `excluded` selector itself (the presence check includes it, so removing it is the only fix), and otherwise every other present line matching `excluded`, with their `lineId` and system (`remove`, in line order). Codes are de-duplicated by `system`, `code`, `lineId` and `qualifiers`, first occurrence first. Only findings with effect `reject` carry a resolution; a rule with effect `needs-review` and every indeterminate reason carry none, and so does every other reason. `BillingReasonResolution` and `BillingResolutionCode` are exported from `@cognovis/fhir-billing-types` and re-exported by the engine and the SDK root.
- The SDK's `BillingDecisionReason` and the standalone `fhir-billing-conformance/1` findings carry `resolution` unchanged; `compareConformanceRecords` ignores it. The expected records in `fixtures/standalone/expected.jsonl` now carry the resolutions of the mutually exclusive pair and the missing companion.

### Changed

- Consumer effect: additive only. Outcomes, reason codes, reason order and `details` are those of 0.13.0 for the same inputs. A consumer that deep-equals whole reasons or conformance findings of these four codes sees the new `resolution` member. A resolution informs a UI that offers the fix; it never changes a decision, and Billing Core neither proposes, ranks nor writes a fix.
- README documents reason resolutions; GLOSSARY defines the term.
- Publish the four npm units at 0.14.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.14.0` (merge commit `5f7cf71a1fb303bd1c34ad5d1af8a54a06851404`) by release run [37586610024](https://github.com/cognovis/fhir-billing-core/actions/runs/37586610024). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.14.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:4bebb5761d44bf8f6146acfc4ef29c35d8715698eb1959b0b48117f039cb391d`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.14.0 | `sha512-A+OGhYOrChLE519LFGl0Y9slNS3NrAAflYOdHr4rSQZbgJ08ySK2F63Hiv9M/IGM0BUOReuxd5I/MWjenLYkaw==` | `f62d7bd27eb5b02f4f3f634ebdb6f9451140fd6c` |
| `@cognovis/fhir-billing-rules` | 0.14.0 | `sha512-YpMiW2+UYaajNzV/z0DsYiC4ZYG1jQNJlulrFWjOTXGF42SSFEIwvPEDdwkEakUXTuh6ve9JudJYXOV+vx/ObQ==` | `b7ff0989c0fd74a9305306979315cb4be6061bc1` |
| `@cognovis/fhir-billing-engine` | 0.14.0 | `sha512-gUJ1QEHdNogd6nRXs9Qxfga0m7y4zKyIkWC9WHaPVkREpgtJwz780dstAI+INfz9LmVuzgbBKobKCP8aV5eJ3A==` | `1d6cce754768b1a12f25dc51eb68d8150a94bf48` |
| `@cognovis/fhir-billing-sdk` | 0.14.0 | `sha512-BhLH4WxgVouUxpX7hAYPq0ojFRKJSRx4m2lpdVrZ++d99D+VQ3RA8c+C7snoOxudZmqLp/rsaYCwpsHY4M1eJw==` | `76ee726229d5aa8919b37f0430da3b504372007c` |

## [0.13.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#43**: Standalone rule-set evaluation without MIRA, a FHIR server, a catalog edition or a tenant. `evaluateConformanceCases({ ruleSet, cases })` in `@cognovis/fhir-billing-engine` (IO-free) takes a rule-set `Library` (decoded and digest-checked with `decodeBillingLibrary`; its `effectivePeriod` applies) or a bare `BillingRuleSet` payload (decoded as strictly as the Library payload, digest computed as the SDK computes it) and returns one `fhir-billing-conformance/1` record per case in input order: `format`, `mode: "standalone"`, `caseId`, `decision` (`allow`, `block`, `unavailable`, mapped from `accepted`, `rejected`, `needs-review` as the SDK maps them), `ruleSet` (`id`, `digest`, and `canonical` and `version` for a Library), `engineVersion`, `ignoredRuleIds` (sorted ids of unsupported-class rules without `mustUnderstand`, omitted when none), `advisories` when present, and `findings` with `code`, `ruleId`, `lineId`, `effect` and `details`, sorted by `ruleId`, `lineId`, `code` and canonical `details`. A case the engine cannot read, including a wrong shape of any optional field, is `unavailable` with the record-format code `BILLING_INPUT_INVALID` and its message, and the run continues; a malformed rule set, a digest mismatch, another Library kind, an unsupported schema or semantic major, or a duplicate case id (including a `#<n>` fallback id) throws `BillingInputError` before any record. A counting-scoped `quantity-limit` reports every selected line of the window, so a foreign engine that flags only the excess line shows a blocking-pair difference.
- `decodeBillingRuleSet` in `@cognovis/fhir-billing-rules`: the strict rule-set payload decoder (exact top-level keys, known rule keys, non-empty rule `id` and `class`) that `decodeBillingLibrary` and the standalone entry point share; the Library codec's error messages are unchanged.
- `compareConformanceRecords(left, right)` in the engine reports, per `caseId`, a `disagree` when the decisions or the sets of blocking `(lineId, ruleId)` pairs (findings with effect `reject`) differ, and `left-only` or `right-only` cases. Records of another engine are accepted when they carry `caseId`, `decision` and `findings` whose entries have a `code` and an `effect`; `ruleId` and `lineId` are optional, `null` counts as absent, and unknown fields are ignored.
- The command-line tool `fhir-billing-check`, a `bin` of `@cognovis/fhir-billing-sdk`: `evaluate --rule-set <file> --cases <file>` (cases as a JSON array when the whole file parses as one, otherwise JSON Lines; the same rule for `compare` inputs; a leading UTF-8 byte order mark is ignored) prints the records as canonical JSON Lines, byte-identical across runs; `compare <left> <right>` prints the differences and exits 0 when every case agrees, 1 otherwise, and 2 on a usage or input error (nothing on stdout). It imports only the engine and rules packages and does not load `@cognovis/fhir-sdk`.
- The conformance types (`BillingConformanceRecord`, `BillingConformanceFinding`, `BillingConformanceDifference` and their parts) and the constants `BILLING_CONFORMANCE_FORMAT` and `BILLING_CONFORMANCE_INPUT_INVALID` in `@cognovis/fhir-billing-types`, re-exported by the engine; the SDK root re-exports the two functions and the types.
- A synthetic dental-shaped example in `fixtures/standalone/` with invented codes (rule-set Library, bare payload, JSON Lines cases and checked-in expected records) covering a mutually exclusive pair, two lines over a quantity limit inside an explicit counting window (both reported), a missing companion code, an unjustified factor above the threshold (`MULTIPLIER_JUSTIFICATION_REQUIRED`) and a clean case. `scripts/verify-packed-portability.mjs` runs the installed `fhir-billing-check` from the packed tarballs outside the checkout against it.

### Changed

- README, GLOSSARY and ADR-001 no longer assign configured rule instances or rule values to country packages. Neither Billing Core nor a country package ships actual rules; rule instances and values are imported from the reference-data adapter or an external rule-set author (product-owner decision, 2026-10-07; consistent with cognovis/fhir-billing-de#15).
- `evaluateBillingCase` keeps each axis reason's effect internally so the conformance records can state it; its public result is unchanged. `decodeBillingLibrary` decodes a rule-set payload through `decodeBillingRuleSet` with the same checks and messages as before.
- Consumer effect: additive only. No existing API, type, reason code or SDK decision changes, and `BILLING_INPUT_INVALID` is not added to `BILLING_REASON_CODES` or the `billing-reason` CodeSystem. A standalone record is a conformance result for rule-set authors, never an admitted production verdict; MIRA keeps using `evaluateBillingAccount` and `evaluateProspectiveCharge`.
- README documents standalone evaluation and comparison; ADR-001 records the standalone entry point and that the CLI lives in the SDK package.
- Publish the four npm units at 0.13.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.13.0` (merge commit `6262e649f01913c14a8f55620740fa726819430f`) by release run [37584013745](https://github.com/cognovis/fhir-billing-core/actions/runs/37584013745). After publication, `node scripts/verify-release.mjs --published` ran from a checkout of the merge commit tree: every published-registry check passed (authenticated metadata, tarball retrieval, SHA-1 against metadata, tarball listing and content equal to the local candidate, anonymous HTTP 200 for the four public units). The run then stopped at the IG build output check (`fsh-generated/resources is missing`), because the IG Publisher is not permitted on the verifying host; the FHIR resource comparison was not run for this release. The FHIR resource comparison was completed on 2026-10-07: in a detached checkout of the tag `v0.13.0` tree, `npm run fhir:publisher` built the IG (Publisher QA 0 errors) and the complete `node scripts/verify-release.mjs --published` passed, every published-registry check again and the FHIR resource checks (13 resources, SUSHI source fingerprint `sha256:3d941e64b31be1c69f487b606c51572499e281868cc2c8db4f639ab606a9892b`, no custom StructureDefinition, `CodeSystem-billing-reason.json` present). Its `@cognovis/fhir-sdk` peer-floor check was evaluated against `0.15.9`, the `latest` dist-tag when this release was published; `0.15.10` was published at 2026-10-07T13:00:34Z, after the release run. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.13.0 | `sha512-IWvI6L+JFlxJ3gxeVpw7fEhXebbd63JQVB3WbCt8wsVCfmOMKrnP0xOGcVzuKGL8hrBcxylHIoEjo0sLVV5uOg==` | `f7cce788859577fa585175ff809053b1bd284f0d` |
| `@cognovis/fhir-billing-rules` | 0.13.0 | `sha512-8sCsJjv/PbNc5tISakAZDShjXTitjNtivdICROZFq+/6YXefMGSN62lOJz8GBy4pvOduU0rhZTSoKlflMxYMbA==` | `7fed866b79fc7bfaefab4e0a1de1c1e301f72ca3` |
| `@cognovis/fhir-billing-engine` | 0.13.0 | `sha512-L8Wu6zv91i74ppK7+voMn7nNoIeg5kxt5k/J1Z2Q1wgN5BFCn/Xte7r09TlXet/TvH/3RONPje1uUH6mBBl/CQ==` | `789cd4353563e71ea7fc7421e599ff566dad132b` |
| `@cognovis/fhir-billing-sdk` | 0.13.0 | `sha512-rXOF6B6TZTRzraSIR12uY6uiO6InFnkvBwcad1KfelFz5s7pS7omHmFDTSVEjoddTtZcpe7J+dhEJ/FFDfwBEQ==` | `5de15e790a0970137162f874e33a89ae68e4f71a` |

## [0.12.0] - 2026-10-07

### Added

- **cognovis/fhir-billing-core#41**: `BillingSelectionRecord` gains `catalogEditions: readonly BillingCatalogEditionSelection[]` and `ruleSets: readonly BillingRuleSetSelection[]`, always populated on an `allow` or a rule `block` (and on an engine-decided `unavailable`): every catalog edition the evaluation used and its rule set, index by index, in the order the lines first bill them. With one edition they hold exactly `catalogEdition` and `ruleSet`. `BillingPartialSelectionRecord` gains the same fields as optional; an `unavailable` that stops before the engine runs lists the editions and rule sets resolved so far. Existing fields keep their types.

### Fixed

- **cognovis/fhir-billing-core#41**: An Account whose lines span several in-force catalog editions, such as a private dental invoice with GOZ and GOAE positions, is evaluated line by line in each line's own edition instead of being `unavailable` with `SNAPSHOT_MISSING`. Without `catalog`, when no single edition covers every billed coding, each unique coding is assigned to the single in-force edition that contains it (none stays `SNAPSHOT_MISSING`, several `SNAPSHOT_AMBIGUOUS`). Each edition is digest-checked, resolves its own rule-set member, and is admitted and entitled on its own; its rule set evaluates only its lines, with the Account's facts and Contract identities and the counting windows over those lines. The decisions combine: any `block` is a rule `block` with the reasons of every blocking edition and then of every undecided edition; otherwise any `unavailable` is `unavailable` with the undecided editions' reasons; otherwise `allow` with `ELIGIBLE`. `CATALOG_PARTIAL` is appended for every partial edition used on an `allow` or `block`. `snapshot.evidence`, the search receipts and the writer preconditions bind the members of every edition used.
  - `catalogEdition`, `ruleSet`, and the result's `ruleSet` and `admission` name the decisive edition: the prospective charge's edition, or for an Account check the first edition whose own decision is the result's. The result's `case` holds every line, each priced by its own edition.
  - An explicit `ruleSet` with lines of several editions is `unavailable` with `SNAPSHOT_AMBIGUOUS`, because one selector cannot name each edition's rule set. Before it was `SNAPSHOT_MISSING` through the failed single-edition selection.
  - With several editions, every reason of a `block` or an engine-decided `unavailable` carries `details.ruleSet` and `details.catalogEdition` (`canonical|version`) of the rule set and edition that produced it. The `ruleSet`/`admission`/`case` triple is the decisive edition's and is not a replayable whole; consumers audit each edition from `catalogEditions` and `ruleSets`.
  - With several editions, a rule whose `selector`, `excluded` or `required` codes name a coding system (or, without a system, a code) another edition bills is `unavailable` with `SNAPSHOT_INCOMPATIBLE` and `details.unsupported: 'cross-edition-rule'`, instead of being evaluated without those lines. A sole `*` selector without a system is allowed.
  - Edition selection uses the codings of the lines the engine evaluates: a stored ChargeItem the prospective charge replaces (same `id`) no longer selects, binds, entitles or requires an edition with its former coding. This also applies with one edition.
  - Unchanged: an explicit `catalog` selects exactly one edition as before; when one edition covers every coding, selection, evidence, receipts, reasons and results are those of 0.11.0, plus the two new arrays and the replaced-line coding rule above.

### Changed

- Consumer effect: MIRA reads `selection.catalogEditions` and `selection.ruleSets` to show and persist every edition and rule set a check used, instead of assuming the single `catalogEdition`/`ruleSet` covers all lines; with mixed GOAE+GOZ Accounts these name only the decisive edition. MIRA must not pass an explicit `ruleSet` for an Account whose lines span several fee schedules. Writers need no change: the preconditions already cover every bound member. A check that was `unavailable` with `SNAPSHOT_MISSING` for a mixed Account now returns `allow`, `block` or `unavailable` from the rules and entitlement of each edition, so a mixed Account can now be blocked by a rule of either edition.
- Review risk: payment. A line checked against another regime's rule set would let an illegal factor through or block a legal one; each edition's rule set sees only its own lines (`tests/sdk-per-line-edition.test.ts`).
- README documents lines of several catalog editions.
- Publish the four npm units at 0.12.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.9`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.12.0` (merge commit `4a05ab63dbab2f02b80ab063fd37136363806894`) by release run [37582552114](https://github.com/cognovis/fhir-billing-core/actions/runs/37582552114). After publication, `node scripts/verify-release.mjs --published` passed from a checkout of the merge commit tree, with that tree's IG build output: 4 npm tarballs and 13 FHIR resources, private registry responses verified. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.12.0 | `sha512-SREBTP0AWCGpzG1GO4BLgW2x8925WCZW0rWwEI1veYVc+DLNH1XH1Uxc1k+j31oVFejbpDKOM3n0Psx4058iBg==` | `b72c4836393d2633294ee812c25ab408bb64310c` |
| `@cognovis/fhir-billing-rules` | 0.12.0 | `sha512-566r7I+6o5EuDs82CaRROTzikj8kQ+Oq/qDVL3VWQIl2DJAIBAh5zrZmhQEBVHD5UGo77WkKbLgbHqBTrQQlHA==` | `efeb4fa1320c875ab5dc30d77bebfe604bfa42bb` |
| `@cognovis/fhir-billing-engine` | 0.12.0 | `sha512-CT7yDxHgeT5HqRIR75u11YxUhrSEAP34vvGNEH6KTO399kARJqjtTHmTCIGIg+0wRJV6juvtA06zzzWLpNyySg==` | `d4213e03b8e8d9053a1f8dcdbf9f211e8933778f` |
| `@cognovis/fhir-billing-sdk` | 0.12.0 | `sha512-Va7Mwt5dBGDy5IDyNmGM716GjxriwCtHF/ntjPo8U+B2+AKkrBKv15UzoTdqMh8ICPKUev3l0P5pWbzrXUq3RQ==` | `8f7039e1676e773aff4bcc8c112c0f69c486b85e` |

## [0.11.0] - 2026-10-06

### Added

- **cognovis/fhir-billing-core#38**: Canonical-and-digest evidence for catalog members the store does not version. A catalog-edition, rule-set or configured-rule Library, or a catalog-member ChargeItemDefinition, without `meta.versionId` is recorded as the new `CanonicalDigestEvidence` `{ resourceType, id, canonical: 'url|version', digest: 'sha256:<hex>', sourceReference }`. `digest` is the sha256 of the canonical JSON of the resource without `text` and without the volatile store fields of `meta` (`versionId`, `lastUpdated`, `source`, and `extension`, where Aidbox keeps `createdAt`); `meta.profile` (sorted) and every other `meta` field stay covered, because `meta.profile` decides edition detection and the artifact-locator check. The configured-rule Libraries the rule-set selection reads are bound into `snapshot.evidence` and `writer.preconditions` like the rule-set Library, because they decide which edition member is the rule set; they do not take part in the artifact-locator check. Its receipt identity is `Type/id#<url>|<version>@sha256:<hex>`, and its writer precondition is `{ path: '/Type/id', canonical, digest }` without `ifMatch`. `BillingSnapshot.evidence` is now `readonly BillingResourceEvidence[]`, the union of `ResourceVersionEvidence` and `CanonicalDigestEvidence`; both carry the other's distinguishing keys as optional `never`, so `evidence.versionId !== undefined` narrows the union. `WriterPrecondition` gains the optional `canonical`.
- `verifyCatalogMemberPrecondition(precondition, reread)` returns `ok` only when a writer's re-read catalog member is the bound `Type/id`, still has the bound `canonical`, and has an unchanged content digest; anything else is `conflict`.

### Fixed

- **cognovis/fhir-billing-core#38**, folds **cognovis/fhir-billing-core#37**: The Billing SDK evaluates catalogs whose Libraries Aidbox serves from its package registry (`far`). Before, every such evaluation was `unavailable` with `SNAPSHOT_MALFORMED`. That covered every Aidbox 2608 installation whose reference data writes Libraries over REST, including the synthetic Reetfurt seed. The registry refuses `Library?...&_total=accurate` with HTTP 500, omits `entry.search.mode`, paginates under `links`, and serves no `meta.versionId`. Now:
  - A search whose `_total` is refused (HTTP 4xx or 5xx whose message or OperationOutcome names `_total`) is sent once more without it. The refusal is remembered per resource type for the rest of the evaluation, and the receipt records the query actually sent. An authorization failure (401, 403) and every other failure are never retried.
  - Without an accurate total, a stated `total` is advisory. Completeness rests only on following `next` to its end within the page limit: beyond it is `SNAPSHOT_PAGINATION_LIMIT`, a malformed `next` link is `SNAPSHOT_MALFORMED`, and a stated total larger than the collected results at the end is `SNAPSHOT_PAGINATION_INCOMPLETE`. A chain none of whose pages states a `total` is `SNAPSHOT_PAGINATION_INCOMPLETE` as well, because a dropped `next` link could not be told from the end; Aidbox's package registry always states one. This also covers the two fail-open risks found in the #37 candidate: a malformed `next` link taken as the end of the search, and an estimated total taken as exact.
  - Catalog members without `meta.versionId` carry canonical-and-digest evidence (see Added).
  - With `_total=accurate` honoured, the exact-total enforcement of 0.10.1 is unchanged. Runtime resources (Account, ChargeItem, Coverage, Contract, Observation, and any catalog member that has `meta.versionId`) keep `Type/id@versionId` evidence and `If-Match` preconditions exactly as in 0.10.1. Without `meta.versionId` they still fail closed with `SNAPSHOT_MALFORMED`.

### Changed

- `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9` (dev `0.15.9`). 0.15.9 accepts modeless searchset entries when no includes are declared, follows Aidbox's `links`, and raises on a malformed `next` link (cognovis/fhir-sdk#31).
- Consumer effect: MIRA and hkp writers must honour digest preconditions. A precondition with `canonical` and `digest` and no `ifMatch`/`ifNoneMatch` is checked by re-reading the member and calling `verifyCatalogMemberPrecondition` immediately before persisting; a `conflict` means do not persist and re-evaluate. After the commit the writer verifies every digest precondition once more; on a `conflict` it marks the persisted ChargeItem stale, re-evaluates and compensates it, and records that (README, "Writer contract for digest preconditions").
- Known residual: a digest precondition is a check-then-act in the writer without server-side enforcement and is not equivalent to `If-Match`. A catalog member replaced between the writer's last re-read and its commit is not refused by the store, so a ChargeItem can be persisted and invoiced against a superseded price or a rule that would have blocked it. The post-commit re-verification detects such a change while it is still visible and turns it into a recorded correction; it cannot prevent the write, and a change reverted inside the window stays undetected. No store-side lock exists for package-registry members. A writer that only sends `ifMatch` headers would persist against a catalog member that changed after evaluation. TypeScript consumers that read `evidence.versionId` as `string` must narrow first, because it is `string | undefined` on `BillingResourceEvidence`. Pair with `@cognovis/fhir-sdk` 0.15.9. Evaluations on far-stored catalogs now reach the entitlement step instead of `SNAPSHOT_MALFORMED`.
- README documents catalogs in a package registry, the evidence table and the writer contract for digest preconditions.
- Publish the four npm units at 0.11.0.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-07 from tag `v0.11.0` (merge commit `ed3c981f59c09ebf9b2cfd7ca7d4fcdda9cf359a`) by release run [37579181578](https://github.com/cognovis/fhir-billing-core/actions/runs/37579181578). After publication, `node scripts/verify-release.mjs --published` passed from a checkout of the merge commit tree with the IG build output of that tree: 4 npm tarballs and 13 FHIR resources, with private registry responses verified. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.9`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.11.0 | `sha512-82QRKMOmxXDc6mckR+C3YZQsPIXZwBlsTM8pN97I5STiRoBdv1c5LoDyMTZ0Mgrz+Tbha0EaNysM/tM/XtqhJA==` | `7746fbd1f4923b98e27e6eeb72a99fcd23dd901e` |
| `@cognovis/fhir-billing-rules` | 0.11.0 | `sha512-twBvYn9BlyaMXtZ4TlFmWi19uWvMNWRHP+yjfPADZFi5g1p8tu7pJ5lULCnPtA1eMlwtiBEjX8hSLtg+EmSF+A==` | `23f90fa438b4543d94daa4d7bc0e1cff2969e32a` |
| `@cognovis/fhir-billing-engine` | 0.11.0 | `sha512-UwaCsiIjkioWJ7UCUXLFkNOq5syBeJCb5V9gqvBO7mJcFIxTxbUoFdeOdqjVj3/SLR1ePP/N5tvxoqXOI3PSMw==` | `5213efb4c686564ecc26c6b1a93b0bb2c294b2f2` |
| `@cognovis/fhir-billing-sdk` | 0.11.0 | `sha512-SdjQN6Ox+tkzIAYoW1TaLnGmVRhtbIPJ0hKNaqwyXqAkoGxGWoR9EG6WyzV/pnq0AAL3KXL4eBluGLbLKtNq2Q==` | `d3309618feda554bc0510ca75617e7c63e280d06` |

## [0.10.1] - 2026-10-06

### Fixed

- **cognovis/fhir-billing-core#34**: The Billing SDK resolves a catalog edition member `url|version` to its single `active` resource when `retired` copies share that canonical version. The reference-data adapter keeps earlier snapshots as `retired` resources for rollback, and reloading an unchanged source writes new resources under the same `url|version`; 0.10.0 failed every evaluation of such a store with `SNAPSHOT_AMBIGUOUS` ("Catalog member ... matched more than one resource."). Now a single match is used as in 0.10.0, whatever its status (a non-active native catalog definition or rule set still fails the active-only carrier rule with `SNAPSHOT_STALE`); among several matches the single `active` one is used; two or more `active` matches stay `SNAPSHOT_AMBIGUOUS`; several matches without an `active` one are `SNAPSHOT_STALE` instead of `SNAPSHOT_AMBIGUOUS`. The member search receipts still record every resource the search returned; the resource-version evidence and the writer preconditions name only the resource that was used.

### Changed

- Consumer effect: a practice whose reference-data store keeps retired copies beside the active catalog definitions and rule sets (persistent and reloaded installations, including MIRA dev instances, after a reload under reference-data adapter 0.1.17) gets the same `allow`, `block` or `unavailable` result as with the active resources alone, instead of `unavailable` with `SNAPSHOT_AMBIGUOUS`. No API, type or reason-code change; consumers update the pin from 0.10.0 to 0.10.1.
- Publish the four npm units at 0.10.1. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-06 from tag `v0.10.1` (merge commit `9acec4595d8776c43df82e19a24fa7b90f040e0b`) by release run [37460934820](https://github.com/cognovis/fhir-billing-core/actions/runs/37460934820). After publication, `node scripts/verify-release.mjs --published` passed from a checkout with the merge commit tree and the IG build output of that tree: 4 npm tarballs and 13 FHIR resources, private registry responses verified. `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.10.1 | `sha512-peLpx/qMEVcjb0rxVs5rHg/rVcSHasn4sByzqQz+z55/dI7wc0w1+ih0iG8z5nI+IJl5fltc+VjjwXRUgCVUAw==` | `41960333a089fc92d7d737a15f9cf229b3b72feb` |
| `@cognovis/fhir-billing-rules` | 0.10.1 | `sha512-mlsaLLA8zd4Y61AyHTk7nJ4szLWAf8o+1/WGzxEvKdKEQ0lu+P6h9EIZmyjh870ZE17iwan2tk36KiawVisvLA==` | `3e4148048a06985f45e0c0df0a63b274fae8ffbb` |
| `@cognovis/fhir-billing-engine` | 0.10.1 | `sha512-dgbF2bQs7yTPzpvxfb9ynnHcE+X612UCAZKr4eDYE+uHlfhSKuqRTr+XZIgwy1et/Bq+ubd0XosVyel7VsFdTg==` | `7961a04376594f3b4204f6f855f82eb156ef1f99` |
| `@cognovis/fhir-billing-sdk` | 0.10.1 | `sha512-vSYdb2YdKZtFJjQjJas1JueeFx4Etd5WYg60cR7r9OjWasRA1Mf9pCCijT89f1NoiyUIRv5UfdPB+1bZnQvezg==` | `a41c7a17bd8b823e980d0e35003c1b3ca6091b62` |

## [0.10.0] - 2026-10-06

### Added

- **cognovis/fhir-billing-core#31**: The reason code `CATALOG_PARTIAL` joins `BILLING_REASON_CODES`, the SDK reason-code unions (`BillingAllowReasonCode` is now `ELIGIBLE | CATALOG_PARTIAL`) and the `billing-reason` CodeSystem as a top-level advisory beside `ELIGIBLE`. The Billing SDK appends it to an `allow` or a rule `block` when the admitted catalog or rule-set edition is `partial`; its `details` carry the selected catalog edition's `canonical` and `version`. It never changes the decision, `unavailable` results do not carry it, and a `complete` edition never carries it. Direct engine consumers see the same state: `BillingResult` gains the optional `advisories` field, which `evaluateBillingCase` sets to `[{ code: 'CATALOG_PARTIAL', details: { edition } }]` on an `accepted` or `rejected` result of a partial catalog or rule-set edition and omits otherwise (complete editions and every `needs-review` result), so existing results are unchanged.
- Billing SDK catalog-edition selection by billed coding: when `catalog` is absent and several editions are in force, the SDK searches `ChargeItemDefinition` by each unique `system|code` of the stored ChargeItems and the prospective charge (each search is recorded in the receipts) and keeps the editions whose `composed-of` members contain a matching definition for every coding. Exactly one is selected; none is `unavailable` with `SNAPSHOT_MISSING`; more than one is `SNAPSHOT_AMBIGUOUS`. The server must support the token search parameter `code` on `ChargeItemDefinition` (Aidbox does); a coding search that returns any definition without the requested coding (an ignored or unsupported parameter) fails closed with `SNAPSHOT_MALFORMED`.
- Billing SDK rule-set resolution from the selected edition: `EvaluateBillingAccountInput.ruleSet` is optional. Without it, the edition's single member Library with artifact-kind `rule-set` is used; none is `SNAPSHOT_MISSING`, more than one `SNAPSHOT_AMBIGUOUS`.

### Changed

- Admission of `partial` catalog editions (product-owner decision, 2026-10-06): completeness `partial` is no longer a withholding reason. `admitBillingRuleSet` adds `ADMISSION_INCOMPLETE` only for completeness `unknown`, and the SDK's native admission is `admitted` for `complete` or `partial` sources when both artifacts are entitled. Source completeness aggregates fail-closed: any source that is neither `complete` nor `partial` (for example `unknown`) makes the edition `unknown`, even beside a `partial` source. A partial edition therefore evaluates its decoded rules: a violation is a real `block` (for example `MULTIPLIER_JUSTIFICATION_REQUIRED`), a clean case is `allow` with `CATALOG_PARTIAL`, and a `needs-review` finding (for example `ACTUAL_MULTIPLIER_UNAVAILABLE`) stays `unavailable`. This is a deliberate fail-open for constraints the catalog publisher has not decoded. Unentitled, expired, unavailable, incompatible and digest-mismatched editions and completeness `unknown` stay `unavailable` as in 0.9.0. Legacy admission-state extensions follow the same rule.
- An explicit `catalog`, an explicit `ruleSet`, and a single in-force edition behave as in 0.9.0, without coding searches.
- Consumer effect: MIRA shows `CATALOG_PARTIAL` as a visible warning on `allow` and `block`, and drops its global active rule-set lookup by omitting `ruleSet` (and `catalog`), so each fee schedule's edition and rule set are resolved from the billed codes. Pair with Billing DE 0.3.7. Omitting `ruleSet` needs editions that carry exactly one rule-set member, which the reference-data-adapter publication provides (separate work order there). A consumer that exhaustively switches on `BillingAllowReasonCode` must handle `CATALOG_PARTIAL`.
- README documents partial-edition admission, `CATALOG_PARTIAL`, the optional `ruleSet` and edition selection.
- Publish the four npm units at 0.10.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-06 from tag `v0.10.0` (merge commit `377beb0225f2fd64dfa63ab2e864cdd088b20096`) by release run [37456276668](https://github.com/cognovis/fhir-billing-core/actions/runs/37456276668). After publication, `node scripts/verify-release.mjs --published` passed from a checkout with the merge commit tree and a fresh `cognovis-fhir ig build` output: 4 npm tarballs and 13 FHIR resources, private registry responses verified. The same tarballs are attached to the [GitHub release v0.10.0](https://github.com/cognovis/fhir-billing-core/releases/tag/v0.10.0). `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.10.0 | `sha512-bHy8p1/UmlNMlzMnrrt0lm5n6OlhMan6tL1H9zPMUeJXVj8tTiTAH4WLlr2HtbmKbh8B5yMR4yv5GiMOfViMeg==` | `2e7c0faef83377d6b4ad7715acce77b71d703898` |
| `@cognovis/fhir-billing-rules` | 0.10.0 | `sha512-HJW/ilP3j3iOwZpkPArVvzabep0QUgdWY9qAg7d+EdMbsdrpUHscycPCmwkOv8mnPa2n4QBxcS9gy1eFhRJUVg==` | `66945e06467b3c95b6e29936a0b10b952539a62b` |
| `@cognovis/fhir-billing-engine` | 0.10.0 | `sha512-fTgQC0sGWT0Ukhqrmc1F69qDEeA5eSmJ5BaS8pAYUWiQpit9nKPo5+poUsMPDvUYA8F9yMMnBBsj7bAkcPDdNQ==` | `da8a7770adca80006803c8a5e4807a9eed090708` |
| `@cognovis/fhir-billing-sdk` | 0.10.0 | `sha512-mUcz7+bTJRYI3jA/uUrLMhUGvyWmBUwvOpf9e+IbhtTHczly3psx1Qj6auPmB1wjRaH9u1MiOLu0Qyg98u8ROA==` | `64a8607e3854945ef9537ccdf8d0050cdcaf59fd` |

## [0.9.0] - 2026-10-06

### Added

- **cognovis/fhir-billing-core#28**: `bounded-multiplier` accepts a rule without `maximum`. The multiplier then has no upper bound: `MULTIPLIER_OUT_OF_BOUNDS` fires only below `minimum`, and a line above `standardThreshold` takes the threshold path (`justificationWaivesThreshold`, `agreementOverride`, `MULTIPLIER_JUSTIFICATION_REQUIRED` or `MULTIPLIER_THRESHOLD_EXCEEDED`). With `minimum: 1`, `standardThreshold: 2.3`, `justificationWaivesThreshold: true` and `aboveThresholdEffect: 'reject'`, a justified line at 4.0 or 10 is `allow` with `ELIGIBLE`, and an unjustified one is `block` with `MULTIPLIER_JUSTIFICATION_REQUIRED`. The check decides legality under the rule, not payer acceptance; there is no payer-acceptance reason code.

### Changed

- The `bounded-multiplier` class contract in `BILLING_RULE_CLASS_DEFINITIONS` requires `selector` and `minimum`; `maximum` is no longer a required parameter. When `maximum` is present it is still validated as a finite number with `minimum <= maximum` and `standardThreshold <= maximum`, and rules that set it behave as in 0.8.0, including `MULTIPLIER_OUT_OF_BOUNDS` above `maximum` for a justified line. Rule semantic major 4 and payload schema 2 are unchanged.
- Consumer effect: a rule without `maximum` needs Billing Core 0.9.0. A 0.8.x rule-set definition throws `BillingInputError` (`requires parameter maximum`); through the 0.8.x Billing SDK the evaluation fails closed as `unavailable` with `SNAPSHOT_MALFORMED`, not `SNAPSHOT_INCOMPATIBLE`, because semantic major 4 and payload schema 2 are unchanged. `cognovis/fhir-billing-de` can then drop `maximum: 3.5` from `german-rule-30` and `german-rule-40` so a justified GOÄ or GOZ factor above 3.5 is allowed (separate work order there). MIRA and hkp-engine must bump Billing Core to 0.9.0 together with that DE package.
- README states that `maximum` is optional and documents the decision for a rule without `maximum`.
- Publish the four npm units at 0.9.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-06 from tag `v0.9.0` (merge commit `c9d99618bbb2a78a612606627aadc0efd0aad6a5`) by release run [37443277644](https://github.com/cognovis/fhir-billing-core/actions/runs/37443277644). After publication, `node scripts/verify-release.mjs --published` passed from a checkout with the merge commit tree and a fresh `cognovis-fhir ig build` output: 4 npm tarballs and 13 FHIR resources, private registry responses verified. The same tarballs are attached to the [GitHub release v0.9.0](https://github.com/cognovis/fhir-billing-core/releases/tag/v0.9.0). `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.9.0 | `sha512-axUApore1bVdM9e3ouZkqNsOa9sgLqw+YypgtfAntw8d7OLHGBNCCK8tGGW1YdKJoqu62GyMmGJI0rEkDj33+Q==` | `52ddbc7e23e786c2cc47a91beb3b182351c07dbd` |
| `@cognovis/fhir-billing-rules` | 0.9.0 | `sha512-6YaRciYge/ffv+2DLkNGkdoTgmgIJJfVq1lNj6LnqEi4LLgvw3mWEzGC+l9AxiSKmKRfPnEvBnQbk/TkTNl+6w==` | `d9a8ff83d8bcba249bde83dd17df8f87a0e1fcb3` |
| `@cognovis/fhir-billing-engine` | 0.9.0 | `sha512-qM+b8p0FJ+LEe3o7AutaBWHa7rm2E+iIBYDzV1jvBti/hWSNIgTq6M+JUNjulB0Nz8hvdP5O3P9vw9ARNvyNsQ==` | `b2c8d7af202a8a200aa385a507d39bcae39a5ed8` |
| `@cognovis/fhir-billing-sdk` | 0.9.0 | `sha512-OMOc3HkDgIrs+d0jcy1l1kmEr4jzQ1Npccccs9Apvri+K/fwtmE1mk7P4GrJHIc4JWbAjdsTaEzHuINZSPxbHg==` | `508cb8355450ca7a3a2a3e4bdd0b8390bc0538ce` |

## [0.8.0] - 2026-10-06

### Added

- **cognovis/fhir-billing-core#24**: The Billing SDK projects R4 `ChargeItem.factorOverride` onto `BillingLine.actualMultiplier` for stored and prospective ChargeItems, so `bounded-multiplier` rules can evaluate real charges. A finite number above 0 is projected; an absent `factorOverride` or a number of 0 or below (`-1` means "not set yet") is no multiplier and keeps `ACTUAL_MULTIPLIER_UNAVAILABLE`; any other value, such as a string, fails as `SNAPSHOT_MALFORMED`. `priceOverride` handling is unchanged.
- The SDK projects the presence of a multiplier justification as the new optional boolean `BillingLine.multiplierJustified`. A justification is a `ChargeItem.reason` entry with non-blank `text` and no `coding`. Coded reason entries (diagnoses) and `ChargeItem.note` do not count. The justification text never enters the engine line, reasons, details or errors.
- `bounded-multiplier` accepts the optional boolean parameter `justificationWaivesThreshold`, which requires `standardThreshold`. When it is `true`, a line within the bounds and above the threshold produces no finding if it is justified, and the new reason code `MULTIPLIER_JUSTIFICATION_REQUIRED` with `aboveThresholdEffect` otherwise. `MULTIPLIER_OUT_OF_BOUNDS` is independent of the justification. The engine rejects a non-boolean `multiplierJustified` as a `BillingInputError`.
- `MULTIPLIER_JUSTIFICATION_REQUIRED` joins `BILLING_REASON_CODES`, the SDK reason-code unions and the `billing-reason` CodeSystem under `RULE_REJECTED`.

### Changed

- Rule sets without `justificationWaivesThreshold` behave as in 0.7.1: a multiplier above `standardThreshold` yields `MULTIPLIER_THRESHOLD_EXCEEDED`, whether or not the line is justified. Rule semantic major 4, payload schema 2 and the payload-v2 digest are unchanged. A 0.7.x evaluator admits a rule that sets `justificationWaivesThreshold` and ignores the parameter, so it still applies `MULTIPLIER_THRESHOLD_EXCEEDED` to justified lines; consumers must upgrade to 0.8.0 to waive the threshold.
- Consumer effect: a ChargeItem with a `factorOverride` above 0 now reaches `bounded-multiplier` rules with its multiplier instead of `ACTUAL_MULTIPLIER_UNAVAILABLE`. MIRA must write the multiplier justification to a text-only `ChargeItem.reason` entry; it currently writes it to `ChargeItem.note`, which does not count. The retired `cognovis/fhir-billing-de` rules `german-rule-30` and `german-rule-40` can be re-enabled with `justificationWaivesThreshold: true` (separate work order there).
- Publish the four npm units at 0.8.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.
- README documents the multiplier and justification sources and the decision for each case.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-06 from tag `v0.8.0` (merge commit `71e94a08ef7732ca8001c9f3dbbbbeed5113ee87`) by release run [37422741030](https://github.com/cognovis/fhir-billing-core/actions/runs/37422741030). After publication, `node scripts/verify-release.mjs --published` passed from a checkout with the merge commit tree and a fresh `cognovis-fhir ig build` output: 4 npm tarballs and 13 FHIR resources, private registry responses verified. The same tarballs are attached to the [GitHub release v0.8.0](https://github.com/cognovis/fhir-billing-core/releases/tag/v0.8.0). `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.8.0 | `sha512-rYZ6PPqcUArvB4t0uQbWhdfzF0MlrkVu4lTGwU9xr3JzYr49+/1TPLC1I2craEeqf7JMEFB/4h7N3dnquaI3+g==` | `a8c350d969f1436fc441cebac9896e820eb1ea4c` |
| `@cognovis/fhir-billing-rules` | 0.8.0 | `sha512-Z6STnvfHeDLmtJoV6DDXn5bgleAQAvgWWuo3Ltsf5+Si+o6RlK1jBTOoLmJr5s5um2d0kv2jWGooWmcXbS6qfg==` | `65916bb363d6fb5fbd7fc74a74ee74e7117781b6` |
| `@cognovis/fhir-billing-engine` | 0.8.0 | `sha512-5sAS2spLjbzZxsexIuo2/XYJMkFthg32k4XIDHpe3hiLEFSIu3lLiPtGHC54BLaanaP1hYH9CtMJLxFYK2mLwA==` | `d6e18691643537abc85ab731a586bdfea217793b` |
| `@cognovis/fhir-billing-sdk` | 0.8.0 | `sha512-P/yNlcO6jLw8kL3jQrGh33vdy6QBtwAtjt3pI/4griAHy9z19ayHLehN+uq4OOJ4+arpeegpAS3O1vIi3kZ28g==` | `14ac97f545ea0bb9209a50a7d5b05879f1afa678` |

## [0.7.1] - 2026-10-05

### Fixed

- **cognovis/fhir-billing-core#21**: A rule selector whose `codes` list is exactly `["*"]` now selects every line code, within `selector.system` when one is given, for every rule class. 0.7.0 matched `"*"` as a literal code, so rules scoped to every code matched no line and never fired. `"*"` mixed with other codes, and `"*"` in the `excluded` (`mutual-exclusion`) or `required` (`companion-required`) selectors, is now a `BillingInputError`. Rule semantic major 4, payload schema 2 and the payload-v2 digest are unchanged, so a 0.7.0 evaluator still admits such rules and silently ignores them; consumers must upgrade to enforce them.
- Consumer effect: the seven configured `cognovis/fhir-billing-de` German rules, `german-rule-10` to `german-rule-70`, all select `"*"` without a `selector.system` and start firing under 0.7.1. `"*"` without a system has no regime boundary: such a rule applies to every line of the case evaluated against the rule set it sits in. Under a regime-specific rule set the effect is per regime: lines in the private, bg and selective-contract regimes without the participating Contract are rejected with `CONTRACT_PARTICIPATION_REQUIRED` (`german-rule-50`, `-60`, `-70`). EBM and BEMA lines with a quantity above 1 are rejected (`german-rule-10`, `-20`, maximum 1). GOÄ and GOZ lines with a multiplier outside 1 to 3.5 are rejected, lines above 2.3 go to `needs-review`, and every selected line without a `multiplier` or `actualMultiplier` goes to `needs-review` with `ACTUAL_MULTIPLIER_UNAVAILABLE` (`german-rule-30`, `-40`). A rule set that combines rules of several regimes, such as the `cognovis/fhir-billing-de` example `german-ambulatory-rule-set-example` with all seven rules, checks every line against all seven: an EBM line without contracts is then rejected by `german-rule-50`, `-60` and `-70` and sent to `needs-review` by `german-rule-30` and `-40`. Scoping a rule to its regime, through a per-regime rule set or `selector.system`, is the rule author's responsibility.

### Changed

- Publish the four npm units at 0.7.1. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.
- README, ADR-001 and GLOSSARY document the selector contract.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-05 from tag `v0.7.1` (merge commit `113ed58f024ad32a9b57eb414edb2ed89f52096a`) by release run [37309275953](https://github.com/cognovis/fhir-billing-core/actions/runs/37309275953). After publication, the registry checks of `node scripts/verify-release.mjs --published` passed when run separately from a checkout with the merge commit tree: each published tarball matches the local candidate entry by entry, and the registry access responses were verified. Its final IG-output step needs the `cognovis-fhir ig build` output, which was not present on that host. The same tarballs are attached to the [GitHub release v0.7.1](https://github.com/cognovis/fhir-billing-core/releases/tag/v0.7.1). `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.7.1 | `sha512-gASwKZNxhaYkZuwctOaTni7k2ukT/ocNYXVdXgAnv8GWc5Btz6JHP4M767ATHaGrycGwcgiE4RQiAE+ViTtBtQ==` | `89625a6c9bf84e24ed3dd7cf0ca4d1c9c7f34d51` |
| `@cognovis/fhir-billing-rules` | 0.7.1 | `sha512-9UlSVsZxNlvst6EY7Idk3/dyFrH+JPoGWJsYxuPUTS4e0yb0b64+nXICt6sWSE4kZY2M1QE6sRZQScdZyLGAkg==` | `20119637d937e461fc914fce16a791a8e9df47bf` |
| `@cognovis/fhir-billing-engine` | 0.7.1 | `sha512-S/Neyzz1OXsO5ggKymdZZfPjVtnnMj6CefGEjcX6kz3VZFjkYpfuWuDNSVTJhMv9S6KSm3QV1e4t/gDnFLmG3Q==` | `3e8f470ebae00e08a3f6ae92d1e2c33994d567a7` |
| `@cognovis/fhir-billing-sdk` | 0.7.1 | `sha512-r0cZK/1CVSpp9efz9qTCKLoJDXf9/4wCsyg3S1C2AxKPE1V0uWhQdQac7bRKQN4eIMCSUNG+0ihZgSlh5p+Bjw==` | `da1955a51c452aa93d7557260446b5496fd50d94` |

## [0.7.0] - 2026-10-04

### Added

- **cognovis/fhir-billing-core#17**: `evaluateBillingAccount` checks an existing Account and every ChargeItem returned by the `account=Account/{id}` search without a prospective charge. An Account without ChargeItems is checked at `asOf`, still passes the catalog-edition and rule-set admission gates, and evaluates no placeholder line. It returns resource-version evidence and search receipts, but no writer preconditions.
- **cognovis/fhir-billing-core#17**: Both operations select the Coverage in force and the applicable Contract for every service date (`occurrenceDateTime`, else `occurrencePeriod.start`) from `Account.coverage` and the selected `Coverage.contract`, and return a selection record naming the Account, service dates, Coverage and Contract (reference, `versionId`, canonical identity), catalog edition (canonical, version, member-set digest) and rule set (canonical, version, payload digest).
- **cognovis/fhir-billing-core#17**: Typed reason codes as exported literal unions with runtime lists: `BILLING_SNAPSHOT_FAILURE_CODES`, `BILLING_SELECTION_BLOCK_CODES` (`COVERAGE_NOT_IN_FORCE`, `CONTRACT_NOT_APPLICABLE`), `BILLING_SELECTION_UNAVAILABLE_CODES` (`SERVICE_DATE_MISSING`, `COVERAGE_UNLINKED`, `COVERAGE_INDETERMINATE`, `COVERAGE_SUBJECT_MISMATCH`, `COVERAGE_AMBIGUOUS`, `CONTRACT_UNLINKED`, `CONTRACT_INDETERMINATE`, `CONTRACT_AMBIGUOUS`, `CONTRACT_IDENTITY_MISSING`, `SELECTION_DIVERGES`) and `BILLING_PROSPECTIVE_CHARGE_CODES` (`PROSPECTIVE_QUANTITY_INVALID`, `PROSPECTIVE_ACCOUNT_MISMATCH`).
- **cognovis/fhir-billing-core#16**: Every public input, result, selection-record and reason type is exported from the `@cognovis/fhir-billing-sdk` root, including `BillingSnapshotProfiles`, `BillingFhirClient` and `BillingProfileDescriptor`. `scripts/verify-packed-portability.mjs` typechecks a consumer of that surface against the packed tarball and fails when one type disappears.
- The packed consumer (`scripts/packed-consumer/runner.mjs`) runs both operations outside the checkout with its own entitlement policy and canonical client and observes allow, block and unavailable for synthetic statutory-ambulatory, selective-contract, statutory-dental and private-dental cases.

### Changed

- Publish the four npm units at 0.7.0. `@cognovis/fhir-billing-sdk` keeps peering on `@cognovis/fhir-sdk` `^0.15.8`, the current latest.
- Contract participation in the engine case is the selected Contract's canonical identity (`Contract.url` and/or `Contract.instantiatesUri`) only. The SDK no longer reads Contracts referenced from ChargeItems, the prospective charge, `Account.extension` or `Account.contracts`, and no longer projects `Contract.identifier[0].value` or the Contract id.
- The README and CONTEXT document the account check, service-date selection, the selection record and the result union; the implementation plan names the canonical profile-bound client instead of a caller-injected transport.

### Breaking changes / migration

- `evaluateBillingSnapshot` is removed. Call `evaluateProspectiveCharge` and pass the ChargeItem as `prospectiveCharge` (was `prospectiveMutation`). `EvaluateBillingSnapshotInput` and `EvaluateBillingSnapshotResult` become `EvaluateProspectiveChargeInput` and `ProspectiveChargeResult`. Hosts that built a placeholder or zero-quantity ChargeItem to check an Account call `evaluateBillingAccount` instead.
- The result is a discriminated union on `decision`. Narrow before reading: `allow` and a rule `block` (`blockedBy: 'rule'`) always carry `case`, `ruleSet`, `admission` and a complete `selection`; a selection `block` (`blockedBy: 'selection'`) carries no case and a `selection` that ends at the blocking step; `unavailable` carries the parts resolved before the failure. Results now also carry `searches`; `evaluateBillingAccount` results carry no `writer`.
- Producers must link `Account.coverage[].coverage` to a Coverage with `status`, `period` and, where known, `beneficiary`, and link `Coverage.contract` to a Contract with `status`, `applies` and `url` or `instantiatesUri`. Accounts without that linkage, with several in-force Coverages that do not all carry distinct `Account.coverage.priority` values, with an Account subject and Coverage beneficiary that are not the same Patient reference (two relative `Patient/{id}` references match by id, two absolute `http(s)` URLs ending in `/Patient/{id}` only when identical, and an absolute reference never matches a relative one) while both sides are present, or with a Contract lacking a canonical identity now yield `unavailable`; a cancelled or out-of-period Coverage and a terminated, revoked, cancelled, rejected or out-of-period Contract yield `block`.
- Country `contract-participation` rule instances must set `parameters.contract` to the Contract's canonical `url` or `instantiatesUri`; an identifier value no longer matches.
- Every evaluated line needs a valid service date; a stored or prospective ChargeItem without a valid FHIR `occurrenceDateTime` or `occurrencePeriod.start` of at least a full date yields `unavailable` (`SERVICE_DATE_MISSING`). Coverage `period` and Contract `applies` bounds must be valid FHIR dates or dateTimes, else `unavailable` (`SNAPSHOT_MALFORMED`). A bound with a time is compared as an instant when it and the line carry zoned times; otherwise a timed bound on the service date makes the candidate indeterminate (`unavailable`). A prospective ChargeItem with quantity 0 or a non-integer quantity (`PROSPECTIVE_QUANTITY_INVALID`), or whose `ChargeItem.account` is missing, names another Account, or holds an entry without a literal reference (`PROSPECTIVE_ACCOUNT_MISMATCH`), yields `unavailable`. Stored ChargeItems with quantity 0 remain accepted.

### Published artifacts

Published on `https://npm.cognovis.de` on 2026-10-05 from tag `v0.7.0` (merge commit `96ac81cba54290120ae4bf4887081247cf464bf0`) by release run [37271989326](https://github.com/cognovis/fhir-billing-core/actions/runs/37271989326). After publication, `node scripts/verify-release.mjs --published` passed when run separately against the registry from a checkout of the merge commit tree. The same tarballs are attached to the [GitHub release v0.7.0](https://github.com/cognovis/fhir-billing-core/releases/tag/v0.7.0). `@cognovis/fhir-billing-sdk` peers on `@cognovis/fhir-sdk` `^0.15.8`.

| Package | Version | Integrity | SHA-1 |
|---|---|---|---|
| `@cognovis/fhir-billing-types` | 0.7.0 | `sha512-aLUoMAWfyM8qdsspXBGjL33RtAT9/DR5xwEVu1sBa68jeoQzSPVASvSFMbf4kCmuiGfeRLnCbZuu97ODRvvL8g==` | `55e87f1c257255d8f7081c4bd6a1b92cecd85516` |
| `@cognovis/fhir-billing-rules` | 0.7.0 | `sha512-rOLfGT94p8miqepasYswHj1rWTO0Z+KvhtaYusw6+IojON+ipQ0V0fAgqksKwEDI8+ZVND7J05bk8M4x1LnqSw==` | `5b42ec9ef968cbb3e995072c9e3389e0b0fecef8` |
| `@cognovis/fhir-billing-engine` | 0.7.0 | `sha512-rnaQbakejPU5iTD2yeWX0n5pKyXFgzFzcuKM77oeOyyCBiYNJBf8xO/uTXpXkcbE2xQwu/wpidRBlULPPeJ99Q==` | `2fd2cb507443e7a5a7ab9975219ae2ee9ca6f3d5` |
| `@cognovis/fhir-billing-sdk` | 0.7.0 | `sha512-ysEpEUdQLPJctqhJP3dfCwgpRGBCyFOOr3/g3pgJgmWlUXgon7+triOPfGqQ9+azUxnw8AUQ3bm6bePO/WRQag==` | `0ad323f59a869a560377699e31a4a2855b8630bf` |

## [0.6.6] - 2026-09-26

### Changed

- Publish the four npm units at 0.6.6. `@cognovis/fhir-billing-sdk` now peers on `@cognovis/fhir-sdk` `^0.15.8` (was the exact `0.15.3`); the development install sits on the `0.15.8` floor.
- Every billing-sdk release must raise the fhir-sdk peer floor to the current latest fhir-sdk. `scripts/fhir-sdk-peer-floor.mjs` (`npm run check:fhir-sdk-peer`) enforces it in the release workflow before packing and in `scripts/verify-release.mjs`; the billing-sdk `prepublishOnly` hook guards manual publishes. Packed portability installs the floor version. The development lockfile moves to `@cognovis/fhir-deidentification-sdk` 0.13.3 and `@cognovis/fhir-release` 0.4.5 through fhir-sdk 0.15.8.

## [0.6.5] - 2026-09-21

### Fixed

- **fbc-73v**: Align CONTEXT and IG home-page carrier wording with `application/json` Library attachments; expect public npm access and skip the generated native example when `fsh-generated` is absent.
- **fbc-lmo**: Bind Library payload digests to the official `billing-rule-set-digest` identifier system with the same missing/mismatch and duplicate-ambiguity rules as catalog-digest admission.

### Changed

- Publish the four npm units at 0.6.5 and pin `@cognovis/fhir-billing-sdk` to peer `@cognovis/fhir-sdk@0.15.3`. Release verification reads the live `latest` dist-tag instead of a hardcoded peer.
- **fbc-lmo**: Document `application/json` Library attachments and versioned JSON payloads; record the seven retired Billing Core extension identities in the canonical map.

## [0.6.4] - 2026-09-19

### Changed

- **fbc-bo4**: Replace Billing Core custom profiles and extensions with strict base R4 carrier conventions.
- **fbc-bo4**: Require tenant-bound entitlement evidence for native catalog and rule-set admission while retaining legacy read compatibility.
- **fbc-bo4**: Publish shared native `Library` builders, decoders, schemas, constants, and digest helpers.

## [0.6.3] - 2026-09-03

### Added

- **fbc-7co**: Evaluate billing snapshots through the canonical FHIR client ([88b268b](https://git.cognovis.de/cognovis/fhir-billing-core/commit/88b268b6dafeeca67cbdbe7aff7120727c340f8a))

### Documentation

- Document canonical FHIR client contract for evaluateBillingSnapshot ([4aa747a](https://git.cognovis.de/cognovis/fhir-billing-core/commit/4aa747a8480df4f42091ec1ae1cfa4a59907a942))

### Fixed

- **fbc-7co**: Keep canonical snapshot failures distinct ([6e054ad](https://git.cognovis.de/cognovis/fhir-billing-core/commit/6e054adcdfc4dd0977f90c91feb60aeffa77b9b6))
- **fbc-7co**: Classify canonical errors without instanceof ([e294f57](https://git.cognovis.de/cognovis/fhir-billing-core/commit/e294f5752e9f2035cfac2398612a1249cc432859))

### Internal

- **fbc-7co**: Prepare Billing Core 0.6.3 release ([7ad0ee8](https://git.cognovis.de/cognovis/fhir-billing-core/commit/7ad0ee8087905194c3bb8ee19bbfd62ee49bce5f))

## [0.6.2] - 2026-08-30

### CI/CD

- Retry Billing Core 0.6.1 validation ([037ad6c](https://git.cognovis.de/cognovis/fhir-billing-core/commit/037ad6c9f08a900c5102f0beb83edd12a3a0d04c))

### Internal

- **fbc-u63**: Prepare Billing Core 0.6.1 release ([03fa38e](https://git.cognovis.de/cognovis/fhir-billing-core/commit/03fa38eb804532564ce764aad623b30eb839cade))
- **fbc-u63**: Prepare Billing Core 0.6.2 fix-forward ([f3ac92a](https://git.cognovis.de/cognovis/fhir-billing-core/commit/f3ac92a4936c013b87176be7b95b8b276d64caba))

### Technical

- Keep source validation independent of generated IG output ([c14302b](https://git.cognovis.de/cognovis/fhir-billing-core/commit/c14302b74634da0d80ced38a2d18e892983184ff))

## [0.6.0] - 2026-08-30

### Added

- **fbc-n4d**: Pin catalog editions to reusable definition versions ([3861f36](https://git.cognovis.de/cognovis/fhir-billing-core/commit/3861f36e5df9b3ded52066f7133532a8e8e527c6))

### Documentation

- **fbc-n4d**: Record catalog edition identity in changelog ([f622f24](https://git.cognovis.de/cognovis/fhir-billing-core/commit/f622f24f5fda077ad5c53c928aaae3aa1be4cd74))
- **fbc-n4d**: State consecutive-period service-date resolution ([67710b0](https://git.cognovis.de/cognovis/fhir-billing-core/commit/67710b098fa753ec14ba066f4d35595378abfdf4))
- **fbc-n4d**: State mixed member versions and writer binding ([69bcef9](https://git.cognovis.de/cognovis/fhir-billing-core/commit/69bcef949f980a3dada698b6710bcab03d969f86))

### Fixed

- **fbc-n4d**: Admit nested catalog edition contracts ([f3d41cf](https://git.cognovis.de/cognovis/fhir-billing-core/commit/f3d41cf75e42f41dc9faea733a5e1f0879bc9d22))
- **fbc-n4d**: Select editions before overlap and memoize members ([db5f474](https://git.cognovis.de/cognovis/fhir-billing-core/commit/db5f4749f78aab15e272318fc77d29d789f90afd))

### Internal

- **beads**: Record catalog-edition claim ([a23bcbc](https://git.cognovis.de/cognovis/fhir-billing-core/commit/a23bcbce52c862976376dc2eef091fdf81647b4d))
- Record fbc-n4d close in beads interactions log ([d8f5c1b](https://git.cognovis.de/cognovis/fhir-billing-core/commit/d8f5c1b75bb85eeeb9ca3eaa4d21c5b071c2cdff))
- Release de.cognovis.fhir.billing.core@0.6.0 ([5640dc0](https://git.cognovis.de/cognovis/fhir-billing-core/commit/5640dc06655ee3487fcb44336c591374ef3d7908))

## [0.5.0] - 2026-08-27

### Added

- **billing**: Add minimum evidence rule ([04f2440](https://git.cognovis.de/cognovis/fhir-billing-core/commit/04f244039d34c6c43ef59aaa1a7012e1a27c60ea))
- **fmgt-btik**: Add fhir-billing-sdk for authoritative snapshot evaluation ([61508f8](https://git.cognovis.de/cognovis/fhir-billing-core/commit/61508f8557b505d40cf73ab681a50b5eaf93df4f))

### Fixed

- **billing**: Validate all evidence sources ([3fa796d](https://git.cognovis.de/cognovis/fhir-billing-core/commit/3fa796d68260e8142c53de0e120bdd95d8bbafb8))
- **fmgt-btik**: Fail-closed snapshot completeness and writer identity binding ([49b376e](https://git.cognovis.de/cognovis/fhir-billing-core/commit/49b376e38a9468b876ec45ad76e39e4543a4ce69))
- **fmgt-btik**: Reject duplicate search pages and fail-closed locators ([dd11924](https://git.cognovis.de/cognovis/fhir-billing-core/commit/dd11924cd1513f8fa54b1abcdfdbeaa545fbe055))

### Internal

- **library**: Record lockfile and managed gitignore ([6a954ff](https://git.cognovis.de/cognovis/fhir-billing-core/commit/6a954ff98dbc538a45186167d83e58bd106a3e54))
- **library**: Record lockfile and managed gitignore ([e4f9aa3](https://git.cognovis.de/cognovis/fhir-billing-core/commit/e4f9aa3e2360007742a837659a015bd6ded06bb5))
- **library**: Record lockfile and managed gitignore ([7d64d37](https://git.cognovis.de/cognovis/fhir-billing-core/commit/7d64d37a3852861b577ee2fe4689beba93cb8398))

### Technical

- **billing**: Validate generated oracle rule sets ([6ebf466](https://git.cognovis.de/cognovis/fhir-billing-core/commit/6ebf46605e258c3ecf697643feb2eeb8215f40e6))

## [0.4.1] - 2026-08-21

### Added

- **fbc-4oy**: Deliver neutral billing core ([f0055a8](https://git.cognovis.de/cognovis/fhir-billing-core/commit/f0055a8e9d77920dada116e7f461cc187bc76fac))
- **fbc-0p8**: Preserve must-understand billing semantics ([4adb73f](https://git.cognovis.de/cognovis/fhir-billing-core/commit/4adb73f238c0d4f98a799344ff55440a12159ee6))
- **fbc-2a9**: Carry six further rule families in the neutral vocabulary ([0187007](https://git.cognovis.de/cognovis/fhir-billing-core/commit/01870070807f24f58fed36d5d904def36b86d65b))
- **fbc**: Carry the rule payload as an Attachment and validate against a reachable terminology server ([738ac99](https://git.cognovis.de/cognovis/fhir-billing-core/commit/738ac99696d0614d57236c5e2e398d6863e78bfa))
- **fbc-qta**: Carry optional terminology version on engine Coding ([83c91e7](https://git.cognovis.de/cognovis/fhir-billing-core/commit/83c91e74c88c4b888b85e1f7f6687d4b62f8d82b))
- **fbc-n5k**: Resolve catalog unit prices before value evaluation ([8d68e36](https://git.cognovis.de/cognovis/fhir-billing-core/commit/8d68e3661108e5933d097d2a7531ce50115c7037))

### CI/CD

- **fbc-d4n**: Add build-free source validation on the fhir-ig runner ([7eaf155](https://git.cognovis.de/cognovis/fhir-billing-core/commit/7eaf155ad99ea21ec9e0348ea575d7ebf3955626))

### Documentation

- **fbc-4oy**: Record billing core implementation plan ([cce0050](https://git.cognovis.de/cognovis/fhir-billing-core/commit/cce005007feb281a5d36d84bb66833200b0264f9))
- **fmgt-0h5**: Header describes the scheduled central verification ([ab790f3](https://git.cognovis.de/cognovis/fhir-billing-core/commit/ab790f3244a90d8b12d2372ae642213fc879b228))

### Fixed

- **fbc**: Resolve the IG template from the private registry ([9c38384](https://git.cognovis.de/cognovis/fhir-billing-core/commit/9c383848f19b0e47c5a9473d0f71ec4b99e49a98))
- **fmgt-0h5**: Refuse stale fsh-generated output in the type and release checks ([e13c2ef](https://git.cognovis.de/cognovis/fhir-billing-core/commit/e13c2efd19a7af75f9ac49f7baa7188c6c601eb7))
- **fbc**: Align workspace dependency pins and BILLING_CORE_VERSION with 0.4.0 ([4900d8d](https://git.cognovis.de/cognovis/fhir-billing-core/commit/4900d8d57f8ffeacf44c5ad3178aae9c7020ba49))
- **fbc-qta**: Cascade 0.4.1 publication pins ([1a41a4b](https://git.cognovis.de/cognovis/fhir-billing-core/commit/1a41a4ba003f1957f59361ebe696f245b9f60db4))
- **fbc-n5k**: Pin IG 0.4.1 and reject catalog zero prices ([7b589ff](https://git.cognovis.de/cognovis/fhir-billing-core/commit/7b589fff14866e2af8fe8bcc1257f5ee75254076))
- **fbc-n5k**: Treat every numeric zero as a missing catalog price ([d64b9dd](https://git.cognovis.de/cognovis/fhir-billing-core/commit/d64b9dd74537a03e2c283a5169f0fc0fd716f5da))
- Strip JAVA_TOOL_OPTIONS from Publisher java -version probe ([8569878](https://git.cognovis.de/cognovis/fhir-billing-core/commit/8569878dced3a3636228fde7ffbe2bb4e71e771e))
- Report Java 17 major to fhirscripts version probe ([3bca86d](https://git.cognovis.de/cognovis/fhir-billing-core/commit/3bca86d88ee10dff953d6d9c5e0a70dff0cff6a5))

### Internal

- Scaffold Apache-2.0 Billing Core repository ([72f4ad0](https://git.cognovis.de/cognovis/fhir-billing-core/commit/72f4ad0533b019f8067e12df348df497f9f1a687))
- Pin Node 24 via .nvmrc ([0d7e8e3](https://git.cognovis.de/cognovis/fhir-billing-core/commit/0d7e8e3b9b713031819752077a9bd0f30c242fe5))
- **beads**: Switch to repo-local embedded Dolt engine ([b80a8ed](https://git.cognovis.de/cognovis/fhir-billing-core/commit/b80a8edd91fa1811122fc413f52584b2cd510aa0))
- **fmgt-ayt**: Move CI home from .github to .forgejo ([00387b4](https://git.cognovis.de/cognovis/fhir-billing-core/commit/00387b4df03819d8e5ca29fc1b482fdfae945de4))
- Ignore Library-managed project installs (fhir-ig workspace) ([9048af4](https://git.cognovis.de/cognovis/fhir-billing-core/commit/9048af4facfa239f6363415790f2106f20536638))
- **fmgt-0h5**: Route the IG toolchain exclusively through cognovis-fhir ig build ([bf016ca](https://git.cognovis.de/cognovis/fhir-billing-core/commit/bf016cae099aa01ea837520512b022684c2a9381))
- Add gematik publication-request for 0.4.1 ([107e09d](https://git.cognovis.de/cognovis/fhir-billing-core/commit/107e09d4ab89317bc7bcd6991f545e9ddb74a095))

### Build

- **fmgt-751**: Bound the IG Publisher heap ([028fb0f](https://git.cognovis.de/cognovis/fhir-billing-core/commit/028fb0f02df4972f0dfdeabc172dd4a3d711fd05))
