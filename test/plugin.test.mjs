import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createPluginTestHost, scriptedModel } from '@agnes/host/author-testkit'
import { main } from '../dist/index.js'

const packageDir = fileURLToPath(new URL('../', import.meta.url))

test('storyboard tools and profile services share durable state across restart, enforce validation, and unload cleanly', async () => {
  const storeDir = await mkdtemp(join(tmpdir(), 'storyboard-store-'))
  let host
  try {
    host = await createPluginTestHost(main, { packageDir, storeDir })

    // Verify model tool call path using scriptedModel + host.invoke
    const scripted = scriptedModel([
      [
        {
          type: 'toolcall_end',
          via: 'native',
          call: {
            toolUseId: 'list-initial',
            ordinal: 0,
            name: 'storyboard_list',
            args: {},
          },
        },
      ],
    ])
    const request = {
      kind: 'inference',
      sessionKey: 'storyboard-test',
      slot: 'primary',
      route: 'demo',
      model: 'demo',
      contractId: null,
      derivedHash: '0'.repeat(64),
      system: 'test',
      messages: [],
      tools: [],
    }
    for (const event of await scripted.model.complete(request, new AbortController().signal)) {
      if (event.type === 'toolcall_end') {
        const initial = await host.invoke(event.call.name, event.call.args)
        assert.notEqual(initial.isError, true, JSON.stringify(initial))
        assert.equal(initial.structured.pluginVersion, '0.2.0')
        assert.deepEqual(initial.structured.shots, [])
        assert.equal(initial.structured.summary.totalDurationSeconds, 0)
      }
    }
    assert.equal(scripted.remaining, 0)

    // Agent creates two shots -> panel profile query sees both and exact total duration
    const created1 = await host.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'Rain-soaked rooftop wide shot at dusk.',
      dialogue: 'You came back after all.',
      durationSeconds: 3.5,
      status: 'draft',
      cameraMovement: 'dolly_in',
    })
    assert.notEqual(created1.isError, true, JSON.stringify(created1))
    assert.equal(created1.structured.shot.cameraMovement, 'dolly_in')
    const shot1Id = created1.structured.shot.id

    const created2 = await host.invoke('storyboard_create', {
      shotNumber: 2,
      visualDescription: 'Close-up on protagonist gripping the umbrella handle.',
      dialogue: '',
      durationSeconds: 4,
    })
    assert.notEqual(created2.isError, true, JSON.stringify(created2))
    assert.equal(created2.structured.shot.status, 'draft')
    assert.equal(created2.structured.shot.cameraMovement, 'static')

    const panelSnapshot = await host.invokeProfileService('storyboard.list', {})
    assert.equal(panelSnapshot.shots.length, 2)
    assert.equal(panelSnapshot.summary.totalShots, 2)
    assert.equal(panelSnapshot.summary.totalDurationSeconds, 7.5)
    assert.deepEqual(panelSnapshot.summary.statusCounts, {
      draft: 2,
      pending_generation: 0,
      completed: 0,
    })

    // Panel updates shot #1 status -> Agent query immediately sees the change
    const panelUpdated = await host.invokeProfileService('storyboard.mutate', {
      action: 'update',
      id: shot1Id,
      status: 'pending_generation',
    })
    assert.equal(panelUpdated.shot.status, 'pending_generation')

    const agentAfterPanelUpdate = await host.invoke('storyboard_list', {
      status: 'pending_generation',
    })
    assert.equal(agentAfterPanelUpdate.structured.matchedCount, 1)
    assert.equal(agentAfterPanelUpdate.structured.shots[0].id, shot1Id)
    assert.equal(agentAfterPanelUpdate.structured.summary.totalShots, 2)
    assert.equal(agentAfterPanelUpdate.structured.summary.totalDurationSeconds, 7.5)

    // Panel creates shot #3 -> Agent updates it by shotNumber and filters by keyword
    const panelCreated = await host.invokeProfileService('storyboard.mutate', {
      action: 'create',
      shotNumber: 3,
      visualDescription: 'Slow push-in as neon reflection flickers across puddles.',
      dialogue: 'We finish this tonight.',
      durationSeconds: 5.5,
      status: 'completed',
      cameraMovement: 'tracking',
    })
    assert.equal(panelCreated.shot.cameraMovement, 'tracking')
    assert.equal(panelCreated.summary.totalShots, 3)
    assert.equal(panelCreated.summary.totalDurationSeconds, 13)

    const filteredByCamera = await host.invoke('storyboard_list', { cameraMovement: 'tracking' })
    assert.equal(filteredByCamera.structured.matchedCount, 1)
    assert.equal(filteredByCamera.structured.shots[0].shotNumber, 3)

    const agentUpdated = await host.invoke('storyboard_update', {
      shotNumber: 2,
      dialogue: 'I never left.',
      durationSeconds: 4.5,
      status: 'completed',
    })
    assert.notEqual(agentUpdated.isError, true)
    assert.equal(agentUpdated.structured.summary.totalDurationSeconds, 13.5)

    const filteredByQuery = await host.invoke('storyboard_list', { query: 'neon' })
    assert.equal(filteredByQuery.structured.matchedCount, 1)
    assert.equal(filteredByQuery.structured.shots[0].shotNumber, 3)

    // Domain validation errors return clear agent-readable toolError messages
    const duplicate = await host.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'Duplicate shot number attempt.',
      durationSeconds: 2,
    })
    assert.equal(duplicate.isError, true)
    assert.match(duplicate.content[0].text, /DUPLICATE_SHOT_NUMBER/)

    const blankDescription = await host.invoke('storyboard_create', {
      shotNumber: 4,
      visualDescription: '   ',
      durationSeconds: 2,
    })
    assert.equal(blankDescription.isError, true)
    assert.match(blankDescription.content[0].text, /INVALID_INPUT/)

    const noUpdateFields = await host.invoke('storyboard_update', { id: shot1Id })
    assert.equal(noUpdateFields.isError, true)
    assert.match(noUpdateFields.content[0].text, /NO_FIELDS_TO_UPDATE/)

    const missingShot = await host.invoke('storyboard_update', {
      id: 'missing-shot-id',
      status: 'completed',
    })
    assert.equal(missingShot.isError, true)
    assert.match(missingShot.content[0].text, /SHOT_NOT_FOUND/)

    // Schema-level rejections happen before handler execution
    await assert.rejects(
      host.invoke('storyboard_create', {
        shotNumber: 5,
        visualDescription: 'Negative duration',
        durationSeconds: -2,
      }),
      /Invalid arguments/,
    )
    await assert.rejects(
      host.invoke('storyboard_update', {
        shotNumber: 1,
        status: 'archived',
      }),
      /Invalid arguments/,
    )
    await assert.rejects(
      host.invokeProfileService('storyboard.mutate', {
        action: 'update',
        id: 'missing-id',
        status: 'completed',
      }),
      /SHOT_NOT_FOUND/,
    )

    // Cooperative cancellation propagates AbortSignal reason
    const cancelled = new AbortController()
    cancelled.abort(new Error('Cancelled by test'))
    await assert.rejects(
      host.invoke('storyboard_list', {}, cancelled.signal),
      /Cancelled by test/,
    )

    // Dispose releases tools and services; recreating with same storeDir preserves shots
    const beforeRestart = await host.invokeProfileService('storyboard.list', {})
    await host.dispose()
    assert.equal(host.tools.size, 0)
    await assert.rejects(host.invokeProfileService('storyboard.list', {}), /disposed/)

    host = await createPluginTestHost(main, { packageDir, storeDir })
    const afterRestart = await host.invokeProfileService('storyboard.list', {})
    assert.deepEqual(afterRestart, beforeRestart)
    assert.deepEqual((await host.invoke('storyboard_list', {})).structured, beforeRestart)
  } finally {
    await host?.dispose()
    await rm(storeDir, { recursive: true, force: true })
  }

  // Missing store directory refuses cleanly instead of silently dropping state
  const withoutStore = await createPluginTestHost(main, { packageDir })
  try {
    const refused = await withoutStore.invoke('storyboard_list', {})
    assert.equal(refused.isError, true)
    assert.match(refused.content[0].text, /STORE_UNAVAILABLE/)
  } finally {
    await withoutStore.dispose()
  }
})
