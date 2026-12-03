import { defineTool, toolError } from '@agnes/plugin-runtime'
import {
  createShotInputV1Schema,
  deleteShotInputSchema,
  listShotsInputSchema,
  type StoryboardShotV1,
  shotDeleteResultV1Schema,
  shotMutationResultV1Schema,
  storyboardSnapshotV1Schema,
  updateShotInputV1Schema,
} from './schema.js'
import {
  createShot,
  deleteShot,
  listShots,
  projectShotV1,
  type RepositoryOptions,
  type StoryboardDeleteResult,
  type StoryboardListResult,
  type StoryboardMutateResult,
  updateShot,
} from './store.js'

function formatDuration(seconds: number): string {
  const whole = Math.floor(seconds)
  const mins = Math.floor(whole / 60)
  const secs = Math.round((seconds - mins * 60) * 100) / 100
  const secLabel = Number.isInteger(secs) ? String(secs).padStart(2, '0') : secs.toFixed(1)
  return `${seconds}s (${String(mins).padStart(2, '0')}:${secLabel})`
}

function formatListText(result: StoryboardListResult<StoryboardShotV1>): string {
  if (result.shots.length === 0) {
    return `Storyboard v${result.pluginVersion} (rev ${result.revision}): 0 matching shots (${result.summary.totalShots} total, ${formatDuration(result.summary.totalDurationSeconds)}).`
  }
  const lines = result.shots.map((shot) => {
    const dialoguePart = shot.dialogue ? ` | Dialogue: "${shot.dialogue}"` : ''
    return `- Shot #${shot.shotNumber} [${shot.status}] (${shot.durationSeconds}s, id=${shot.id}): ${shot.visualDescription}${dialoguePart}`
  })
  return [
    `Storyboard v${result.pluginVersion} (rev ${result.revision}) — ${result.matchedCount}/${result.summary.totalShots} shots, total duration ${formatDuration(result.summary.totalDurationSeconds)}:`,
    ...lines,
  ].join('\n')
}

function formatMutationText(action: 'Created' | 'Updated', result: StoryboardMutateResult<StoryboardShotV1>): string {
  const { shot, summary } = result
  return `${action} shot #${shot.shotNumber} (id=${shot.id}, status=${shot.status}, duration=${shot.durationSeconds}s). Total: ${summary.totalShots} shots, ${formatDuration(summary.totalDurationSeconds)}.`
}

function formatDeleteText(result: StoryboardDeleteResult<StoryboardShotV1>): string {
  const { deleted, summary, reason } = result
  return `Deleted shot #${deleted.shotNumber} (id=${deleted.id}). Reason: ${reason}. Remaining: ${summary.totalShots} shots, ${formatDuration(summary.totalDurationSeconds)}.`
}

function toToolError(error: unknown) {
  return toolError(error instanceof Error ? error.message : String(error))
}

export function createStoryboardToolsV1(pluginVersion = '0.1.0') {
  const repoOptions: RepositoryOptions<StoryboardShotV1> = {
    pluginVersion,
    project: projectShotV1,
  }

  const listTool = defineTool({
    name: 'storyboard_list',
    description:
      'List short-drama storyboard shots ordered by shotNumber, with optional status or keyword filtering and episode total duration summary.',
    parameters: listShotsInputSchema,
    result: storyboardSnapshotV1Schema,
    meta: {
      isReadOnly: true,
      isDestructive: false,
      isConcurrencySafe: true,
      isOpenWorld: false,
      replay: 'safe',
      requiresApproval: 'never',
      presentation: {
        title: 'List storyboard shots',
        description: 'Reads episode storyboard shots and duration totals from the shared profile store.',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const output = listShots(ctx.store, input, repoOptions)
        return {
          content: [{ type: 'text', text: formatListText(output) }],
          structured: output,
        }
      } catch (error) {
        return toToolError(error)
      }
    },
  })

  const createTool = defineTool({
    name: 'storyboard_create',
    description:
      'Add a new shot to the short-drama storyboard with unique shotNumber, visualDescription, optional dialogue, durationSeconds, and status (defaults to "draft").',
    parameters: createShotInputV1Schema,
    result: shotMutationResultV1Schema,
    meta: {
      isReadOnly: false,
      isDestructive: false,
      isConcurrencySafe: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      presentation: {
        title: 'Create storyboard shot',
        description: 'Adds a new numbered shot to the shared profile storyboard.',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const output = createShot(ctx.store, input, repoOptions)
        return {
          content: [{ type: 'text', text: formatMutationText('Created', output) }],
          structured: output,
        }
      } catch (error) {
        return toToolError(error)
      }
    },
  })

  const updateTool = defineTool({
    name: 'storyboard_update',
    description:
      'Update an existing storyboard shot located by id or shotNumber. Can modify visualDescription, dialogue, durationSeconds, status, or reassign newShotNumber.',
    parameters: updateShotInputV1Schema,
    result: shotMutationResultV1Schema,
    meta: {
      isReadOnly: false,
      isDestructive: false,
      isConcurrencySafe: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      presentation: {
        title: 'Update storyboard shot',
        description: 'Updates fields or production status of an existing storyboard shot.',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const output = updateShot(ctx.store, input, repoOptions)
        return {
          content: [{ type: 'text', text: formatMutationText('Updated', output) }],
          structured: output,
        }
      } catch (error) {
        return toToolError(error)
      }
    },
  })

  const deleteTool = defineTool({
    name: 'storyboard_delete',
    description:
      'Permanently delete a storyboard shot identified by id or shotNumber. This destructive action always requires explicit human approval and a clear reason.',
    parameters: deleteShotInputSchema,
    result: shotDeleteResultV1Schema,
    meta: {
      isReadOnly: false,
      isDestructive: true,
      isConcurrencySafe: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'always',
      presentation: {
        title: 'Delete storyboard shot',
        description:
          'Permanently removes a shot from the shared profile storyboard. Requires explicit human approval before execution.',
        summary: 'Destructive storyboard deletion (requires approval)',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const output = deleteShot(ctx.store, input, repoOptions)
        return {
          content: [{ type: 'text', text: formatDeleteText(output) }],
          structured: output,
        }
      } catch (error) {
        return toToolError(error)
      }
    },
  })

  return {
    listTool,
    createTool,
    updateTool,
    deleteTool,
    all: [listTool, createTool, updateTool, deleteTool] as const,
  }
}
