import { createHash } from 'node:crypto'
import { z } from 'zod'
import { McpError } from '@modelcontextprotocol/sdk/types.js'

// Only the configured OAuth client + reader can reach the private event API.
// Keep the refresh family stable across token rotation, never forward credentials.
export function eventsBridge(operator, auth) {
  if (!operator?.client || !operator.reader) return
  const owner = (family) =>
    createHash('sha256')
      .update(JSON.stringify([operator.reader, operator.client, family]))
      .digest('hex')

  let syncing, ready
  async function sync() {
    if (syncing) return syncing
    syncing = (async () => {
      const sessions = auth.eventSessions(operator)
      // No fresh game export is not proof of revocation. Do not extend the lease.
      if (sessions === null) return
      const reply = await operator.query('push-sync', {
        sessions: sessions.map(({ family, until }) => ({
          owner: owner(family),
          until: Math.min(until * 1000, Date.now() + 600000),
        })),
      })
      if (!reply.result) throw Error()
      if (!ready && sessions.length) {
        const catalog = await operator.query('push-list', { owner: owner(sessions[0].family), params: {} })
        console.info('Turmwache: MCP Events verfügbar', catalog.result.events.length)
        ready = true
      }
    })().finally(() => {
      syncing = undefined
    })
    return syncing
  }
  function register(server, identity) {
    const family = identity.extra.family
    const active = () => auth.eventSessions(operator)?.some((s) => s.family === family)
    if (!active()) return
    server.registerCapabilities({ events: {} })
    for (const action of ['list', 'subscribe', 'unsubscribe']) {
      const schema = z.object({ method: z.literal('events/' + action), params: z.unknown().optional() })
      server.setRequestHandler(schema, async ({ params }) => {
        try {
          if (!active()) throw Error()
          if (action === 'subscribe') await sync()
          if (!active()) throw Error()
          const { result, error } = await operator.query('push-' + action, {
            owner: owner(family),
            params: params === undefined ? {} : params,
          })
          if (!active()) {
            await sync()
            throw Error()
          }
          if (error) throw new McpError(error.code, error.message, error.data)
          if (!result) throw Error()
          return result
        } catch (e) {
          if (e instanceof McpError) throw e
          throw new McpError(-32603, 'Turmwache derzeit nicht verfügbar')
        }
      })
    }
  }
  const update = () => sync().catch(() => console.warn('Turmwache: Push-Berechtigung nicht aktualisiert'))
  const timer = setInterval(update, 10000).unref()
  update()
  return { register, update, close: () => clearInterval(timer) }
}
