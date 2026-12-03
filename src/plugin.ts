import { type Context, defineAgnesPlugin } from '@agnes/plugin-runtime'
import { createStoryboardServicesV1, createStoryboardServicesV2 } from './services.js'
import { createStoryboardToolsV1, createStoryboardToolsV2 } from './tools.js'

export function createStoryboardPluginV1(pluginVersion = '0.1.0') {
  const tools = createStoryboardToolsV1(pluginVersion)
  const services = createStoryboardServicesV1(pluginVersion)

  const plugin = defineAgnesPlugin({
    inject: ['tools', 'services'],
    apply(ctx: Context) {
      for (const tool of tools.all) {
        ctx.tools.register(tool)
      }
      for (const service of services) {
        ctx.services.register(service)
      }
    },
  })

  return { plugin, tools, services }
}

export function createStoryboardPluginV2(pluginVersion = '0.2.0') {
  const tools = createStoryboardToolsV2(pluginVersion)
  const services = createStoryboardServicesV2(pluginVersion)

  const plugin = defineAgnesPlugin({
    inject: ['tools', 'services'],
    apply(ctx: Context) {
      for (const tool of tools.all) {
        ctx.tools.register(tool)
      }
      for (const service of services) {
        ctx.services.register(service)
      }
    },
  })

  return { plugin, tools, services }
}
