import { defineTool, toolError } from '@agnes/plugin-runtime'
import {
  createShotInputV1Schema,
  createShotInputV2Schema,
  DEFAULT_CAMERA_MOVEMENT,
  deleteShotInputSchema,
  listShotsInputSchema,
  listShotsInputV2Schema,
  type StoryboardShotV1,
  type StoryboardShotV2,
  shotDeleteResultV1Schema,
  shotDeleteResultV2Schema,
  shotMutationResultV1Schema,
  shotMutationResultV2Schema,
  storyboardSnapshotV1Schema,
  storyboardSnapshotV2Schema,
  updateShotInputV1Schema,
  updateShotInputV2Schema,
} from './schema.js'
import {
  createShot,
  deleteShot,
  listShots,
  projectShotV1,
  projectShotV2,
  type RepositoryOptions,
  type StoryboardDeleteResult,
  type StoryboardListResult,
  type StoryboardMutateResult,
  updateShot,
  validateCameraMovement,
} from './store.js'

function formatDuration(seconds: number): string {
  const whole = Math.floor(seconds)
  const mins = Math.floor(whole / 60)
  const secs = Math.round((seconds - mins * 60) * 100) / 100
  const secRaw = Number.isInteger(secs) ? String(secs) : secs.toFixed(1)
  const secLabel = secs < 10 ? `0${secRaw}` : secRaw
  return `${seconds}s (${String(mins).padStart(2, '0')}:${secLabel})`
}

function formatListText(
  result: StoryboardListResult<StoryboardShotV1 | StoryboardShotV2>,
): string {
  if (result.shots.length === 0) {
    return `Storyboard v${result.pluginVersion} (rev ${result.revision}): 0 matching shots (${result.summary.totalShots} total, ${formatDuration(result.summary.totalDurationSeconds)}).`
  }
  const lines = result.shots.map((shot) => {
    const camPart = 'cameraMovement' in shot ? ` [${shot.cameraMovement}]` : ''
    const dialoguePart = shot.dialogue ? ` | Dialogue: "${shot.dialogue}"` : ''
    return `- Shot #${shot.shotNumber} [${shot.status}]${camPart} (${shot.durationSeconds}s, id=${shot.id}): ${shot.visualDescription}${dialoguePart}`
  })
  return [
    `Storyboard v${result.pluginVersion} (rev ${result.revision}) — ${result.matchedCount}/${result.summary.totalShots} shots, total duration ${formatDuration(result.summary.totalDurationSeconds)}:`,
    ...lines,
  ].join('\n')
}

function formatMutationText(
  action: 'Created' | 'Updated',
  result: StoryboardMutateResult<StoryboardShotV1 | StoryboardShotV2>,
): string {
  const { shot, summary } = result
  const camPart = 'cameraMovement' in shot ? `, camera=${shot.cameraMovement}` : ''
  return `${action} shot #${shot.shotNumber} (id=${shot.id}, status=${shot.status}${camPart}, duration=${shot.durationSeconds}s). Total: ${summary.totalShots} shots, ${formatDuration(summary.totalDurationSeconds)}.`
}

function formatDeleteText(
  result: StoryboardDeleteResult<StoryboardShotV1 | StoryboardShotV2>,
): string {
  const { deleted, summary, reason } = result
  return `Deleted shot #${deleted.shotNumber} (id=${deleted.id}). Reason: ${reason}. Remaining: ${summary.totalShots} shots, ${formatDuration(summary.totalDurationSeconds)}.`
}

function formatRuntimeError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object') {
    const record = error as {
      code?: unknown
      message?: unknown
      data?: { code?: unknown }
    }
    const rpcCode =
      typeof record.data?.code === 'string'
        ? record.data.code
        : typeof record.message === 'string'
          ? record.message
          : undefined
    if (rpcCode === 'CAPABILITY_DENIED' || record.code === -32006) {
      return '[CAPABILITY_DENIED] Shared profile store access is fenced because this session is pinned to a superseded plugin generation or lacks store capability. Open a new session or migrate the session to the active plugin version.'
    }
    if (rpcCode) return `[${rpcCode}] Profile store request refused.`
    try {
      return JSON.stringify(error)
    } catch {
      return String(error)
    }
  }
  return String(error)
}

