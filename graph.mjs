// Only vocabulary defined here reaches the view or a shared export.
const catalog = new Map()
function describe(family, rows) {
  for (const [types, title, hint] of rows) {
    for (const type of types.split(' ')) catalog.set(type, { family, title, hint })
  }
}
describe('input', [
  ['CheckpointLoaderSimple CheckpointLoader UNETLoader', 'Load model', 'Provides the model used to generate the image.'],
  ['CLIPLoader DualCLIPLoader TripleCLIPLoader', 'Text model', 'Loads the encoder that turns words into conditioning.'],
  ['VAELoader', 'Load VAE', 'Supplies an encoder or decoder for the image.'],
  ['EmptyLatentImage EmptySD3LatentImage', 'Empty canvas', 'Creates a blank latent image at the selected size.'],
  ['LoadImage', 'Read image', 'Supplies a source image to the graph.'],
  ['manualTrigger', 'Start manually', 'Starts when someone runs the workflow.'],
  ['webhook formTrigger', 'New request', 'Starts from an incoming request or form.'],
  ['scheduleTrigger cron', 'Schedule', 'Starts on a schedule.'],
  ['gmailTrigger emailReadImap', 'New email', 'Receives incoming messages.'],
  ['chatTrigger telegramTrigger', 'New message', 'Starts with an incoming chat message.']
])
describe('compute', [
  ['CLIPTextEncode CLIPTextEncodeSDXL', 'Encode text', 'Converts prompt text into model conditioning.'],
  ['KSampler KSamplerAdvanced SamplerCustom SamplerCustomAdvanced', 'Sample image', 'Denoises latent data using the model and its inputs.'],
  ['ModelSamplingAuraFlow ModelSamplingSD3', 'Set sampling', 'Adjusts the sampling schedule for the model.'],
  ['LoraLoader LoraLoaderModelOnly', 'Apply LoRA', 'Adapts a model with extra weights.'],
  ['VAEDecode VAEDecodeTiled', 'Decode image', 'Converts latent data into visible pixels.'],
  ['VAEEncode', 'Encode image', 'Converts pixels into latent data.'],
  ['ImageScale ImageScaleBy', 'Resize image', 'Changes the image dimensions.'],
  ['ImageUpscaleWithModel', 'Upscale', 'Uses a model to increase image resolution.'],
  ['set', 'Edit fields', 'Adds or reshapes record fields.'],
  ['code function', 'Code step', 'The source contains a code step. No code is read into the diagram or run.'],
  ['httpRequest', 'HTTP request', 'Represents a request. The destination is omitted.'],
  ['agent chainLlm openAi', 'AI step', 'Uses a model or agent to process an input.'],
  ['lmChatOpenAi lmChatOllama lmChatAnthropic', 'Chat model', 'Provides a model for a connected AI step.']
])
describe('route', [
  ['if switch filter', 'Decision', 'Routes records using a condition. This replay shows all wired paths.'],
  ['splitInBatches', 'Process batch', 'Processes a batch of records at a time.'],
  ['wait', 'Wait', 'Pauses the original workflow before continuing.'],
  ['merge', 'Merge', 'Brings different branches together.'],
  ['Reroute', 'Reroute', 'Passes a connection through the canvas.']
])
describe('output', [
  ['SaveImage', 'Save image', 'Writes the final image to storage.'],
  ['PreviewImage', 'Preview image', 'Displays an image in the editor.'],
  ['gmail emailSend', 'Email', 'Represents an email action. Addresses are omitted.'],
  ['slack discord telegram', 'Team message', 'Represents a messaging action. Message text is omitted.'],
  ['googleSheets', 'Spreadsheet', 'Reads or changes records in a sheet.'],
  ['notion airtable postgres', 'Database', 'Reads or writes a collection of records.'],
  ['respondToWebhook', 'Send response', 'Returns data to the original request.']
])

const custom = {family: 'other', title: 'Custom step', hint: 'Unrecognized type. Only its place in the graph is shown.'}
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const validId = x => (typeof x === 'string' && x.length > 0) || Number.isSafeInteger(x)
const bad = msg => { throw new Error(msg) }
const LIMIT = 250

