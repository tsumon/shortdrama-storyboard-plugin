import { randomUUID } from 'node:crypto'
import type { OwnedStore } from '@agnes/extension-api'
import {
  CAMERA_MOVEMENTS,
  type CameraMovement,
  DEFAULT_CAMERA_MOVEMENT,
  MAX_DIALOGUE_LENGTH,
  MAX_DURATION_SECONDS,
  MAX_REASON_LENGTH,
  MAX_SHOT_NUMBER,
  MAX_SHOTS,
  MAX_VISUAL_DESCRIPTION_LENGTH,
  MIN_DURATION_SECONDS,
  MIN_SHOT_NUMBER,
  SHOT_STATUSES,
  type ShotStatus,
  type StatusCounts,
  type StoryboardShotV1,
  type StoryboardShotV2,
  type StoryboardSummary,
} from './schema.js'

export const STORYBOARD_STATE_KEY = 'storyboard:state'

export type StoryboardErrorCode =
  | 'STORE_UNAVAILABLE'
  | 'INVALID_INPUT'
  | 'DUPLICATE_SHOT_NUMBER'
  | 'SHOT_NOT_FOUND'
  | 'CAPACITY_EXCEEDED'
  | 'NO_FIELDS_TO_UPDATE'

export class StoryboardError extends Error {
  constructor(
    readonly code: StoryboardErrorCode,
    message: string,
  ) {
    super(`[${code}] ${message}`)
    this.name = 'StoryboardError'
  }
}

/**
 * Raw persisted shot record stored in OwnedStore.
 * Additional properties written by newer plugin generations are preserved across
 * updates performed by older pinned generations.
 */
export interface RawStoryboardShot {
  id: string
  shotNumber: number
  visualDescription: string
  dialogue: string
  durationSeconds: number
  status: ShotStatus
  createdAt: string
  updatedAt: string
  [extraKey: string]: unknown
}

export interface RawStoryboardState {
  revision: number
  shots: RawStoryboardShot[]
  [extraKey: string]: unknown
}

export interface ShotCreatePayload {
  shotNumber: number
  visualDescription: string
  dialogue?: string
  durationSeconds: number
  status?: ShotStatus
  extraFields?: Record<string, unknown>
}

export interface ShotUpdatePayload {
  id?: string
  shotNumber?: number
  newShotNumber?: number
  visualDescription?: string
  dialogue?: string
  durationSeconds?: number
  status?: ShotStatus
  extraFields?: Record<string, unknown>
}

export interface ShotDeletePayload {
  id?: string
  shotNumber?: number
  reason: string
}

export interface ShotListFilter {
  status?: ShotStatus
  cameraMovement?: CameraMovement
  query?: string
}

export interface StoryboardListResult<TShot> {
  pluginVersion: string
  revision: number
  shots: TShot[]
  matchedCount: number
  summary: StoryboardSummary
}

export interface StoryboardMutateResult<TShot> {
  pluginVersion: string
  revision: number
  shot: TShot
  summary: StoryboardSummary
}

export interface StoryboardDeleteResult<TShot> {
  pluginVersion: string
  revision: number
  deleted: TShot
  reason: string
  summary: StoryboardSummary
}

function assertStore(store: OwnedStore | undefined): OwnedStore {
  if (!store) {
    throw new StoryboardError(
      'STORE_UNAVAILABLE',
      'Profile store capability is unavailable. Ensure capabilities.store is enabled for this plugin.',
    )
  }
  return store
}

function isShotStatus(value: unknown): value is ShotStatus {
  return typeof value === 'string' && (SHOT_STATUSES as readonly string[]).includes(value)
}

function isCameraMovement(value: unknown): value is CameraMovement {
  return typeof value === 'string' && (CAMERA_MOVEMENTS as readonly string[]).includes(value)
}

export function validateCameraMovement(
  value: unknown,
  fallback?: CameraMovement,
): CameraMovement {
  if (value === undefined && fallback !== undefined) return fallback
  if (!isCameraMovement(value)) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid cameraMovement: expected one of ${CAMERA_MOVEMENTS.join(', ')} (received ${String(value)}).`,
    )
  }
  return value
}

function roundDuration(value: number): number {
  return Math.round(value * 100) / 100
}

export function validateShotNumber(value: unknown, field = 'shotNumber'): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < MIN_SHOT_NUMBER ||
    value > MAX_SHOT_NUMBER
  ) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid ${field}: expected an integer between ${MIN_SHOT_NUMBER} and ${MAX_SHOT_NUMBER} (received ${String(value)}).`,
    )
  }
  return value
}

