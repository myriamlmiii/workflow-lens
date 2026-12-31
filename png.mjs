import {graph} from './graph.mjs'

const text = new TextDecoder()
const sig = [137,80,78,71,13,10,26,10]
const maxText = 5 * 1024 * 1024
export const maxFile = 32 * 1024 * 1024

// PNG chunk checksum, including the four-byte tag.
function crc(bytes) {
  let n = 0xffffffff
  for (const b of bytes) {
    n ^= b
    for (let j=0; j<8; j++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  }
  return (~n) >>> 0
}

export function examplePNG(picture, workflow) {
  const data = new TextEncoder().encode('tEXtworkflow\0' + JSON.stringify(workflow))
  const chunk = new Uint8Array(data.length+8)
  const view = new DataView(chunk.buffer)
  view.setUint32(0,data.length-4)
  chunk.set(data,4)
  view.setUint32(chunk.length-4,crc(data))
  return new Blob([picture.slice(0,-12),chunk,picture.slice(-12)],{type:'image/png'})
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader = stream.getReader(), parts = []
  let size = 0
  while (true) {
    const {value, done} = await reader.read()
    if (done) break
    size += value.length
    if (size > maxText) {
      await reader.cancel()
      throw new Error('Metadata too large.')
    }
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

async function readText(tag, bytes, start) {
  let compressed = tag === 'zTXt'
  if (tag === 'iTXt') {
    const flag = bytes[start++]
    if (flag !== 0 && flag !== 1) throw new Error('Invalid compression flag.')
    compressed = flag === 1
  }
  if (tag !== 'tEXt' && bytes[start++] !== 0) throw new Error('Unsupported compression.')
  if (tag === 'iTXt') {
    for (let i=0;i<2;i++) {
      start = bytes.indexOf(0,start)+1
      if (!start) throw new Error('Missing separator.')
    }
  }
  const payload = bytes.subarray(start)
  return text.decode(compressed ? await inflate(payload) : payload)
}

export async function readGraph(file) {
  if (file.size > maxFile) throw new Error('Choose a PNG up to 32 MB or a JSON file up to 5 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!sig.every((b,i) => bytes[i] === b)) {
    if (bytes.length > maxText) throw new Error('JSON files must be smaller than 5 MB.')
    let raw
    try { raw = JSON.parse(text.decode(bytes)) }
    catch { throw new Error('Open a workflow JSON or an original PNG. Screenshots and JPEGs usually lose the graph.') }
    return graph(raw)
  }
  const view = new DataView(bytes.buffer)
  let at = 8, ended = false, damaged = false
  const chunks = new Map()
  for (let count=0; at+12 <= bytes.length && count < 50000; count++) {
    const size = view.getUint32(at), end = at+8+size
    if (end+4 > bytes.length) break
    const tag = text.decode(bytes.subarray(at+4,at+8))
    if (tag === 'IEND') { ended = true; break }
    if (['tEXt','iTXt','zTXt'].includes(tag)) {
      const data = bytes.subarray(at+8,end)
      const cut = data.subarray(0,80).indexOf(0)
      const key = cut > 0 ? text.decode(data.subarray(0,cut)) : ''
      if (key === 'workflow' || key === 'prompt') {
        if (size > maxText || crc(bytes.subarray(at+4,end)) !== view.getUint32(end)) damaged = true
        else chunks.set(key,[tag,data,cut+1])
      }
    }
    at = end+4
  }
  if (!ended) throw new Error('The PNG is incomplete. Try the original file.')
  if (!chunks.size && !damaged) throw new Error('No workflow found in this PNG. Try the original ComfyUI output or export JSON. The pixels alone cannot reveal the graph.')
  for (const key of ['workflow','prompt']) {
    if (!chunks.has(key)) continue
    try {
      const g = graph(JSON.parse(await readText(...chunks.get(key))))
      g.embedded = key
      return g
    } catch (e) {
      if (e.message.startsWith('This viewer supports')) throw e
    }
  }
  throw new Error('The embedded workflow is missing, too large, or unreadable. Try exporting the workflow as JSON.')
}
