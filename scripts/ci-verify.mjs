#!/usr/bin/env node
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const withDist = process.argv.includes('--with-dist')

function readJson(relPath) {
  const fullPath = resolve(rootDir, relPath)
  assert.ok(existsSync(fullPath), `Missing required file: ${relPath}`)
  return JSON.parse(readFileSync(fullPath, 'utf8'))
}

function createMemoryStore() {
  const data = new Map()
  return {
    get(key) {
      const value = data.get(key)
      return value === undefined ? undefined : structuredClone(value)
    },
    set(key, value) {
      data.set(key, structuredClone(value))
    },
    transaction(fn) {
      const snapshot = new Map([...data.entries()].map(([k, v]) => [k, structuredClone(v)]))
      try {
        return fn()
      } catch (err) {
        data.clear()
        for (const [k, v] of snapshot.entries()) data.set(k, v)
        throw err
      }
    },
  }
}

// 1. Validate package.json, client/agnes.client.json, LICENSE, and source version consistency.
const pkg = readJson('package.json')
const clientManifest = readJson('client/agnes.client.json')
const tsconfig = readJson('tsconfig.json')

assert.equal(pkg.name, 'shortdrama-storyboard')
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package.json version must be valid semver')
assert.equal(pkg.type, 'module')
assert.equal(pkg.license, 'Apache-2.0')
assert.equal(pkg.exports, './dist/index.js')
assert.ok(Array.isArray(pkg.files) && pkg.files.includes('dist') && pkg.files.includes('client') && pkg.files.includes('LICENSE'))

const licenseText = readFileSync(resolve(rootDir, 'LICENSE'), 'utf8')
assert.ok(licenseText.includes('Apache License'), 'LICENSE must contain Apache License header')
assert.ok(licenseText.includes('Version 2.0, January 2004'), 'LICENSE must specify Version 2.0, January 2004')
assert.ok(licenseText.includes('END OF TERMS AND CONDITIONS'), 'LICENSE must contain full Apache 2.0 terms')
assert.ok(licenseText.includes('Copyright 2026 tsumon'), 'LICENSE must retain Copyright 2026 tsumon')

const indexSource = readFileSync(resolve(rootDir, 'src/index.ts'), 'utf8')
const versionMatch = indexSource.match(/PLUGIN_VERSION\s*=\s*['"]([^'"]+)['"]/)
assert.ok(versionMatch, 'src/index.ts must declare PLUGIN_VERSION')
assert.equal(versionMatch[1], pkg.version, 'src/index.ts PLUGIN_VERSION must match package.json version')

assert.ok(pkg.agnes && Array.isArray(pkg.agnes.plugins) && pkg.agnes.plugins.length === 1)
const pluginDecl = pkg.agnes.plugins[0]
assert.equal(pluginDecl.id, 'ext:shortdrama-storyboard/main')
assert.equal(pluginDecl.export, 'main')
assert.deepEqual(pluginDecl.inject, ['tools', 'services'])
assert.deepEqual(pluginDecl.services, ['storyboard.list', 'storyboard.mutate', 'storyboard.delete'])
assert.equal(pluginDecl.capabilities?.ui, true)
assert.equal(pluginDecl.capabilities?.store, true)
assert.equal(pluginDecl.capabilities?.tools?.prefix, 'storyboard_')
assert.deepEqual(pluginDecl.capabilities?.tools?.names, [
  'storyboard_list',
  'storyboard_create',
  'storyboard_update',
  'storyboard_delete',
])

for (const forbidden of ['network', 'filesystem', 'exec', 'secrets', 'credentials', 'model']) {
  assert.equal(pluginDecl.capabilities?.[forbidden], undefined, `Forbidden capability declared: ${forbidden}`)
}

assert.ok(Array.isArray(pkg.agnes.clientDescriptors) && pkg.agnes.clientDescriptors.length === 1)
const descriptor = pkg.agnes.clientDescriptors[0]
assert.equal(descriptor.rowId, pluginDecl.id)
assert.equal(descriptor.path, './client/agnes.client.json')

assert.ok(clientManifest.client && typeof clientManifest.client === 'object')
const client = clientManifest.client
assert.equal(client.id, 'shortdrama-storyboard')
assert.equal(client.lifetime, 'profile')
assert.equal(client.entry, './index.js')
assert.ok(existsSync(resolve(rootDir, 'client', client.entry)), 'Client entry script must exist')
assert.equal(client.publicConfig?.pluginVersion, pkg.version, 'agnes.client.json pluginVersion must match package.json')
assert.deepEqual(client.services, pluginDecl.services, 'agnes.client.json services must match package.json')
assert.ok(Array.isArray(client.homeEntries) && client.homeEntries.length >= 1)
assert.equal(client.homeEntries[0].id, 'shortdrama-storyboard')
assert.equal(tsconfig.compilerOptions?.strict, true)
assert.ok(existsSync(resolve(rootDir, 'docs/DESIGN.md')), 'docs/DESIGN.md must exist')
assert.ok(existsSync(resolve(rootDir, 'ai-logs/README.md')), 'ai-logs/README.md must exist')

console.log(`Manifest, client descriptor, and Apache-2.0 LICENSE checks passed (v${pkg.version}).`)

if (!withDist) {
  process.exit(0)
}

// 2. Pure-logic unit verification against compiled dist/* output.
const distIndex = await import(pathToFileURL(resolve(rootDir, 'dist/index.js')).href)
const distStore = await import(pathToFileURL(resolve(rootDir, 'dist/store.js')).href)
const distSchema = await import(pathToFileURL(resolve(rootDir, 'dist/schema.js')).href)
const distTools = await import(pathToFileURL(resolve(rootDir, 'dist/tools.js')).href)
const distServices = await import(pathToFileURL(resolve(rootDir, 'dist/services.js')).href)

