import { type Static, type TObject, type TSchema, Type } from '@sinclair/typebox'

export const SHOT_STATUSES = ['draft', 'pending_generation', 'completed'] as const
export type ShotStatus = (typeof SHOT_STATUSES)[number]

export const CAMERA_MOVEMENTS = [
  'static',
  'pan',
  'tilt',
  'dolly_in',
  'dolly_out',
  'tracking',
  'handheld',
] as const
export type CameraMovement = (typeof CAMERA_MOVEMENTS)[number]
export const DEFAULT_CAMERA_MOVEMENT: CameraMovement = 'static'

export const MAX_SHOTS = 100
export const MIN_SHOT_NUMBER = 1
export const MAX_SHOT_NUMBER = 999
export const MIN_DURATION_SECONDS = 0.5
export const MAX_DURATION_SECONDS = 300
export const MAX_VISUAL_DESCRIPTION_LENGTH = 500
export const MAX_DIALOGUE_LENGTH = 500
export const MAX_REASON_LENGTH = 240
export const MAX_QUERY_LENGTH = 120

export const shotStatusSchema = Type.Union(
  [
    Type.Literal('draft'),
    Type.Literal('pending_generation'),
    Type.Literal('completed'),
  ],
  {
    description:
      'Production status of the shot: "draft", "pending_generation", or "completed".',
  },
)

export const cameraMovementSchema = Type.Union(
  [
    Type.Literal('static'),
    Type.Literal('pan'),
    Type.Literal('tilt'),
    Type.Literal('dolly_in'),
    Type.Literal('dolly_out'),
    Type.Literal('tracking'),
    Type.Literal('handheld'),
  ],
  {
    description:
      'Camera movement preset introduced in v0.2.0: "static", "pan", "tilt", "dolly_in", "dolly_out", "tracking", or "handheld".',
  },
)

export const shotV1Schema = Type.Object(
  {
    id: Type.String({ minLength: 1, maxLength: 64 }),
    shotNumber: Type.Integer({
      minimum: MIN_SHOT_NUMBER,
      maximum: MAX_SHOT_NUMBER,
    }),
    visualDescription: Type.String({
      minLength: 1,
      maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
    }),
    dialogue: Type.String({ maxLength: MAX_DIALOGUE_LENGTH }),
    durationSeconds: Type.Number({
      minimum: MIN_DURATION_SECONDS,
      maximum: MAX_DURATION_SECONDS,
    }),
    status: shotStatusSchema,
    createdAt: Type.String({ minLength: 1, maxLength: 64 }),
    updatedAt: Type.String({ minLength: 1, maxLength: 64 }),
  },
  { additionalProperties: false },
)

export type StoryboardShotV1 = Static<typeof shotV1Schema>

export const shotV2Schema = Type.Object(
  {
    id: Type.String({ minLength: 1, maxLength: 64 }),
    shotNumber: Type.Integer({
      minimum: MIN_SHOT_NUMBER,
      maximum: MAX_SHOT_NUMBER,
    }),
    visualDescription: Type.String({
      minLength: 1,
      maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
    }),
    dialogue: Type.String({ maxLength: MAX_DIALOGUE_LENGTH }),
    durationSeconds: Type.Number({
      minimum: MIN_DURATION_SECONDS,
      maximum: MAX_DURATION_SECONDS,
    }),
    status: shotStatusSchema,
    cameraMovement: cameraMovementSchema,
    createdAt: Type.String({ minLength: 1, maxLength: 64 }),
    updatedAt: Type.String({ minLength: 1, maxLength: 64 }),
  },
  { additionalProperties: false },
)

export type StoryboardShotV2 = Static<typeof shotV2Schema>

