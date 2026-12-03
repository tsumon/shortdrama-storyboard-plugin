import { createStoryboardPluginV1 } from './plugin.js'

export const PLUGIN_VERSION = '0.1.0'

const v1 = createStoryboardPluginV1(PLUGIN_VERSION)

export const main = v1.plugin
export const storyboardTools = v1.tools
export { createStoryboardPluginV1 } from './plugin.js'
export { SHOT_STATUSES, type ShotStatus, type StoryboardShotV1 } from './schema.js'
export { STORYBOARD_STATE_KEY, StoryboardError } from './store.js'
