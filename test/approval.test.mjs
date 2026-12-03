import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAuthorTestkit } from '@agnes/host/author-testkit'
import { main } from '../dist/index.js'

const CAPABILITIES = {
  ui: true,
  store: true,
  tools: {
    prefix: 'storyboard_',
    names: ['storyboard_list', 'storyboard_create', 'storyboard_update', 'storyboard_delete'],
  },
}

const HUMAN_REVIEWER = {
  id: 'director-reviewer',
  org: 'local',
  role: 'owner',
  deptPath: [],
  attrs: {},
}

test('storyboard_delete requires approval: rejection blocks deletion and preserves stored shots', async () => {
  const kit = await createAuthorTestkit({
    packageId: 'shortdrama-storyboard',
    plugin: main,
    version: '0.1.0',
    capabilities: CAPABILITIES,
    approval: async () => ({ verdict: 'rejected', answeredBy: HUMAN_REVIEWER }),
  })
  try {
    const session = await kit.openSession()

    const created = await session.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'Opening elevator confrontation.',
      dialogue: 'We need to talk.',
      durationSeconds: 4,
      status: 'draft',
    })
    assert.notEqual(created.isError, true, JSON.stringify(created))

    const deleteAttempt = await session.invoke('storyboard_delete', {
      shotNumber: 1,
      reason: 'Testing human rejection gate',
    })
    assert.equal(deleteAttempt.isError, true)
    await session.assertApproval('rejected')
    await session.assertRefused('storyboard_delete')

    const afterReject = await session.invoke('storyboard_list', {})
    assert.notEqual(afterReject.isError, true)
    assert.equal(afterReject.structured.shots.length, 1)
    assert.equal(afterReject.structured.shots[0].shotNumber, 1)
    assert.equal(afterReject.structured.summary.totalDurationSeconds, 4)
  } finally {
    await kit.dispose()
  }
})

test('storyboard_delete executes only when explicitly approved via allowed-once', async () => {
  const kit = await createAuthorTestkit({
    packageId: 'shortdrama-storyboard',
    plugin: main,
    version: '0.1.0',
    capabilities: CAPABILITIES,
    approval: async () => ({ verdict: 'allowed-once', answeredBy: HUMAN_REVIEWER }),
  })
  try {
    const session = await kit.openSession()

    await session.invoke('storyboard_create', {
      shotNumber: 1,
      visualDescription: 'Opening shot to be removed.',
      durationSeconds: 3,
      status: 'draft',
    })
    await session.invoke('storyboard_create', {
      shotNumber: 2,
      visualDescription: 'Retained climax reaction shot.',
      durationSeconds: 6,
      status: 'pending_generation',
    })

    const deleted = await session.invoke('storyboard_delete', {
      shotNumber: 1,
      reason: 'Director cut opening establishing shot',
    })
    assert.notEqual(deleted.isError, true, JSON.stringify(deleted))
    await session.assertApproval('allowed-once')
    assert.equal(deleted.structured.deleted.shotNumber, 1)
    assert.equal(deleted.structured.summary.totalShots, 1)
    assert.equal(deleted.structured.summary.totalDurationSeconds, 6)

    const remaining = await session.invoke('storyboard_list', {})
    assert.equal(remaining.structured.shots.length, 1)
    assert.equal(remaining.structured.shots[0].shotNumber, 2)
  } finally {
    await kit.dispose()
  }
})