function toToolError(error: unknown) {
  return toolError(formatRuntimeError(error))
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

export function createStoryboardToolsV2(pluginVersion = '0.2.0') {
  const repoOptions: RepositoryOptions<StoryboardShotV2> = {
    pluginVersion,
    project: projectShotV2,
  }

  const listTool = defineTool({
    name: 'storyboard_list',
    description:
      'List short-drama storyboard shots ordered by shotNumber, with optional status, cameraMovement, or keyword filtering and episode total duration summary.',
    parameters: listShotsInputV2Schema,
    result: storyboardSnapshotV2Schema,
    meta: {
      isReadOnly: true,
      isDestructive: false,
      isConcurrencySafe: true,
      isOpenWorld: false,
      replay: 'safe',
      requiresApproval: 'never',
      presentation: {
        title: 'List storyboard shots',
        description:
          'Reads episode storyboard shots (including cameraMovement) and duration totals from the shared profile store.',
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
      'Add a new shot to the short-drama storyboard with unique shotNumber, visualDescription, optional dialogue, durationSeconds, status (defaults to "draft"), and cameraMovement (defaults to "static").',
    parameters: createShotInputV2Schema,
    result: shotMutationResultV2Schema,
    meta: {
      isReadOnly: false,
      isDestructive: false,
      isConcurrencySafe: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      presentation: {
        title: 'Create storyboard shot',
        description: 'Adds a new numbered shot with cameraMovement to the shared profile storyboard.',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const cameraMovement = validateCameraMovement(
          input.cameraMovement,
          DEFAULT_CAMERA_MOVEMENT,
        )
        const output = createShot(
          ctx.store,
          {
            shotNumber: input.shotNumber,
            visualDescription: input.visualDescription,
            ...(input.dialogue !== undefined ? { dialogue: input.dialogue } : {}),
            durationSeconds: input.durationSeconds,
            ...(input.status !== undefined ? { status: input.status } : {}),
            extraFields: { cameraMovement },
          },
          repoOptions,
        )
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
      'Update an existing storyboard shot located by id or shotNumber. Can modify visualDescription, dialogue, durationSeconds, status, cameraMovement, or reassign newShotNumber.',
    parameters: updateShotInputV2Schema,
    result: shotMutationResultV2Schema,
    meta: {
      isReadOnly: false,
      isDestructive: false,
      isConcurrencySafe: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      presentation: {
        title: 'Update storyboard shot',
        description:
          'Updates visual description, dialogue, duration, status, or cameraMovement of an existing storyboard shot.',
      },
    },
    async execute(input, ctx) {
      ctx.signal.throwIfAborted()
      try {
        const extraFields =
          input.cameraMovement !== undefined
            ? { cameraMovement: validateCameraMovement(input.cameraMovement) }
            : undefined
        const output = updateShot(
          ctx.store,
          {
            ...(input.id !== undefined ? { id: input.id } : {}),
            ...(input.shotNumber !== undefined ? { shotNumber: input.shotNumber } : {}),
            ...(input.newShotNumber !== undefined ? { newShotNumber: input.newShotNumber } : {}),
            ...(input.visualDescription !== undefined
              ? { visualDescription: input.visualDescription }
              : {}),
            ...(input.dialogue !== undefined ? { dialogue: input.dialogue } : {}),
            ...(input.durationSeconds !== undefined
              ? { durationSeconds: input.durationSeconds }
              : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(extraFields !== undefined ? { extraFields } : {}),
          },
          repoOptions,
        )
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
    result: shotDeleteResultV2Schema,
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