export const statusCountsSchema = Type.Object(
  {
    draft: Type.Integer({ minimum: 0 }),
    pending_generation: Type.Integer({ minimum: 0 }),
    completed: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
)

export type StatusCounts = Static<typeof statusCountsSchema>

export const storyboardSummarySchema = Type.Object(
  {
    totalShots: Type.Integer({ minimum: 0 }),
    totalDurationSeconds: Type.Number({ minimum: 0 }),
    statusCounts: statusCountsSchema,
  },
  { additionalProperties: false },
)

export type StoryboardSummary = Static<typeof storyboardSummarySchema>

export function buildStoryboardSnapshotSchema<S extends TObject>(shotSchema: S) {
  return Type.Object(
    {
      pluginVersion: Type.String({ minLength: 1, maxLength: 32 }),
      revision: Type.Integer({ minimum: 0 }),
      shots: Type.Array(shotSchema, { maxItems: MAX_SHOTS }),
      matchedCount: Type.Integer({ minimum: 0 }),
      summary: storyboardSummarySchema,
    },
    { additionalProperties: false },
  )
}

export const storyboardSnapshotV1Schema = buildStoryboardSnapshotSchema(shotV1Schema)
export type StoryboardSnapshotV1 = Static<typeof storyboardSnapshotV1Schema>

export const storyboardSnapshotV2Schema = buildStoryboardSnapshotSchema(shotV2Schema)
export type StoryboardSnapshotV2 = Static<typeof storyboardSnapshotV2Schema>

export function buildShotMutationResultSchema<S extends TObject>(shotSchema: S) {
  return Type.Object(
    {
      pluginVersion: Type.String({ minLength: 1, maxLength: 32 }),
      revision: Type.Integer({ minimum: 0 }),
      shot: shotSchema,
      summary: storyboardSummarySchema,
    },
    { additionalProperties: false },
  )
}

export const shotMutationResultV1Schema = buildShotMutationResultSchema(shotV1Schema)
export const shotMutationResultV2Schema = buildShotMutationResultSchema(shotV2Schema)

export function buildShotDeleteResultSchema<S extends TObject>(shotSchema: S) {
  return Type.Object(
    {
      pluginVersion: Type.String({ minLength: 1, maxLength: 32 }),
      revision: Type.Integer({ minimum: 0 }),
      deleted: shotSchema,
      reason: Type.String({ minLength: 1, maxLength: MAX_REASON_LENGTH }),
      summary: storyboardSummarySchema,
    },
    { additionalProperties: false },
  )
}

export const shotDeleteResultV1Schema = buildShotDeleteResultSchema(shotV1Schema)
export const shotDeleteResultV2Schema = buildShotDeleteResultSchema(shotV2Schema)

export const listShotsInputSchema = Type.Object(
  {
    status: Type.Optional(shotStatusSchema),
    query: Type.Optional(
      Type.String({
        maxLength: MAX_QUERY_LENGTH,
        description:
          'Optional case-insensitive substring filter matching visualDescription or dialogue.',
      }),
    ),
  },
  { additionalProperties: false },
)

export type ListShotsInput = Static<typeof listShotsInputSchema>

export const listShotsInputV2Schema = Type.Object(
  {
    status: Type.Optional(shotStatusSchema),
    cameraMovement: Type.Optional(cameraMovementSchema),
    query: Type.Optional(
      Type.String({
        maxLength: MAX_QUERY_LENGTH,
        description:
          'Optional case-insensitive substring filter matching visualDescription or dialogue.',
      }),
    ),
  },
  { additionalProperties: false },
)

export type ListShotsInputV2 = Static<typeof listShotsInputV2Schema>

export const createShotInputV1Schema = Type.Object(
  {
    shotNumber: Type.Integer({
      minimum: MIN_SHOT_NUMBER,
      maximum: MAX_SHOT_NUMBER,
      description: 'Unique positive integer shot number within the episode (1-999).',
    }),
    visualDescription: Type.String({
      minLength: 1,
      maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
      description: 'Visual staging and action description for the shot (1-500 chars).',
    }),
    dialogue: Type.Optional(
      Type.String({
        maxLength: MAX_DIALOGUE_LENGTH,
        description: 'Spoken dialogue or voice-over line (0-500 chars, defaults to empty).',
      }),
    ),
    durationSeconds: Type.Number({
      minimum: MIN_DURATION_SECONDS,
      maximum: MAX_DURATION_SECONDS,
      description: 'Shot duration in seconds (0.5-300).',
    }),
    status: Type.Optional(shotStatusSchema),
  },
  { additionalProperties: false },
)

export type CreateShotInputV1 = Static<typeof createShotInputV1Schema>

export const createShotInputV2Schema = Type.Object(
  {
    shotNumber: Type.Integer({
      minimum: MIN_SHOT_NUMBER,
      maximum: MAX_SHOT_NUMBER,
      description: 'Unique positive integer shot number within the episode (1-999).',
    }),
    visualDescription: Type.String({
      minLength: 1,
      maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
      description: 'Visual staging and action description for the shot (1-500 chars).',
    }),
    dialogue: Type.Optional(
      Type.String({
        maxLength: MAX_DIALOGUE_LENGTH,
        description: 'Spoken dialogue or voice-over line (0-500 chars, defaults to empty).',
      }),
    ),
    durationSeconds: Type.Number({
      minimum: MIN_DURATION_SECONDS,
      maximum: MAX_DURATION_SECONDS,
      description: 'Shot duration in seconds (0.5-300).',
    }),
    status: Type.Optional(shotStatusSchema),
    cameraMovement: Type.Optional(cameraMovementSchema),
  },
  { additionalProperties: false },
)

export type CreateShotInputV2 = Static<typeof createShotInputV2Schema>

export const updateShotInputV1Schema = Type.Object(
  {
    id: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: 64,
        description: 'Target shot UUID. Provide either id or shotNumber.',
      }),
    ),
    shotNumber: Type.Optional(
      Type.Integer({
        minimum: MIN_SHOT_NUMBER,
        maximum: MAX_SHOT_NUMBER,
        description: 'Current shot number used to locate the shot when id is omitted.',
      }),
    ),
    newShotNumber: Type.Optional(
      Type.Integer({
        minimum: MIN_SHOT_NUMBER,
        maximum: MAX_SHOT_NUMBER,
        description: 'Optional new unique shot number (1-999).',
      }),
    ),
    visualDescription: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
        description: 'Updated visual description (1-500 chars).',
      }),
    ),
    dialogue: Type.Optional(
      Type.String({
        maxLength: MAX_DIALOGUE_LENGTH,
        description: 'Updated spoken dialogue (0-500 chars).',
      }),
    ),
    durationSeconds: Type.Optional(
      Type.Number({
        minimum: MIN_DURATION_SECONDS,
        maximum: MAX_DURATION_SECONDS,
        description: 'Updated shot duration in seconds (0.5-300).',
      }),
    ),
    status: Type.Optional(shotStatusSchema),
  },
  { additionalProperties: false },
)

