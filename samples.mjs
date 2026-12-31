import {examplePNG} from './png.mjs'

// Original structural examples. These diagrams are not executable workflows.
const types = ['CheckpointLoaderSimple','EmptyLatentImage','CLIPTextEncode','CLIPTextEncode','KSampler','VAEDecode','SaveImage']
export const imageFlow = {
  version: 0.4,
  nodes: types.map((type,i) => ({id:i+1,type})),
  links: [[1,3],[1,4],[1,5],[2,5],[3,5],[4,5],[1,6],[5,6],[6,7]]
    .map(([from,to],i) => [i+1,from,0,to,0,'*'])
}

function automation(kinds, routes) {
  const nodes = kinds.map((type,i)=>({name:'Step '+i,type:'n8n-nodes-base.'+type}))
  const connections = {}
  for (const [a,b,output = 0] of routes) {
    const c = connections[nodes[a].name] ??= {main:[]}
    c.main[output] ??= []
    c.main[output].push({node:nodes[b].name,type:'main',index:0})
  }
  return {nodes,connections}
}

export const orders = automation(['webhook','set','if','googleSheets','slack','gmail'],
  [[0,1],[1,2],[2,3],[2,4,1],[3,5]])
export const loop = automation(['scheduleTrigger','httpRequest','splitInBatches','wait','notion','slack'],
  [[0,1],[1,2],[2,3,1],[3,4],[4,2],[2,5]])

// The thumbnail is drawn here. It is a carrier for the example metadata.
export function landscape(canvas) {
  const c = canvas.getContext('2d')
  const w = canvas.width = 840, h = canvas.height = 620
  let seed = 932
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647)
  const gradient = c.createLinearGradient(0,0,0,h)
  ;['#161641','#5936a0','#c45db3','#ff9367','#321c5c'].forEach((color,i)=>gradient.addColorStop(i/4,color))
  c.fillStyle = gradient
  c.fillRect(0,0,w,h)
  for(let i=0;i<500;i++) {
    c.fillStyle = 'rgba(255,245,213,'+rnd()+')'
    c.fillRect(rnd()*w,rnd()*300,1+rnd()*2,1+rnd())
  }
  const sun = c.createLinearGradient(0,90,0,390)
  sun.addColorStop(0,'#fff4bd')
  sun.addColorStop(1,'#ff876b')
  c.fillStyle = sun
  c.beginPath()
  c.arc(483,256,151,0,Math.PI*2)
  c.fill()
  c.strokeStyle = '#ffd49e99'
  c.lineWidth = 3
  c.beginPath()
  c.ellipse(477,250,346,42,-0.28,0,Math.PI)
  c.stroke()
  ;['#914797','#67377f','#402468','#24194b','#110f2a'].forEach((color,k) => {
    c.beginPath()
    c.moveTo(0,h)
    for(let x=0;x<=w;x+=4) {
      const y=327+56*k-0.25*Math.abs(x-430)+45*Math.sin(x*.013+k*2)+14*Math.sin(x*.04+k)+rnd()*8
      c.lineTo(x,y)
    }
    c.lineTo(w,h)
    c.fillStyle = color
    c.fill()
  })
  const pixels = c.getImageData(0,0,w,h)
  for(let i=0;i<pixels.data.length;i+=4) {
    const noise = (rnd()-.5)*16
    for(let j=0;j<3;j++) pixels.data[i+j] += noise
  }
  c.putImageData(pixels,0,0)
  return new Promise(resolve=>canvas.toBlob(blob=>resolve(examplePNG(blob,imageFlow))))
}
