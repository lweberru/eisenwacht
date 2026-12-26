import { createHmac } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIPv4 } from 'node:net'

// The operator only supports ChatGPT/Dot receivers. Use a fresh, pinned IPv4
// socket per attempt. Never resolve a second time, use a proxy or follow redirects.
const reserved = new BlockList()
for (const subnet of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
]) {
  const [addr, bits] = subnet.split('/')
  reserved.addSubnet(addr, Number(bits))
}
export function destination(value) {
  if (typeof value !== 'string' || value.length > 4096 || /[\s#\\]/.test(value)) throw Error()
  const u = new URL(value)
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    !/(^|\.)(openai\.com|chatgpt\.com)$/.test(u.hostname)
  )
    throw Error()
  return u
}
export function publicAddress(addresses) {
  if (!addresses.length || addresses.some((a) => !isIPv4(a.address) || reserved.check(a.address)))
    throw Error()
  return addresses[0].address
}
export function signed(sub, id, payload, now) {
  const body = JSON.stringify(payload)
  const timestamp = String(Math.floor(now / 1000))
  const mac = createHmac('sha256', Buffer.from(sub.secret.slice(6), 'base64'))
    .update(id + '.' + timestamp + '.' + body)
    .digest('base64')
  return {
    body,
    headers: {
      'content-type': 'application/json',
      'webhook-id': id,
      'webhook-timestamp': timestamp,
      'webhook-signature': 'v1,' + mac,
      'x-mcp-subscription-id': sub.id,
    },
  }
}
export async function post(url, { body, headers }, signal) {
  const u = destination(url)
  const records = await Promise.race([
    lookup(u.hostname, { family: 4, all: true }),
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(Error()), { once: true })),
  ])
  signal.throwIfAborted()
  const address = publicAddress(records)
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: address,
        servername: u.hostname,
        path: u.pathname + u.search,
        headers: { ...headers, host: u.hostname },
        method: 'POST',
        agent: false,
        signal,
        minVersion: 'TLSv1.2',
      },
      (res) => {
        let text = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          text += chunk
          if (text.length > 8192) res.destroy(Error())
        })
        res.on('error', reject)
        res.on('end', () => resolve({ status: res.statusCode, text }))
      },
    )
    req.on('error', reject)
    req.end(body)
  })
}