export function validateVisualDescription(value: unknown): string {
  if (typeof value !== 'string') {
    throw new StoryboardError('INVALID_INPUT', 'Invalid visualDescription: expected a non-empty string.')
  }
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_VISUAL_DESCRIPTION_LENGTH) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid visualDescription: must be 1-${MAX_VISUAL_DESCRIPTION_LENGTH} non-whitespace characters.`,
    )
  }
  return trimmed
}

export function validateDialogue(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value !== 'string') {
    throw new StoryboardError('INVALID_INPUT', 'Invalid dialogue: expected a string.')
  }
  const trimmed = value.trim()
  if (trimmed.length > MAX_DIALOGUE_LENGTH) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid dialogue: must be at most ${MAX_DIALOGUE_LENGTH} characters.`,
    )
  }
  return trimmed
}

export function validateDurationSeconds(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < MIN_DURATION_SECONDS ||
    value > MAX_DURATION_SECONDS
  ) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid durationSeconds: expected a finite number between ${MIN_DURATION_SECONDS} and ${MAX_DURATION_SECONDS} seconds (received ${String(value)}).`,
    )
  }
  return roundDuration(value)
}

export function validateStatus(value: unknown, fallback?: ShotStatus): ShotStatus {
  if (value === undefined && fallback !== undefined) return fallback
  if (!isShotStatus(value)) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid status: expected one of ${SHOT_STATUSES.join(', ')} (received ${String(value)}).`,
    )
  }
  return value
}

export function validateReason(value: unknown): string {
  if (typeof value !== 'string') {
    throw new StoryboardError(
      'INVALID_INPUT',
      'Invalid reason: provide a non-empty explanation for the deletion approval prompt.',
    )
  }
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_REASON_LENGTH) {
    throw new StoryboardError(
      'INVALID_INPUT',
      `Invalid reason: must be 1-${MAX_REASON_LENGTH} non-whitespace characters.`,
    )
  }
  return trimmed
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function readState(store: OwnedStore): RawStoryboardState {
  const stored = store.get(STORYBOARD_STATE_KEY)
  if (stored === undefined || stored === null) {
    return { revision: 0, shots: [] }
  }
  if (!isObjectRecord(stored)) {
    return { revision: 0, shots: [] }
  }
  const revision =
    typeof stored.revision === 'number' && Number.isInteger(stored.revision) && stored.revision >= 0
      ? stored.revision
      : 0
  const rawShots = Array.isArray(stored.shots) ? stored.shots : []
  const shots: RawStoryboardShot[] = []
  for (const entry of rawShots) {
    if (!isObjectRecord(entry)) continue
    if (
      typeof entry.id !== 'string' ||
      typeof entry.shotNumber !== 'number' ||
      typeof entry.visualDescription !== 'string' ||
      typeof entry.durationSeconds !== 'number' ||
      !isShotStatus(entry.status)
    ) {
      continue
    }
    shots.push({
      ...entry,
      id: entry.id,
      shotNumber: entry.shotNumber,
      visualDescription: entry.visualDescription,
      dialogue: typeof entry.dialogue === 'string' ? entry.dialogue : '',
      durationSeconds: roundDuration(entry.durationSeconds),
      status: entry.status,
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date(0).toISOString(),
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date(0).toISOString(),
    })
  }
  return {
    ...stored,
    revision,
    shots: sortRawShots(shots),
  }
}

function sortRawShots(shots: readonly RawStoryboardShot[]): RawStoryboardShot[] {
  return [...shots].sort(
    (a, b) =>
      a.shotNumber - b.shotNumber ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  )
}

function writeState(store: OwnedStore, state: RawStoryboardState): RawStoryboardState {
  const next: RawStoryboardState = {
    ...state,
    revision: state.revision + 1,
    shots: sortRawShots(state.shots),
  }
  store.set(STORYBOARD_STATE_KEY, JSON.parse(JSON.stringify(next)))
  return next
}

export function computeSummary(shots: readonly RawStoryboardShot[]): StoryboardSummary {
  const statusCounts: StatusCounts = {
    draft: 0,
    pending_generation: 0,
    completed: 0,
  }
  let durationSum = 0
  for (const shot of shots) {
    statusCounts[shot.status] += 1
    durationSum += shot.durationSeconds
  }
  return {
    totalShots: shots.length,
    totalDurationSeconds: roundDuration(durationSum),
    statusCounts,
  }
}

export function projectShotV1(raw: RawStoryboardShot): StoryboardShotV1 {
  return {
    id: raw.id,
    shotNumber: raw.shotNumber,
    visualDescription: raw.visualDescription,
    dialogue: raw.dialogue,
    durationSeconds: roundDuration(raw.durationSeconds),
    status: raw.status,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  }
}

