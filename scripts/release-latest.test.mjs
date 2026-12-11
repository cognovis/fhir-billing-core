// Runs the release workflow's "Publish GitHub release" step against stubbed gh, git and sleep, so the
// step is proved to keep GitHub's latest release in place (cognovis/fhir-billing-core#40).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

/** The `run:` script of the named step: the lines indented deeper than its `run: |` line. */
function stepScript(workflow, name) {
  const lines = workflow.split('\n')
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`)
  assert.notEqual(start, -1, `step ${name} is missing`)
  const run = lines.findIndex((line, index) => index > start && line.trim() === 'run: |')
  const indent = lines[run].indexOf('run:')
  const body = []
  for (const line of lines.slice(run + 1)) {
    if (line.trim() !== '' && line.search(/\S/) <= indent) break
    body.push(line)
  }
  return body.join('\n')
}

const STUB_GH = `#!/usr/bin/env bash
echo "gh $*" >> "$STATE/calls"
case "$*" in
  "api repos/cognovis/fhir-billing-core/releases/latest --jq .id")
    count=$(( $(cat "$STATE/latest-reads") + 1 )); echo "$count" > "$STATE/latest-reads"
    if [ "$count" -ge "$MOVE_ON_READ" ]; then echo 999; else echo 477928139; fi ;;
  "api repos/cognovis/fhir-billing-core/releases/477928139 --jq .tag_name") echo v0.45.1 ;;
  "api --method PATCH"*) echo v0.45.1 ;;
  "release create"*|"release upload"*) ;;
  *) echo "unexpected gh $*" >&2; exit 2 ;;
esac
`

function runStep(moveOnRead) {
  const state = mkdtempSync(join(tmpdir(), 'release-latest-'))
  for (const [name, text] of [['gh', STUB_GH], ['git', '#!/usr/bin/env bash\necho 0123456789abcdef0123456789abcdef01234567\n'], ['sleep', '#!/usr/bin/env bash\necho "sleep $*" >> "$STATE/calls"\n']]) {
    writeFileSync(join(state, name), text)
    chmodSync(join(state, name), 0o755)
  }
  writeFileSync(join(state, 'latest-reads'), '0')
  writeFileSync(join(state, 'calls'), '')
  const script = stepScript(readFileSync('.github/workflows/release.yml', 'utf8'), 'Publish GitHub release')
  const result = spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    env: {
      PATH: `${state}:${process.env.PATH}`,
      STATE: state,
      MOVE_ON_READ: String(moveOnRead),
      GITHUB_REPOSITORY: 'cognovis/fhir-billing-core',
      GITHUB_STEP_SUMMARY: join(state, 'summary'),
      RELEASE_TAG: 'v0.46.0',
      TYPES_TARBALL: 'types.tgz',
      RULES_TARBALL: 'rules.tgz',
      ENGINE_TARBALL: 'engine.tgz',
      SCHEMA_FILE: 'schema.json',
    },
  })
  return { status: result.status, calls: readFileSync(join(state, 'calls'), 'utf8').trim().split('\n'), summary: result.status === 0 ? readFileSync(join(state, 'summary'), 'utf8') : '' }
}

describe('Publish GitHub release keeps the latest release', () => {
  it('pins the previous latest, creates the release without assets, uploads them, and checks the pointer twice', () => {
    const { status, calls, summary } = runStep(Number.POSITIVE_INFINITY)
    assert.equal(status, 0)
    const index = (prefix) => calls.findIndex((call) => call.startsWith(prefix))
    assert.ok(index('gh api --method PATCH repos/cognovis/fhir-billing-core/releases/477928139 -f make_latest=true') >= 0)
    assert.ok(index('gh api --method PATCH') < index('gh release create'))
    const create = calls[index('gh release create')]
    assert.match(create, /--latest=false/)
    assert.doesNotMatch(create, /\.tgz|schema\.json/)
    assert.ok(index('gh release upload v0.46.0 types.tgz rules.tgz engine.tgz schema.json') > index('gh release create'))
    assert.ok(calls.includes('sleep 30'))
    assert.match(summary, /Previous latest release: v0\.45\.1/)
  })

  it('fails when the latest release moves only after the pause', () => {
    // Read 1 records the previous latest, read 2 is the immediate check, read 3 follows the pause.
    assert.equal(runStep(3).status, 1)
    assert.equal(runStep(2).status, 1)
  })
})