assert.equal(distIndex.PLUGIN_VERSION, pkg.version)
assert.deepEqual(distSchema.SHOT_STATUSES, ['draft', 'pending_generation', 'completed'])
assert.equal(distSchema.DEFAULT_CAMERA_MOVEMENT, 'static')

const plainSchema = distSchema.toPlainJsonSchema(distSchema.createShotInputV2Schema)
assert.equal(plainSchema.type, 'object')
assert.equal(plainSchema.additionalProperties, false)
assert.ok(plainSchema.properties && 'cameraMovement' in plainSchema.properties)

// Store CRUD, summary math, filtering, and v0.1.0 <-> v0.2.0 compatibility
const store = createMemoryStore()
const v1Opts = { pluginVersion: '0.1.0', project: distStore.projectShotV1 }
const v2Opts = { pluginVersion: '0.2.0', project: distStore.projectShotV2 }

// Write under v0.1.0 without cameraMovement, read under v0.2.0 -> defaults to 'static'
const s1 = distStore.createShot(
  store,
  {
    shotNumber: 1,
    visualDescription: 'Opening rooftop establishing shot in heavy rain.',
    dialogue: 'We start at midnight.',
    durationSeconds: 3.5,
  },
  v1Opts,
)
assert.equal(s1.revision, 1)
assert.equal(s1.shot.status, 'draft')
assert.equal('cameraMovement' in s1.shot, false)

const listedV2 = distStore.listShots(store, {}, v2Opts)
assert.equal(listedV2.shots.length, 1)
assert.equal(listedV2.shots[0].cameraMovement, 'static')
assert.equal(listedV2.summary.totalDurationSeconds, 3.5)

// Write under v0.2.0 with cameraMovement='dolly_in', update status under v0.1.0 -> cameraMovement preserved!
const s2 = distStore.createShot(
  store,
  {
    shotNumber: 2,
    visualDescription: 'Slow push-in on protagonist.',
    durationSeconds: 4.25,
    status: 'pending_generation',
    extraFields: { cameraMovement: 'dolly_in' },
  },
  v2Opts,
)
assert.equal(s2.shot.cameraMovement, 'dolly_in')
assert.equal(s2.summary.totalDurationSeconds, 7.75)

const rolledBackUpdate = distStore.updateShot(
  store,
  { shotNumber: 2, status: 'completed' },
  v1Opts,
)
assert.equal(rolledBackUpdate.shot.status, 'completed')
assert.equal('cameraMovement' in rolledBackUpdate.shot, false)

const reUpgraded = distStore.listShots(store, { cameraMovement: 'dolly_in' }, v2Opts)
assert.equal(reUpgraded.matchedCount, 1)
assert.equal(reUpgraded.shots[0].shotNumber, 2)
assert.equal(reUpgraded.shots[0].status, 'completed')
assert.equal(reUpgraded.shots[0].cameraMovement, 'dolly_in')

// Validation error guards
assert.throws(
  () =>
    distStore.createShot(
      store,
      { shotNumber: 1, visualDescription: 'Duplicate', durationSeconds: 2 },
      v2Opts,
    ),
  (err) => err instanceof distStore.StoryboardError && err.code === 'DUPLICATE_SHOT_NUMBER',
)
assert.throws(
  () => distStore.updateShot(store, { shotNumber: 1 }, v2Opts),
  (err) => err instanceof distStore.StoryboardError && err.code === 'NO_FIELDS_TO_UPDATE',
)
assert.throws(
  () => distStore.updateShot(store, { shotNumber: 99, status: 'completed' }, v2Opts),
  (err) => err instanceof distStore.StoryboardError && err.code === 'SHOT_NOT_FOUND',
)
assert.throws(
  () => distStore.listShots(undefined, {}, v2Opts),
  (err) => err instanceof distStore.StoryboardError && err.code === 'STORE_UNAVAILABLE',
)

// Approval-gated delete metadata & service prepare()
const toolsV2 = distTools.createStoryboardToolsV2(pkg.version)
assert.deepEqual(
  toolsV2.all.map((t) => t.name),
  pluginDecl.capabilities.tools.names,
)
assert.equal(toolsV2.listTool.meta.isReadOnly, true)
assert.equal(toolsV2.deleteTool.meta.isDestructive, true)
assert.equal(toolsV2.deleteTool.meta.requiresApproval, 'always')

const servicesV2 = distServices.createStoryboardServicesV2(pkg.version)
assert.deepEqual(
  servicesV2.map((s) => s.name),
  pluginDecl.services,
)
const deleteService = servicesV2.find((s) => s.name === 'storyboard.delete')
assert.equal(deleteService.effectPolicy.isDestructive, true)
assert.equal(deleteService.effectPolicy.requiresApproval, 'always')

const controller = new AbortController()
const prepared = await deleteService.prepare(
  { shotNumber: 1, reason: 'Trimming pacing for pilot cut' },
  { signal: controller.signal, store },
)
assert.equal(prepared.input.shotNumber, 1)
assert.equal(prepared.presentation.shotNumber, 1)

const deleted = await deleteService.handler(
  { shotNumber: 1, reason: 'Trimming pacing for pilot cut' },
  { signal: controller.signal, store },
)
assert.equal(deleted.deleted.shotNumber, 1)
assert.equal(deleted.summary.totalShots, 1)
assert.equal(deleted.summary.totalDurationSeconds, 4.25)

// Verify tool execution through compiled toolsV2 with AbortSignal check
const toolListResult = await toolsV2.listTool.execute({}, { signal: controller.signal, store })
assert.equal(toolListResult.structured.summary.totalShots, 1)

console.log('Compiled TypeScript pure-logic & plugin contract tests passed.')
