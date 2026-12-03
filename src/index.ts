import { createStoryboardPluginV2 } from './plugin.js'

export const PLUGIN_VERSION = '0.2.0'

const v2 = createStoryboardPluginV2(PLUGIN_VERSION)

export const main = v2.plugin
export const storyboardTools = v2.tools
export { createStoryboardPluginV1, createStoryboardPluginV2 } from './plugin.js'
export {
  CAMERA_MOVEMENTS,
  type CameraMovement,
  DEFAULT_CAMERA_MOVEMENT,
  SHOT_STATUSES,
  type ShotStatus,
  type StoryboardShotV1,
  type StoryboardShotV2,
} from './schema.js'
export { STORYBOARD_STATE_KEY, StoryboardError } from './store.js'
