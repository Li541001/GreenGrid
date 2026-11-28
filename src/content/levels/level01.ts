import source from '../../../docs/greengrid/LEVEL01.json'
import { levelSchema } from './schema'

export function loadLevel01() {
  return levelSchema.parse(source)
}