export function projectShotV2(raw: RawStoryboardShot): StoryboardShotV2 {
  return {
    ...projectShotV1(raw),
    cameraMovement: isCameraMovement(raw.cameraMovement)
      ? raw.cameraMovement
      : DEFAULT_CAMERA_MOVEMENT,
  }
}

function findShotIndex(
  shots: readonly RawStoryboardShot[],
  selector: { id?: string; shotNumber?: number },
): number {
  const hasId = typeof selector.id === 'string' && selector.id.trim().length > 0
  const hasNumber = selector.shotNumber !== undefined
  if (!hasId && !hasNumber) {
    throw new StoryboardError(
      'INVALID_INPUT',
      'Provide either "id" or "shotNumber" to identify the target shot.',
    )
  }
  if (hasId) {
    const id = selector.id!.trim()
    const index = shots.findIndex((shot) => shot.id === id)
    if (index < 0) {
      throw new StoryboardError(
        'SHOT_NOT_FOUND',
        `Shot with id "${id}" was not found. Call storyboard_list to inspect existing shots.`,
      )
    }
    if (hasNumber && shots[index]!.shotNumber !== selector.shotNumber) {
      throw new StoryboardError(
        'INVALID_INPUT',
        `Selector mismatch: shot id "${id}" has shotNumber ${shots[index]!.shotNumber}, not ${selector.shotNumber}.`,
      )
    }
    return index
  }
  const num = validateShotNumber(selector.shotNumber)
  const index = shots.findIndex((shot) => shot.shotNumber === num)
  if (index < 0) {
    throw new StoryboardError(
      'SHOT_NOT_FOUND',
      `Shot #${num} was not found. Call storyboard_list to inspect existing shots.`,
    )
  }
  return index
}

export interface RepositoryOptions<TShot> {
  pluginVersion: string
  project: (raw: RawStoryboardShot) => TShot
}

export function listShots<TShot>(
  store: OwnedStore | undefined,
  filter: ShotListFilter,
  options: RepositoryOptions<TShot>,
): StoryboardListResult<TShot> {
  const owned = assertStore(store)
  const statusFilter = filter.status !== undefined ? validateStatus(filter.status) : undefined
  const cameraFilter =
    filter.cameraMovement !== undefined
      ? validateCameraMovement(filter.cameraMovement)
      : undefined
  const query = filter.query?.trim().toLowerCase() ?? ''
  const state = readState(owned)
  const filtered = state.shots.filter((shot) => {
    if (statusFilter && shot.status !== statusFilter) return false
    if (cameraFilter) {
      const normalized = isCameraMovement(shot.cameraMovement)
        ? shot.cameraMovement
        : DEFAULT_CAMERA_MOVEMENT
      if (normalized !== cameraFilter) return false
    }
    if (query) {
      const haystack = `${shot.visualDescription}\n${shot.dialogue}`.toLowerCase()
      if (!haystack.includes(query)) return false
    }
    return true
  })
  return {
    pluginVersion: options.pluginVersion,
    revision: state.revision,
    shots: filtered.map(options.project),
    matchedCount: filtered.length,
    summary: computeSummary(state.shots),
  }
}

export function inspectDeleteTarget<TShot>(
  store: OwnedStore | undefined,
  selector: { id?: string; shotNumber?: number },
  options: RepositoryOptions<TShot>,
): { revision: number; shot: TShot } {
  const owned = assertStore(store)
  const state = readState(owned)
  const index = findShotIndex(state.shots, selector)
  return {
    revision: state.revision,
    shot: options.project(state.shots[index]!),
  }
}

export function createShot<TShot>(
  store: OwnedStore | undefined,
  payload: ShotCreatePayload,
  options: RepositoryOptions<TShot>,
): StoryboardMutateResult<TShot> {
  const owned = assertStore(store)
  const shotNumber = validateShotNumber(payload.shotNumber)
  const visualDescription = validateVisualDescription(payload.visualDescription)
  const dialogue = validateDialogue(payload.dialogue)
  const durationSeconds = validateDurationSeconds(payload.durationSeconds)
  const status = validateStatus(payload.status, 'draft')

  return owned.transaction(() => {
    const state = readState(owned)
    if (state.shots.length >= MAX_SHOTS) {
      throw new StoryboardError(
        'CAPACITY_EXCEEDED',
        `Storyboard limit reached (${MAX_SHOTS} shots). Delete an unused shot before adding more.`,
      )
    }
    const existing = state.shots.find((shot) => shot.shotNumber === shotNumber)
    if (existing) {
      throw new StoryboardError(
        'DUPLICATE_SHOT_NUMBER',
        `Shot #${shotNumber} already exists (id: ${existing.id}). Choose a different shotNumber or use storyboard_update.`,
      )
    }
    const now = new Date().toISOString()
    const created: RawStoryboardShot = {
      ...(payload.extraFields ?? {}),
      id: randomUUID(),
      shotNumber,
      visualDescription,
      dialogue,
      durationSeconds,
      status,
      createdAt: now,
      updatedAt: now,
    }
    const next = writeState(owned, {
      ...state,
      shots: [...state.shots, created],
    })
    return {
      pluginVersion: options.pluginVersion,
      revision: next.revision,
      shot: options.project(created),
      summary: computeSummary(next.shots),
    }
  })
}

