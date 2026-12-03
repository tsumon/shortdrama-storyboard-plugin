import type { ServiceContext, ServiceDef } from '@agnes/extension-api'
import { type Static, Type } from '@sinclair/typebox'
import {
  cameraMovementSchema,
  DEFAULT_CAMERA_MOVEMENT,
  deleteShotInputSchema,
  listShotsInputSchema,
  listShotsInputV2Schema,
  MAX_DIALOGUE_LENGTH,
  MAX_DURATION_SECONDS,
  MAX_SHOT_NUMBER,
  MAX_VISUAL_DESCRIPTION_LENGTH,
  MIN_DURATION_SECONDS,
  MIN_SHOT_NUMBER,
  type StoryboardShotV1,
  type StoryboardShotV2,
  shotDeleteResultV1Schema,
  shotDeleteResultV2Schema,
  shotMutationResultV1Schema,
  shotMutationResultV2Schema,
  shotStatusSchema,
  storyboardSnapshotV1Schema,
  storyboardSnapshotV2Schema,
  toPlainJsonSchema,
} from './schema.js'
import {
  createShot,
  deleteShot,
  inspectDeleteTarget,
  listShots,
  projectShotV1,
  projectShotV2,
  type RepositoryOptions,
  updateShot,
  validateCameraMovement,
} from './store.js'

const mutateServiceInputV1Schema = Type.Object(
  {
    action: Type.Union([Type.Literal('create'), Type.Literal('update')]),
    id: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
    shotNumber: Type.Optional(
      Type.Integer({ minimum: MIN_SHOT_NUMBER, maximum: MAX_SHOT_NUMBER }),
    ),
    newShotNumber: Type.Optional(
      Type.Integer({ minimum: MIN_SHOT_NUMBER, maximum: MAX_SHOT_NUMBER }),
    ),
    visualDescription: Type.Optional(
      Type.String({ minLength: 1, maxLength: MAX_VISUAL_DESCRIPTION_LENGTH }),
    ),
    dialogue: Type.Optional(Type.String({ maxLength: MAX_DIALOGUE_LENGTH })),
    durationSeconds: Type.Optional(
      Type.Number({ minimum: MIN_DURATION_SECONDS, maximum: MAX_DURATION_SECONDS }),
    ),
    status: Type.Optional(shotStatusSchema),
  },
  { additionalProperties: false },
)

const mutateServiceInputV2Schema = Type.Object(
  {
    action: Type.Union([Type.Literal('create'), Type.Literal('update')]),
    id: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
    shotNumber: Type.Optional(
      Type.Integer({ minimum: MIN_SHOT_NUMBER, maximum: MAX_SHOT_NUMBER }),
    ),
    newShotNumber: Type.Optional(
      Type.Integer({ minimum: MIN_SHOT_NUMBER, maximum: MAX_SHOT_NUMBER }),
    ),
    visualDescription: Type.Optional(
      Type.String({ minLength: 1, maxLength: MAX_VISUAL_DESCRIPTION_LENGTH }),
    ),
    dialogue: Type.Optional(Type.String({ maxLength: MAX_DIALOGUE_LENGTH })),
    durationSeconds: Type.Optional(
      Type.Number({ minimum: MIN_DURATION_SECONDS, maximum: MAX_DURATION_SECONDS }),
    ),
    status: Type.Optional(shotStatusSchema),
    cameraMovement: Type.Optional(cameraMovementSchema),
  },
  { additionalProperties: false },
)

type MutateServiceInputV1 = Static<typeof mutateServiceInputV1Schema>
type MutateServiceInputV2 = Static<typeof mutateServiceInputV2Schema>

