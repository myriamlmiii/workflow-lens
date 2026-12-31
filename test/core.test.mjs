import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync,crc32} from 'node:zlib'
import {graph,layout} from '../graph.mjs'
import {examplePNG,readGraph,maxFile} from '../png.mjs'
import {orders,imageFlow,loop} from '../samples.mjs'
import {scene,svgFile} from '../render.mjs'

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64')
const prompt = {a:{class_type:'LoadImage',inputs:{image:'omitted'}}, b:{class_type:'SaveImage',inputs:{images:['a',0]}}}
const fromText = value => new Blob([JSON.stringify(value)])

function chunk(tag,key,value,compress=false) {
  const payload=Buffer.from(JSON.stringify(value))
  const data = Buffer.concat([Buffer.from(tag+key+'\0'),tag==='tEXt'?Buffer.alloc(0):tag==='zTXt'?Buffer.from([0]):Buffer.from([Number(compress),0,0,0]),compress?deflateSync(payload):payload])
  const out = Buffer.alloc(data.length+8)
  out.writeUInt32BE(data.length-4)
  data.copy(out,4)
  out.writeUInt32BE(crc32(data),data.length+4)
  return out
}
const png = (...parts) => new Blob([pixel.subarray(0,-12),...parts,pixel.subarray(-12)])

test('n8n resolves both outputs of a decision and preserves joins',()=>{
  const g=graph(orders)
  assert.equal(g.nodes.length,6)
  assert.deepEqual(g.nodes[2].outgoing,[3,4])
  assert.deepEqual(g.stages,[[0],[1],[2],[3,4],[5]])
})
test('loop is one stage followed by its downstream consumer',()=>{
  const g=graph(loop)
  assert.equal(g.nodes.filter(n=>n.cycle).length,3)
  assert.deepEqual(g.stages,[[0],[1],[2,3,4],[5]])
})
test('AI connectors, empty outputs and inactive nodes',()=>{
  const g=graph({nodes:[{name:'A',type:'x.lmChatOpenAi'},{name:'B',type:'x.agent',disabled:true}],
    connections:{A:{ai_languageModel:[null,[{node:'B'}]]}}})
  assert.equal(g.nodes[0].title,'Chat model')
  assert.equal(g.nodes[1].disabled,true)
  assert.deepEqual(g.edges,[[0,1]])
})
test('ComfyUI 0.4 and 1.0 links have the same connectivity',()=>{
  const links=imageFlow.links.map(([id,origin_id,,target_id])=>({id,origin_id,target_id}))
  const g=graph({...imageFlow,version:1,links})
  assert.deepEqual(g.edges,graph(imageFlow).edges)
  assert.equal(g.edges.length,9)
  assert.equal(g.stages.length,5)
})
test('reads raw API prompts and wrapped prompts',async()=>{
  assert.deepEqual((await readGraph(fromText(prompt))).edges,[[0,1]])
  assert.deepEqual(graph({prompt}).edges,[[0,1]])
})
test('sample PNG round trips',async()=>{
  const g=await readGraph(examplePNG(new Blob([pixel]),imageFlow))
  assert.equal(g.embedded,'workflow')
  assert.equal(g.nodes.length,7)
})
for (const [tag,compressed] of [['tEXt',false],['zTXt',true],['iTXt',true],['iTXt',false]]) {
  test(tag+' compressed='+compressed,async()=>{
    const g=await readGraph(png(chunk(tag,'prompt',prompt,compressed)))
    assert.equal(g.embedded,'prompt')
    assert.deepEqual(g.edges,[[0,1]])
  })
}
test('prefer full UI workflow, fall back to prompt on damaged metadata',async()=>{
  const p=chunk('tEXt','prompt',prompt), w=chunk('tEXt','workflow',imageFlow)
  assert.equal((await readGraph(png(p,w))).embedded,'workflow')
  w[w.length-1]^=1
  assert.equal((await readGraph(png(w,p))).embedded,'prompt')
  await assert.rejects(readGraph(png(w)),/unreadable/)
})
test('unrecognized and stripped images give explicit errors',async()=>{
  await assert.rejects(readGraph(new Blob([pixel])),/No workflow/)
  await assert.rejects(readGraph(new Blob([pixel.subarray(0,-2)])),/incomplete/)
  await assert.rejects(readGraph(new Blob(['oops'])),/original PNG/)
  await assert.rejects(readGraph({size:maxFile+1}),/32 MB/)
})
test('skip missing links, reject ambiguous IDs and oversized flows',()=>{
  assert.equal(graph({...imageFlow,links:[[0,1,0,100,0]]}).skipped,1)
  assert.throws(()=>graph({...imageFlow,nodes:[imageFlow.nodes[0],imageFlow.nodes[0]]}),/duplicate/)
  assert.throws(()=>graph({nodes:Array.from({length:251},(_,id)=>({id,type:'Test'})),links:[]}),/250/)
  assert.throws(()=>graph({...imageFlow,links:Array(1501).fill([1,1,0,2,0])}),/1,500/)
})
test('private names, text, parameters and IDs never enter shared output',()=>{
  const privateName='secret-1<script>alert(123)</script>'
  const raw={nodes:[{name:privateName,type:'private.secret-2',notes:'secret-3',parameters:{api:'secret-4'},credentials:{name:'secret-5'}}],connections:{}}
  const g=graph(raw)
  assert.doesNotMatch(JSON.stringify([g,svgFile(g),scene(g)]),/secret|<script>/)
  assert.equal(g.nodes[0].title,'Custom step')
})
test('all exports reference existing shapes, including self-loops',()=>{
  for (const raw of [imageFlow,orders,loop,{nodes:[{id:1,type:'unknown'}],links:[[1,1,0,1,0]]}]) {
    const g=graph(raw), out=scene(g)
    const ids=new Set(out.elements.map(e=>e.id))
    assert.equal(ids.size,g.nodes.length*2+g.edges.length)
    for (const e of out.elements) {
      for (const ref of e.boundElements) assert.ok(ids.has(ref.id))
      if(e.type==='arrow') assert.ok(ids.has(e.startBinding.elementId)&&ids.has(e.endBinding.elementId))
    }
    assert.doesNotMatch(svgFile(g),/NaN|undefined/)
    for(const vertical of [false,true])assert.equal(layout(g,vertical).positions.length,g.nodes.length)
  }
})
test('random directed graphs keep every node once and respect dependencies between components',()=>{
  let seed=100
  const random = () => (seed=seed*16807%2147483647)/2147483647
  for (let n=1;n<=100;n++) {
    const nodes=Array.from({length:n},(_,id)=>({id,type:'Example'}))
    const links=Array.from({length:2*n},(_,i)=>[i,Math.floor(random()*n),0,Math.floor(random()*n),0])
    const g=graph({nodes,links})
    assert.equal(g.stages.flat().length,n)
    assert.equal(new Set(g.stages.flat()).size,n)
    for(const [a,b] of g.edges) assert.ok(g.nodes[a].part===g.nodes[b].part || g.nodes[a].rank<g.nodes[b].rank)
  }
})