export function updateShot<TShot>(
  store: OwnedStore | undefined,
  payload: ShotUpdatePayload,
  options: RepositoryOptions<TShot>,
): StoryboardMutateResult<TShot> {
  const owned = assertStore(store)
  const hasExtra = Boolean(payload.extraFields && Object.keys(payload.extraFields).length > 0)
  const hasFieldChange =
    payload.newShotNumber !== undefined ||
    payload.visualDescription !== undefined ||
    payload.dialogue !== undefined ||
    payload.durationSeconds !== undefined ||
    payload.status !== undefined ||
    hasExtra

  if (!hasFieldChange) {
    throw new StoryboardError(
      'NO_FIELDS_TO_UPDATE',
      'Specify at least one field to update (newShotNumber, visualDescription, dialogue, durationSeconds, or status).',
    )
  }

  const nextShotNumber =
    payload.newShotNumber !== undefined
      ? validateShotNumber(payload.newShotNumber, 'newShotNumber')
      : undefined
  const nextVisual =
    payload.visualDescription !== undefined
      ? validateVisualDescription(payload.visualDescription)
      : undefined
  const nextDialogue =
    payload.dialogue !== undefined ? validateDialogue(payload.dialogue) : undefined
  const nextDuration =
    payload.durationSeconds !== undefined
      ? validateDurationSeconds(payload.durationSeconds)
      : undefined
  const nextStatus = payload.status !== undefined ? validateStatus(payload.status) : undefined

  return owned.transaction(() => {
    const state = readState(owned)
    const index = findShotIndex(state.shots, {
      ...(payload.id !== undefined ? { id: payload.id } : {}),
      ...(payload.shotNumber !== undefined ? { shotNumber: payload.shotNumber } : {}),
    })
    const current = state.shots[index]!
    if (nextShotNumber !== undefined && nextShotNumber !== current.shotNumber) {
      const collision = state.shots.find(
        (shot) => shot.shotNumber === nextShotNumber && shot.id !== current.id,
      )
      if (collision) {
        throw new StoryboardError(
          'DUPLICATE_SHOT_NUMBER',
          `Shot #${nextShotNumber} is already assigned to id "${collision.id}".`,
        )
      }
    }

    // Preserve unknown fields written by newer plugin generations when an older pinned generation updates a shot.
    const updated: RawStoryboardShot = {
      ...current,
      ...(payload.extraFields ?? {}),
      shotNumber: nextShotNumber ?? current.shotNumber,
      visualDescription: nextVisual ?? current.visualDescription,
      dialogue: nextDialogue ?? current.dialogue,
      durationSeconds: nextDuration ?? current.durationSeconds,
      status: nextStatus ?? current.status,
      updatedAt: new Date().toISOString(),
    }

    const shots = state.shots.map((shot, i) => (i === index ? updated : shot))
    const next = writeState(owned, { ...state, shots })
    return {
      pluginVersion: options.pluginVersion,
      revision: next.revision,
      shot: options.project(updated),
      summary: computeSummary(next.shots),
    }
  })
}

export function deleteShot<TShot>(
  store: OwnedStore | undefined,
  payload: ShotDeletePayload,
  options: RepositoryOptions<TShot>,
): StoryboardDeleteResult<TShot> {
  const owned = assertStore(store)
  const reason = validateReason(payload.reason)
  return owned.transaction(() => {
    const state = readState(owned)
    const index = findShotIndex(state.shots, {
      ...(payload.id !== undefined ? { id: payload.id } : {}),
      ...(payload.shotNumber !== undefined ? { shotNumber: payload.shotNumber } : {}),
    })
    const removed = state.shots[index]!
    const remaining = state.shots.filter((_, i) => i !== index)
    const next = writeState(owned, { ...state, shots: remaining })
    return {
      pluginVersion: options.pluginVersion,
      revision: next.revision,
      deleted: options.project(removed),
      reason,
      summary: computeSummary(next.shots),
    }
  })
}
