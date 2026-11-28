import source from '../../../docs/greengrid/LEVEL01.json'
import { levelSchema } from './schema'
import copy from '../text/zh-TW/level-01.json'

export function loadLevel01() {
  const devices: Record<string, { name: string; role: string; description: string }> = copy.devices
  const events: Record<string, string> = copy.events
  return levelSchema.parse({
    ...source,
    title: copy.title,
    subtitle: copy.subtitle,
    location: copy.location,
    fixedLoads: source.fixedLoads.map((load) => ({ ...load, name: devices[load.id]?.name })),
    lines: source.lines.map((line) => ({ ...line, name: devices[line.id]?.name })),
    events: source.events.map((event) => ({ ...event, message: events[event.id] })),
  })
}
