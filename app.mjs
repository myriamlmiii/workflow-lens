import {graph,layout} from './graph.mjs'
import {readGraph} from './png.mjs'
import {illustration,svgFile,scene} from './render.mjs'
import {orders,loop,landscape,imageFlow} from './samples.mjs'

const $ = id => document.getElementById(id)
const svg = $('map')
const demo = landscape($('cover'))
let data, box, vertical, nodes, wires, active, timer, epoch=0
let zoom=1, scrollX=0, scrollY=0, drag=null, moved=false
const samples = ['sample','orders','loop']

function view() {
  const ratio = svg.clientWidth / svg.clientHeight
  let w = Math.max(box.width,box.height*ratio)/zoom, h = w/ratio
  const x = box.width/2 - w/2 + scrollX, y = box.height/2 - h/2 + scrollY
  svg.setAttribute('viewBox',[x,y,w,h].join(' '))
}

function reset() {
  zoom=1
  scrollX=scrollY=0
  view()
}

function draw() {
  vertical = svg.clientWidth < 650
  box = layout(data,vertical)
  svg.innerHTML = illustration(data,box,vertical)
  nodes = [...svg.querySelectorAll('.node')]
  wires = [...svg.querySelectorAll('.wire')]
  reset()
  mark()
}

function mark() {
  const step = Number($('stage').value)
  $('progress').textContent = 'Stage '+ step + '/' + data.stages.length
  const n = data.nodes[active]
  const include = n ? new Set([n.i,...n.incoming,...n.outgoing]) : null
  for (const m of data.nodes) {
    nodes[m.i].style.opacity = m.rank >= step ? '.13' : include && !include.has(m.i) ? '.32' : '1'
    nodes[m.i].classList.toggle('chosen',active===m.i)
    nodes[m.i].setAttribute('aria-pressed',String(active===m.i))
  }
  data.edges.forEach(([a,b],i) => {
    const lit = data.nodes[b].rank < step && (!n || a===active || b===active)
    wires[i].style.opacity = lit ? '1' : '.15'
    wires[i].classList.toggle('flash',lit && (n || (timer && data.nodes[b].rank===step-1)))
  })
  if (n) {
    $('title').textContent = n.title + ' · ' + (n.i+1)
    $('info').textContent = n.hint + ' ' + n.incoming.length+' in / '+n.outgoing.length+' out.'+(n.cycle?' Part of a loop.':'')+(n.disabled?' Disabled or bypassed.':'')
  } else {
    $('title').textContent = timer ? 'Replaying stages' : 'Explore the graph'
    $('info').textContent = timer ? 'Showing dependencies, not an execution log.' : 'Select a step to trace its connections. Drag to pan or use + to zoom in.'
  }
}

function pause() {
  clearInterval(timer)
  timer=null
  $('play').textContent = +$('stage').value === data.stages.length ? '▶ Replay' : '▶ Play'
}

function run() {
  if (timer) { pause(); mark(); return }
  active = null
  if (+$('stage').value === data.stages.length) $('stage').value = 1
  $('play').textContent = 'Ⅱ Pause'
  timer = setInterval(()=>{
    $('stage').value = +$('stage').value + 1
    if (+$('stage').value >= data.stages.length) pause()
    mark()
  }, Math.max(165,Math.min(950,7200/data.stages.length)))
  mark()
}

function show(g, key) {
  data = g
  $('stage').max = g.stages.length
  $('stage').value = g.stages.length
  $('play').disabled = g.stages.length === 1
  active = null
  pause()
  $('message').hidden = true
  samples.forEach(k=>$(k).setAttribute('aria-pressed',String(k===key)))
  $('origin').textContent = g.source + (g.embedded ? ' PNG' : key ? ' demo' : ' JSON')
  $('count').textContent = g.nodes.length+' steps · '+g.edges.length+' links'
  $('preview').hidden = key !== 'sample'
  const warnings = []
  if (g.skipped) warnings.push(g.skipped+' unconnected or missing references were skipped.')
  if (g.groups) warnings.push('Nested subgraphs are collapsed.')
  if (g.nodes.some(n=>n.cycle)) warnings.push('Loop detected. Each step appears once in the replay.')
  if (g.nodes.some(n=>n.family==='other')) warnings.push('Unrecognized types appear as Custom step.')
  $('warning').hidden = !warnings.length
  $('warning').textContent = warnings.join(' ')
  draw()
}

