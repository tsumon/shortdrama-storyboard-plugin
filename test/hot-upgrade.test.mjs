import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createAuthorTestkit, createPluginTestHost } from '@agnes/host/author-testkit'
import { createStoryboardPluginV1, createStoryboardPluginV2 } from '../dist/index.js'

const packageDir = fileURLToPath(new URL('../', import.meta.url))

const CAPABILITIES = {
  ui: true,
  store: true,
  tools: {
    prefix: 'storyboard_',
    names: ['storyboard_list', 'storyboard_create', 'storyboard_update', 'storyboard_delete'],
  },
}

test('hot upgrade 0.1.0 -> 0.2.0 pins existing session to 0.1.0, adopts 0.2.0 for new sessions, migrates reads forward, and fences stale profile store writes', async () => {
  const v1 = createStoryboardPluginV1('0.1.0')
  const v2 = createStoryboardPluginV2('0.2.0')

  const kit = await createAuthorTestkit({
    packageId: 'shortdrama-storyboard',
    plugin: v1.plugin,
    version: '0.1.0',
    capabilities: CAPABILITIES,
  })

  try {
    // 1. Open legacy session on 0.1.0 and write shot #1 without cameraMovement
    const legacySession = await kit.openSession({ key: 'episode-legacy' })
    const pinV1 = legacySession.generation
    assert.ok(pinV1, 'Expected initial generation pin for legacy session')

    const v1Created = await legacySession.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'Opening rain alley shot written by v0.1.0.',
      dialogue: 'Remember this night.',
      durationSeconds: 3.5,
      status: 'draft',
    })
    assert.notEqual(v1Created.isError, true, JSON.stringify(v1Created))
    assert.equal(v1Created.structured.pluginVersion, '0.1.0')
    assert.equal('cameraMovement' in v1Created.structured.shot, false)

    // 2. Hot reload plugin from 0.1.0 -> 0.2.0 (adds cameraMovement field)
    const pinV2 = await kit.reload({
      plugin: v2.plugin,
      version: '0.2.0',
      capabilities: CAPABILITIES,
    })
    assert.notEqual(pinV2, pinV1, 'Reload must publish a distinct generation id')
    legacySession.assertPinned(pinV1)

    // 3. New session binds to 0.2.0 and reads the same profile OwnedStore written by 0.1.0
    const freshSession = await kit.openSession({ key: 'episode-upgraded' })
    freshSession.assertPinned(pinV2)

    const v2InitialList = await freshSession.invoke('storyboard_list', {})
    assert.notEqual(v2InitialList.isError, true, JSON.stringify(v2InitialList))
    assert.equal(v2InitialList.structured.pluginVersion, '0.2.0')
    assert.equal(v2InitialList.structured.shots.length, 1)
    assert.equal(v2InitialList.structured.shots[0].shotNumber, 1)
    assert.equal(v2InitialList.structured.shots[0].cameraMovement, 'static')

    const v2Created = await freshSession.invoke('storyboard_create', {
      shotNumber: 2,
      visualDescription: 'Dramatic push-in reveal in the lobby.',
      dialogue: 'You lied to everyone.',
      durationSeconds: 4.5,
      status: 'draft',
      cameraMovement: 'dolly_in',
    })
    assert.notEqual(v2Created.isError, true, JSON.stringify(v2Created))
    assert.equal(v2Created.structured.pluginVersion, '0.2.0')
    assert.equal(v2Created.structured.shot.cameraMovement, 'dolly_in')

    // 4. Existing session remains pinned to 0.1.0:
    //    - Host fences superseded generation from profile OwnedStore with CAPABILITY_DENIED
    //      to prevent split-brain writes, and the tool surfaces a clear migration hint
    //    - Its tool schema is still v0.1.0 (rejects v0.2.0-only cameraMovement parameter)
    const v1FencedRead = await legacySession.invoke('storyboard_list', {})
    assert.equal(v1FencedRead.isError, true)
    assert.match(v1FencedRead.content[0].text, /CAPABILITY_DENIED/)
    assert.match(v1FencedRead.content[0].text, /superseded plugin generation/)

    await assert.rejects(
      legacySession.invoke('storyboard_update', {
        shotNumber: 2,
        cameraMovement: 'tracking',
      }),
      /unknown parameter|allowed fields: id, shotNumber/,
    )

    // Active 0.2.0 session continues serving both shots cleanly
    const v2AfterCheck = await freshSession.invoke('storyboard_list', {
      cameraMovement: 'dolly_in',
    })
    assert.notEqual(v2AfterCheck.isError, true)
    assert.equal(v2AfterCheck.structured.matchedCount, 1)
    assert.equal(v2AfterCheck.structured.shots[0].shotNumber, 2)
    assert.equal(v2AfterCheck.structured.summary.totalDurationSeconds, 8)

    legacySession.assertPinned(pinV1)
    freshSession.assertPinned(pinV2)
  } finally {
    await kit.dispose()
  }
})

