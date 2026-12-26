import { dist } from '../client/world.js'
import { samePlane } from './instances.js'

export const regionRadius = 40

// The local channel crosses neither room boundaries nor dungeon instances.
export function sameRegion(sender, reader) {
  const p = sender.p, q = reader.p
  return !p.trip && !q.trip && !sender.match && !reader.match && !p.jail && !q.jail &&
    !!p.room === !!q.room && p.room?.id === q.room?.id && p.room?.venue === q.room?.venue &&
    p.room?.royal === q.room?.royal && samePlane(p, q) && dist(p, q) <= regionRadius
}