async function openFile(file) {
  if (!file) return
  const id = ++epoch
  try {
    const g = await readGraph(file)
    if (id===epoch) show(g,null)
  } catch (e) {
    if (id!==epoch) return
    $('message').hidden = false
    $('message').textContent = e.message + ' The previous graph is still visible.'
  }
}
function pick(i) {
  $('stage').value = data.stages.length
  pause()
  active = i===active ? null : i
  mark()
}
function scale(factor) {
  zoom = Math.min(Math.max(12,box.width/420,box.height/420),Math.max(1,zoom*factor))
  if (zoom===1) reset()
  else view()
}

$('play').onclick = run
$('stage').oninput = ()=>{active=null;pause();mark()}
$('drop').onclick = ()=>$('file').click()
$('file').onchange = e=>{openFile(e.target.files[0]); e.target.value=''}
for (const [k,s] of Object.entries({sample:imageFlow,orders,loop})) {
  $(k).onclick = ()=>{epoch++;show(graph(s),k)}
}
window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over')})
window.addEventListener('dragleave',e=>{if (!e.relatedTarget) document.body.classList.remove('over')})
window.addEventListener('drop',e=>{
  e.preventDefault()
  document.body.classList.remove('over')
  openFile(e.dataTransfer.files[0])
})
$('fit').onclick = reset
$('more').onclick = ()=>scale(1.35)
$('less').onclick = ()=>scale(1/1.35)
svg.addEventListener('keydown',e=>{
  const node = e.target.closest('[data-node]')
  if (!node) return
  const i = +node.dataset.node
  if (e.key==='Enter'||e.key===' ') {e.preventDefault();pick(i)}
  if (e.key==='Escape') pick(null)
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault()
    const jump = ['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1
    const k = (i+jump+nodes.length)%nodes.length
    nodes[k].focus()
    if (zoom>1) {
      scrollX=box.positions[k].x-box.width/2
      scrollY=box.positions[k].y-box.height/2
      view()
    }
    pick(k)
  }
})
svg.addEventListener('pointerdown', e=>{
  if (!e.isPrimary || e.button!==0) return
  const node = e.target.closest('[data-node]')
  moved=false
  drag={x:e.clientX,y:e.clientY,sx:scrollX,sy:scrollY,i:node?+node.dataset.node:null,id:e.pointerId}
  svg.setPointerCapture(e.pointerId)
})
svg.addEventListener('pointermove', e=>{
  if (!drag || drag.id!==e.pointerId) return
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y
  if (Math.hypot(dx,dy)<5 && !moved) return
  moved=true
  const f=svg.viewBox.baseVal.width/svg.clientWidth
  scrollX=drag.sx-dx*f
  scrollY=drag.sy-dy*f
  view()
})
svg.addEventListener('pointerup', e=>{
  if (!drag || drag.id!==e.pointerId) return
  if (!moved) pick(drag.i)
  drag=null
})
svg.addEventListener('pointercancel',()=>{drag=null})
function download(blob,name) {
  const a=document.createElement('a')
  a.download=name
  a.href=URL.createObjectURL(blob)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('example').onclick = $('preview').onclick = async()=>download(await demo,'workflow-lens-example.png')
$('svg').onclick = ()=>download(new Blob([svgFile(data)],{type:'image/svg+xml'}),'workflow-lens.svg')
$('scene').onclick = ()=>download(new Blob([JSON.stringify(scene(data))],{type:'application/json'}),'workflow-lens.excalidraw')
show(graph(imageFlow),'sample')
new ResizeObserver(()=>{
  if ((svg.clientWidth<650)!==vertical) draw()
  else view()
}).observe(svg)