test('storage schema is bidirectionally compatible across 0.1.0 -> 0.2.0 -> rollback 0.1.0 -> re-upgrade 0.2.0 without losing cameraMovement', async () => {
  const storeDir = await mkdtemp(join(tmpdir(), 'storyboard-compat-'))
  const v1 = createStoryboardPluginV1('0.1.0')
  const v2 = createStoryboardPluginV2('0.2.0')
  let host
  try {
    // Step 1: 0.1.0 writes shot #1
    host = await createPluginTestHost(v1.plugin, { packageDir, storeDir })
    const s1 = await host.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'V1 establishing shot.',
      durationSeconds: 3,
      status: 'draft',
    })
    assert.notEqual(s1.isError, true)
    await host.dispose()

    // Step 2: 0.2.0 reads shot #1 (defaulting cameraMovement) and writes shot #2 with dolly_in
    host = await createPluginTestHost(v2.plugin, { packageDir, storeDir })
    const listV2 = await host.invoke('storyboard_list', {})
    assert.equal(listV2.structured.shots[0].cameraMovement, 'static')

    const s2 = await host.invoke('storyboard_create', {
      shotNumber: 2,
      visualDescription: 'V2 push-in climax.',
      dialogue: 'Cut!',
      durationSeconds: 5,
      status: 'draft',
      cameraMovement: 'dolly_in',
    })
    assert.notEqual(s2.isError, true)
    await host.dispose()

    // Step 3: Roll back active runtime to 0.1.0 on the same storeDir
    host = await createPluginTestHost(v1.plugin, { packageDir, storeDir })
    const listAfterRollback = await host.invoke('storyboard_list', {})
    assert.notEqual(listAfterRollback.isError, true, JSON.stringify(listAfterRollback))
    assert.equal(listAfterRollback.structured.shots.length, 2)
    assert.equal('cameraMovement' in listAfterRollback.structured.shots[1], false)

    // 0.1.0 updates shot #2 status; unknown v0.2.0 fields must be preserved in storage
    const updatedByV1 = await host.invoke('storyboard_update', {
      shotNumber: 2,
      status: 'completed',
    })
    assert.notEqual(updatedByV1.isError, true, JSON.stringify(updatedByV1))
    assert.equal(updatedByV1.structured.shot.status, 'completed')
    await host.dispose()

    // Step 4: Re-upgrade to 0.2.0 -> shot #2 keeps BOTH v0.1.0 status update AND v0.2.0 cameraMovement!
    host = await createPluginTestHost(v2.plugin, { packageDir, storeDir })
    const finalList = await host.invoke('storyboard_list', {})
    assert.notEqual(finalList.isError, true)
    assert.equal(finalList.structured.shots.length, 2)
    assert.equal(finalList.structured.shots[1].status, 'completed')
    assert.equal(finalList.structured.shots[1].cameraMovement, 'dolly_in')
    assert.equal(finalList.structured.summary.totalDurationSeconds, 8)
  } finally {
    await host?.dispose()
    await rm(storeDir, { recursive: true, force: true })
  }
})