export function graph(raw) {
  if (!object(raw)) bad('Choose one workflow object, not a list of exports.')
  const nodes = [], edges = [], byId = new Map()
  let source, skipped = 0, groups = false
  function add(id, type, disabled = false) {
    if (nodes.length >= LIMIT) bad('This viewer supports up to 250 top-level steps.')
    if (!validId(id) || byId.has(String(id)) || typeof type !== 'string') bad('Missing or duplicate step identifier, or missing type.')
    const i = nodes.length
    byId.set(String(id), i)
    const key = source === 'n8n' ? type.split('.').pop() : type
    nodes.push({ i, ...(catalog.get(key) || custom), disabled, incoming: [], outgoing: [] })
  }
  function wire(from, to) {
    if (edges.length + skipped >= 1500) bad('This viewer supports up to 1,500 connections.')
    const a = validId(from) && byId.get(String(from)), b = validId(to) && byId.get(String(to))
    if (!Number.isInteger(a) || !Number.isInteger(b)) { skipped++; return }
    edges.push([a, b])
    nodes[a].outgoing.push(b)
    nodes[b].incoming.push(a)
  }
  if (Array.isArray(raw.nodes) && object(raw.connections)) {
    source = 'n8n'
    for (const n of raw.nodes) add(n?.name, n?.type, n?.disabled === true)
    for (const [from, channels] of Object.entries(raw.connections)) {
      if (!object(channels)) bad('Invalid n8n connection group.')
      for (const outputs of Object.values(channels)) {
        if (!Array.isArray(outputs)) bad('Invalid n8n outputs.')
        for (const routes of outputs) {
          if (routes == null) continue
          if (!Array.isArray(routes)) bad('Invalid n8n route list.')
          for (const target of routes) wire(from, target?.node)
        }
      }
    }
  } else if (Array.isArray(raw.nodes) && (Array.isArray(raw.links) || raw.version === 1)) {
    source = 'ComfyUI'
    groups = Boolean(raw.definitions?.subgraphs?.length)
    for (const n of raw.nodes) add(n?.id, n?.type, n?.mode === 2 || n?.mode === 4)
    for (const link of raw.links ?? []) {
      if (Array.isArray(link)) wire(link[1], link[3])
      else wire(link?.origin_id, link?.target_id)
    }
  } else {
    const records = object(raw.prompt) && !raw.prompt.class_type ? raw.prompt : raw
    const entries = Object.entries(records)
    if (!entries.length || !entries.every(([,n]) => object(n) && typeof n.class_type === 'string' && object(n.inputs))) {
      bad('No recognized graph. Open an n8n workflow, a ComfyUI workflow or API prompt, or an original ComfyUI PNG.')
    }
    source = 'ComfyUI API'
    for (const [id,n] of entries) add(id, n.class_type)
    for (const [id,n] of entries) {
      for (const v of Object.values(n.inputs)) {
        if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && Number.isInteger(v[1])) wire(v[0], id)
      }
    }
  }
  if (!nodes.length) bad('This workflow has no steps to show.')
  const stages = layers(nodes)
  return {source, nodes, edges, stages, skipped, groups}
}

// Collapse strongly connected components before computing dependency layers.
// A cycle is drawn once, never unrolled into an invented execution trace.
function layers(nodes) {
  const index = [], low = [], stack = [], onStack = new Set(), parts = []
  let clock = 0
  function visit(v) {
    index[v] = low[v] = clock++
    stack.push(v)
    onStack.add(v)
    for (const w of nodes[v].outgoing) {
      if (index[w] === undefined) { visit(w); low[v] = Math.min(low[v], low[w]) }
      else if (onStack.has(w)) low[v] = Math.min(low[v], index[w])
    }
    if (low[v] !== index[v]) return
    const part = []
    let w
    do {
      w = stack.pop()
      onStack.delete(w)
      nodes[w].part = parts.length
      part.push(w)
    } while (w !== v)
    parts.push(part.reverse())
  }
  for (const n of nodes) if (index[n.i] === undefined) visit(n.i)
  const steps = []
  // Tarjan emits each component after its successors.
  for (const part of parts.reverse()) {
    const parents = part.flatMap(i => nodes[i].incoming).filter(i => nodes[i].part !== nodes[part[0]].part)
    const rank = parents.reduce((r,i) => Math.max(r, nodes[i].rank + 1), 0)
    steps[rank] ??= []
    for (const i of part) {
      nodes[i].rank = rank
      nodes[i].cycle = part.length > 1 || nodes[i].outgoing.includes(i)
      steps[rank].push(i)
    }
  }
  for (const stage of steps) stage.sort((a,b) => a - b)
  return steps
}

export function layout(data, vertical = false) {
  const step = vertical ? 128 : 232, gap = vertical ? 180 : 98
  const span = Math.max(...data.stages.map(s => s.length))
  const positions = []
  data.stages.forEach((stage, rank) => stage.forEach((i,j) => {
    const wide = gap * ((span-stage.length)/2+j)
    const deep = rank * step
    positions[i] = {x: (vertical ? wide : deep) + 124, y: (vertical ? deep : wide) + 72}
  }))
  const cols = vertical ? span : data.stages.length
  const rows = vertical ? data.stages.length : span
  return {positions, width: 248 + (cols-1)*(vertical ? gap : step), height: 144 + (rows-1)*(vertical ? step : gap)}
}