export type UpdateShotInputV1 = Static<typeof updateShotInputV1Schema>

export const updateShotInputV2Schema = Type.Object(
  {
    id: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: 64,
        description: 'Target shot UUID. Provide either id or shotNumber.',
      }),
    ),
    shotNumber: Type.Optional(
      Type.Integer({
        minimum: MIN_SHOT_NUMBER,
        maximum: MAX_SHOT_NUMBER,
        description: 'Current shot number used to locate the shot when id is omitted.',
      }),
    ),
    newShotNumber: Type.Optional(
      Type.Integer({
        minimum: MIN_SHOT_NUMBER,
        maximum: MAX_SHOT_NUMBER,
        description: 'Optional new unique shot number (1-999).',
      }),
    ),
    visualDescription: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: MAX_VISUAL_DESCRIPTION_LENGTH,
        description: 'Updated visual description (1-500 chars).',
      }),
    ),
    dialogue: Type.Optional(
      Type.String({
        maxLength: MAX_DIALOGUE_LENGTH,
        description: 'Updated spoken dialogue (0-500 chars).',
      }),
    ),
    durationSeconds: Type.Optional(
      Type.Number({
        minimum: MIN_DURATION_SECONDS,
        maximum: MAX_DURATION_SECONDS,
        description: 'Updated shot duration in seconds (0.5-300).',
      }),
    ),
    status: Type.Optional(shotStatusSchema),
    cameraMovement: Type.Optional(cameraMovementSchema),
  },
  { additionalProperties: false },
)

export type UpdateShotInputV2 = Static<typeof updateShotInputV2Schema>

export const deleteShotInputSchema = Type.Object(
  {
    id: Type.Optional(
      Type.String({
        minLength: 1,
        maxLength: 64,
        description: 'Target shot UUID to delete. Provide either id or shotNumber.',
      }),
    ),
    shotNumber: Type.Optional(
      Type.Integer({
        minimum: MIN_SHOT_NUMBER,
        maximum: MAX_SHOT_NUMBER,
        description: 'Target shot number to delete when id is omitted.',
      }),
    ),
    reason: Type.String({
      minLength: 1,
      maxLength: MAX_REASON_LENGTH,
      description: 'Human-readable justification shown on the approval prompt (1-240 chars).',
    }),
  },
  { additionalProperties: false },
)

export type DeleteShotInput = Static<typeof deleteShotInputSchema>

/** Strip TypeBox Symbol metadata to produce plain JSON Schema for profile services. */
export function toPlainJsonSchema(schema: TSchema): Record<string, unknown> {
  return JSON.parse(JSON.stringify(schema)) as Record<string, unknown>
}
