import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { workbenchPanels } from '@agnes/web-client'
import { createClientPanelTestHost } from '@agnes/web-client/testkit'
import * as module from '../client/index.js'

function buildSnapshot(shots, revision = 1, pluginVersion = '0.2.0') {
  const counts = { draft: 0, pending_generation: 0, completed: 0 }
  let totalDuration = 0
  for (const shot of shots) {
    counts[shot.status] += 1
    totalDuration += shot.durationSeconds
  }
  return {
    pluginVersion,
    revision,
    shots: [...shots].sort((a, b) => a.shotNumber - b.shotNumber),
    matchedCount: shots.length,
    summary: {
      totalShots: shots.length,
      totalDurationSeconds: Math.round(totalDuration * 100) / 100,
      statusCounts: counts,
    },
  }
}

test('storyboard panel renders shots and total duration, updates status, handles approval-gated delete recovery, and exposes debug panel in en and zh-CN', async () => {
  const { client } = JSON.parse(
    await readFile(new URL('../client/agnes.client.json', import.meta.url), 'utf8'),
  )

  for (const locale of ['en', 'zh-CN']) {
    let revision = 1
    let shots = [
      {
        id: 'shot-1',
        shotNumber: 1,
        visualDescription: 'Rain-lit alley establishing shot.',
        dialogue: 'Stay right there.',
        durationSeconds: 4.5,
        status: 'draft',
        cameraMovement: 'static',
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
      {
        id: 'shot-2',
        shotNumber: 2,
        visualDescription: 'Over-the-shoulder reveal.',
        dialogue: '',
        durationSeconds: 5,
        status: 'pending_generation',
        createdAt: '2026-12-03T00:00:01.000Z',
        updatedAt: '2026-12-03T00:00:01.000Z',
      },
    ]

    let finishInitialLoad
    let failList = false
    let deleteApprovalMode = false
    let deleteReadState = 'approval-required'
    const effects = []
    const reads = []

    const identity = {
      packageId: 'shortdrama-storyboard',
      rowId: 'ext:shortdrama-storyboard/main',
      revision: 'rev-1',
      services: client.services,
      homeEntries: client.homeEntries,
      publicConfig: client.publicConfig,
      binding: {
        owner: 'ext:shortdrama-storyboard/main',
        packageId: 'shortdrama-storyboard',
        lifetime: 'profile',
        availability: 'active',
        integrity: 'sha256-test',
        profileId: 'local-dev',
        activationId: 'act-1',
      },
    }

    const caller = async (_module, name, input, options) => {
      if (name === 'storyboard.list') {
        if (!finishInitialLoad) {
          return new Promise((resolve) => {
            finishInitialLoad = () => resolve({ output: buildSnapshot(shots, revision) })
          })
        }
        if (failList) throw new Error('Storyboard service unavailable')
        return { output: buildSnapshot(shots, revision) }
      }

      assert.ok(options?.operationId)
      if (options.read) {
        reads.push({ name, operationId: options.operationId })
        if (name === 'storyboard.delete') {
          return { state: deleteReadState, operationId: options.operationId }
        }
        return { state: 'completed', operationId: options.operationId }
      }

      effects.push({ name, input, operationId: options.operationId })

      if (name === 'storyboard.mutate') {
        if (input.action === 'create') {
          if (input.durationSeconds <= 0) {
            throw new Error('[INVALID_INPUT] Invalid durationSeconds')
          }
          revision += 1
          shots = [
            ...shots,
            {
              id: `shot-${shots.length + 1}`,
              shotNumber: input.shotNumber,
              visualDescription: input.visualDescription,
              dialogue: input.dialogue ?? '',
              durationSeconds: input.durationSeconds,
              status: input.status ?? 'draft',
              cameraMovement: input.cameraMovement ?? 'static',
              createdAt: '2026-12-03T00:01:00.000Z',
              updatedAt: '2026-12-03T00:01:00.000Z',
            },
          ]
          return { state: 'completed', operationId: options.operationId }
        }
        if (input.action === 'update') {
          const exists = shots.some((shot) => shot.id === input.id)
          if (!exists) throw new Error('[SHOT_NOT_FOUND] Shot not found')
          revision += 1
          shots = shots.map((shot) =>
            shot.id === input.id
              ? {
                  ...shot,
                  status: input.status ?? shot.status,
                  cameraMovement: input.cameraMovement ?? shot.cameraMovement ?? 'static',
                }
              : shot,
          )
          return { state: 'completed', operationId: options.operationId }
        }
      }

      if (name === 'storyboard.delete') {
        if (deleteApprovalMode) {
          return { state: 'approval-required', operationId: options.operationId }
        }
        revision += 1
        shots = shots.filter((shot) => shot.id !== input.id)
        return { state: 'completed', operationId: options.operationId }
      }

      throw new Error(`Unexpected service: ${name}`)
    }

    let host = await createClientPanelTestHost(module, identity, caller, locale)

    async function reopen(binding = identity.binding) {
      const saved = Array.from({ length: host.window.sessionStorage.length }, (_, i) => {
        const key = host.window.sessionStorage.key(i)
        return [key, host.window.sessionStorage.getItem(key)]
      })
      await host.dispose()
      host = await createClientPanelTestHost(module, { ...identity, binding }, caller, locale)
      for (const [key, value] of saved) host.window.sessionStorage.setItem(key, value)
      await host.render('shortdrama-storyboard')
    }

    try {
      // Verify right-dock workbench panel is registered alongside the home entry
      const dockPanel = workbenchPanels.get('storyboard.panel')
      assert.ok(dockPanel, 'Expected right-dock workbench panel to be registered')
      assert.equal(dockPanel.edge, 'right')

      await host.render('shortdrama-storyboard')
      assert.match(host.container.querySelector('[role=status]').textContent, /Loading|正在加载/)

      await host.act(async () => finishInitialLoad())
      assert.match(host.container.textContent, /Rain-lit alley establishing shot/)
      assert.match(
        host.container.querySelector('[data-testid="total-duration"]').textContent,
        /9\.5s/,
      )

      // Switch shot #1 status and v0.2.0 cameraMovement via dropdowns
      const shot1StatusSelect = host.container.querySelector(
        'li[data-shot-id="shot-1"] select[data-field="status"]',
      )
      await host.act(async () => {
        shot1StatusSelect.value = 'completed'
        shot1StatusSelect.dispatchEvent(new host.window.Event('change', { bubbles: true }))
      })
      assert.equal(effects[0].name, 'storyboard.mutate')
      assert.deepEqual(effects[0].input, {
        action: 'update',
        id: 'shot-1',
        status: 'completed',
      })
      assert.equal(shots[0].status, 'completed')

      const shot1CameraSelect = host.container.querySelector(
        'li[data-shot-id="shot-1"] select[data-field="cameraMovement"]',
      )
      await host.act(async () => {
        shot1CameraSelect.value = 'dolly_in'
        shot1CameraSelect.dispatchEvent(new host.window.Event('change', { bubbles: true }))
      })
      assert.deepEqual(effects[1].input, {
        action: 'update',
        id: 'shot-1',
        cameraMovement: 'dolly_in',
      })
      assert.equal(shots[0].cameraMovement, 'dolly_in')
      assert.match(
        host.container.querySelector('[data-testid="storyboard-version"]').textContent,
        /v0\.2\.0/,
      )

      // Add shot #3 through the panel form
      const textInputs = host.container.querySelectorAll('form input[type="text"]')
      await host.act(async () => {
        textInputs[0].value = 'Rooftop sunrise resolution.'
        textInputs[0].dispatchEvent(new host.window.Event('input', { bubbles: true }))
        textInputs[1].value = 'It is finally over.'
        textInputs[1].dispatchEvent(new host.window.Event('input', { bubbles: true }))
      })
      await host.act(async () => host.container.querySelector('form button[type="submit"]').click())
      assert.equal(effects[2].name, 'storyboard.mutate')
      assert.equal(effects[2].input.action, 'create')
      assert.equal(effects[2].input.shotNumber, 3)
      assert.equal(effects[2].input.cameraMovement, 'static')
      assert.match(host.container.textContent, /Rooftop sunrise resolution/)

      // Approval-gated delete pauses with pending operation, persists across reopen, then resumes with same operationId
      deleteApprovalMode = true
      deleteReadState = 'approval-required'
      const deleteBtn = host.container.querySelector('li[data-shot-id="shot-1"] button')
      await host.act(async () => deleteBtn.click())

      const deleteOp = effects.at(-1)
      assert.equal(deleteOp.name, 'storyboard.delete')
      assert.equal(deleteOp.input.id, 'shot-1')
      assert.ok(host.container.querySelector('[data-testid="pending-operation-banner"]'))
      assert.match(host.container.querySelector('[role=alert]').textContent, /Approval required|需要审批/)

      // Reopen in same binding recovers pending operation via readOperation
      await reopen()
      assert.equal(reads.at(-1).operationId, deleteOp.operationId)
      assert.ok(host.container.querySelector('[data-testid="pending-operation-banner"]'))

      // Simulate Host approving the delete, then user clicks Check / Resume Operation
      deleteApprovalMode = false
      const resumeBtn = host.container.querySelector('[data-testid="pending-operation-banner"] button')
      await host.act(async () => resumeBtn.click())
      assert.equal(effects.at(-1).operationId, deleteOp.operationId)
      assert.equal(host.window.sessionStorage.length, 0)
      assert.equal(shots.some((s) => s.id === 'shot-1'), false)

      // Debug panel triggers validation error and missing-shot error visibly
      const debugButtons = host.container.querySelectorAll('[data-testid="storyboard-debug-panel"] button')
      await host.act(async () => debugButtons[0].click())
      assert.match(host.container.querySelector('[role=alert]').textContent, /INVALID_INPUT/)
      assert.match(host.container.querySelector('[data-testid="debug-output"]').textContent, /INVALID_INPUT/)

      await host.act(async () => debugButtons[1].click())
      assert.match(host.container.querySelector('[role=alert]').textContent, /SHOT_NOT_FOUND/)

      // List refresh error renders cleanly
      failList = true
      const refreshBtn = host.container.querySelector('header button')
      await host.act(async () => refreshBtn.click())
      assert.match(
        host.container.querySelector('[role=alert]').textContent,
        /Storyboard service unavailable/,
      )
    } finally {
      await host.dispose()
    }

    // Verify right-dock panel was automatically cleaned up on dispose
    assert.equal(workbenchPanels.get('storyboard.panel'), undefined)
  }
})