export function createStoryboardServicesV1(pluginVersion = '0.1.0'): readonly ServiceDef[] {
  const repoOptions: RepositoryOptions<StoryboardShotV1> = {
    pluginVersion,
    project: projectShotV1,
  }

  const listService: ServiceDef = {
    name: 'storyboard.list',
    kind: 'query',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(listShotsInputSchema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(storyboardSnapshotV1Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = (rawInput ?? {}) as Static<typeof listShotsInputSchema>
      return listShots(context.store, input, repoOptions) as unknown as ReturnType<
        ServiceDef['handler']
      >
    },
  }

  const mutateService: ServiceDef = {
    name: 'storyboard.mutate',
    kind: 'effect',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(mutateServiceInputV1Schema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(shotMutationResultV1Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    effectPolicy: {
      isDestructive: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      approvalScopes: [],
    },
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as MutateServiceInputV1
      if (input.action === 'create') {
        return createShot(
          context.store,
          {
            shotNumber: input.shotNumber as number,
            visualDescription: input.visualDescription as string,
            ...(input.dialogue !== undefined ? { dialogue: input.dialogue } : {}),
            durationSeconds: input.durationSeconds as number,
            ...(input.status !== undefined ? { status: input.status } : {}),
          },
          repoOptions,
        ) as unknown as ReturnType<ServiceDef['handler']>
      }
      return updateShot(
        context.store,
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
        },
        repoOptions,
      ) as unknown as ReturnType<ServiceDef['handler']>
    },
  }

  const deleteService: ServiceDef = {
    name: 'storyboard.delete',
    kind: 'effect',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(deleteShotInputSchema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(shotDeleteResultV1Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    effectPolicy: {
      isDestructive: true,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'always',
      approvalScopes: ['storyboard.delete'],
    },
    async prepare(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as Static<typeof deleteShotInputSchema>
      const target = inspectDeleteTarget(
        context.store,
        {
          ...(input.id !== undefined ? { id: input.id } : {}),
          ...(input.shotNumber !== undefined ? { shotNumber: input.shotNumber } : {}),
        },
        repoOptions,
      )
      return {
        input: {
          id: target.shot.id,
          shotNumber: target.shot.shotNumber,
          reason: input.reason.trim(),
        },
        presentation: {
          title: `Delete Shot #${target.shot.shotNumber}`,
          summary: `Remove shot #${target.shot.shotNumber} (${target.shot.durationSeconds}s, ${target.shot.status}): ${target.shot.visualDescription.slice(0, 80)}`,
          shotId: target.shot.id,
          shotNumber: target.shot.shotNumber,
          reason: input.reason.trim(),
        },
        resourceRevision: `rev-${target.revision}`,
      }
    },
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as Static<typeof deleteShotInputSchema>
      return deleteShot(
        context.store,
        {
          ...(input.id !== undefined ? { id: input.id } : {}),
          ...(input.shotNumber !== undefined ? { shotNumber: input.shotNumber } : {}),
          reason: input.reason,
        },
        repoOptions,
      ) as unknown as ReturnType<ServiceDef['handler']>
    },
  }

  return [listService, mutateService, deleteService]
}

export function createStoryboardServicesV2(pluginVersion = '0.2.0'): readonly ServiceDef[] {
  const repoOptions: RepositoryOptions<StoryboardShotV2> = {
    pluginVersion,
    project: projectShotV2,
  }

  const listService: ServiceDef = {
    name: 'storyboard.list',
    kind: 'query',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(listShotsInputV2Schema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(storyboardSnapshotV2Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = (rawInput ?? {}) as Static<typeof listShotsInputV2Schema>
      return listShots(context.store, input, repoOptions) as unknown as ReturnType<
        ServiceDef['handler']
      >
    },
  }

  const mutateService: ServiceDef = {
    name: 'storyboard.mutate',
    kind: 'effect',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(mutateServiceInputV2Schema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(shotMutationResultV2Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    effectPolicy: {
      isDestructive: false,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'never',
      approvalScopes: [],
    },
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as MutateServiceInputV2
      if (input.action === 'create') {
        const cameraMovement = validateCameraMovement(
          input.cameraMovement,
          DEFAULT_CAMERA_MOVEMENT,
        )
        return createShot(
          context.store,
          {
            shotNumber: input.shotNumber as number,
            visualDescription: input.visualDescription as string,
            ...(input.dialogue !== undefined ? { dialogue: input.dialogue } : {}),
            durationSeconds: input.durationSeconds as number,
            ...(input.status !== undefined ? { status: input.status } : {}),
            extraFields: { cameraMovement },
          },
          repoOptions,
        ) as unknown as ReturnType<ServiceDef['handler']>
      }
      const extraFields =
        input.cameraMovement !== undefined
          ? { cameraMovement: validateCameraMovement(input.cameraMovement) }
          : undefined
      return updateShot(
        context.store,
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
      ) as unknown as ReturnType<ServiceDef['handler']>
    },
  }

  const deleteService: ServiceDef = {
    name: 'storyboard.delete',
    kind: 'effect',
    scope: 'profile',
    inputSchema: toPlainJsonSchema(deleteShotInputSchema) as ServiceDef['inputSchema'],
    outputSchema: toPlainJsonSchema(shotDeleteResultV2Schema) as ServiceDef['outputSchema'],
    timeoutMs: 5000,
    maxResultBytes: 131072,
    effectPolicy: {
      isDestructive: true,
      isOpenWorld: false,
      replay: 'never',
      requiresApproval: 'always',
      approvalScopes: ['storyboard.delete'],
    },
    async prepare(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as Static<typeof deleteShotInputSchema>
      const target = inspectDeleteTarget(
        context.store,
        {
          ...(input.id !== undefined ? { id: input.id } : {}),
          ...(input.shotNumber !== undefined ? { shotNumber: input.shotNumber } : {}),
        },
        repoOptions,
      )
      return {
        input: {
          id: target.shot.id,
          shotNumber: target.shot.shotNumber,
          reason: input.reason.trim(),
        },
        presentation: {
          title: `Delete Shot #${target.shot.shotNumber}`,
          summary: `Remove shot #${target.shot.shotNumber} (${target.shot.durationSeconds}s, ${target.shot.status}, ${target.shot.cameraMovement}): ${target.shot.visualDescription.slice(0, 80)}`,
          shotId: target.shot.id,
          shotNumber: target.shot.shotNumber,
          cameraMovement: target.shot.cameraMovement,
          reason: input.reason.trim(),
        },
        resourceRevision: `rev-${target.revision}`,
      }
    },
    async handler(rawInput, context: ServiceContext) {
      context.signal.throwIfAborted()
      const input = rawInput as unknown as Static<typeof deleteShotInputSchema>
      return deleteShot(
        context.store,
        {
          ...(input.id !== undefined ? { id: input.id } : {}),
          ...(input.shotNumber !== undefined ? { shotNumber: input.shotNumber } : {}),
          reason: input.reason,
        },
        repoOptions,
      ) as unknown as ReturnType<ServiceDef['handler']>
    },
  }

  return [listService, mutateService, deleteService]
}
