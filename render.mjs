import {layout} from './graph.mjs'

export const palette = {
  input:['#8cdaff','#142b3b','#075985'],
  compute:['#c8a8ff','#2b2242','#6741a1'],
  route:['#ffc57a','#382c21','#995309'],
  output:['#c9f89c','#203326','#237244'],
  other:['#c4c7d9','#282938','#43516f']
}

const kinds = {input:'INPUT',compute:'PROCESS',route:'ROUTING',output:'OUTPUT',other:'OTHER'}
const pt = (x,y) => [x,y]

// Route long edges above the other steps. Curved returns mark a loop.
export function route(data, box, edge, vertical=false) {
  const [a,b] = edge, u = box.positions[a], v = box.positions[b]
  const {x,y} = u, dx = v.x, dy = v.y
  const d = data.nodes[b].rank - data.nodes[a].rank
  const sign = b > a ? 1 : -1
  if (a===b) return [pt(x+80,y-14),pt(x+100,y-14),pt(x+100,y+14),pt(x+80,y+14)]
  if (!d) {
    if (vertical) return [pt(x,y+31),pt(x,y+52),pt(dx,dy+52),pt(dx,dy+31)]
    return [pt(x+sign*80,y),pt(x+sign*103,y),pt(dx+sign*103,dy),pt(dx+sign*80,dy)]
  }
  if (d>1) {
    const lane = 13 + (a+b)%5*4
    if (vertical) return [pt(x-80,y),pt(lane,y),pt(lane,dy),pt(dx-80,dy)]
    return [pt(x,y-31),pt(x,lane),pt(dx,lane),pt(dx,dy-31)]
  }
  if (vertical) return [pt(x,y+31),pt(x,y+72),pt(dx,dy-72),pt(dx,dy-31)]
  return [pt(x+80,y),pt(x+128,y),pt(dx-128,dy),pt(dx-80,dy)]
}

function pathFor(data,box,edge,vertical) {
  const [p,c1,c2,q] = route(data,box,edge,vertical)
  if (data.nodes[edge[1]].rank - data.nodes[edge[0]].rank !== 1)
    return 'M'+p+' L'+c1+' L'+c2+' L'+q
  return 'M'+p+' C'+c1+' '+c2+' '+q
}

export function illustration(data,box,vertical,interactive=true) {
  const arrow = '<defs><marker id="tip" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#9991b6"/></marker></defs>'
  const lines = data.edges.map(([a,b]) => {
    const color = data.nodes[a].rank===data.nodes[b].rank ? '#efb967' : '#766e93'
    return '<path class="wire" fill="none" marker-end="url(#tip)" stroke="'+color+'" stroke-width="1.9" d="'+pathFor(data,box,[a,b],vertical)+'"/>'
  })
  const cards = data.nodes.map(n => {
    // Each title, role and color comes from our fixed vocabulary, never user text.
    const p = box.positions[n.i], [accent,fill] = palette[n.family]
    const role = n.disabled ? 'OFF / BYPASS' : n.cycle ? 'LOOP' : kinds[n.family]
    const attr = interactive ? 'role="button" tabindex="0" aria-label="Step '+(n.i+1)+' '+n.title+'" data-node="'+n.i+'"' : ''
    return '<g class="node" '+attr+' transform="translate('+(p.x-77)+' '+(p.y-29)+')">'+
      '<rect class="card" x="0" y="0" width="154" height="58" rx="12" fill="'+fill+'" stroke="'+accent+'" stroke-opacity=".68"/>'+
      '<circle cx="15" cy="16" r="3.5" fill="'+accent+'"/>'+
      '<text x="25" y="19" font-family="monospace" font-size="10" letter-spacing=".6" fill="'+accent+'">'+role+'</text>'+
      '<text x="141" y="19" text-anchor="end" font-family="monospace" font-size="10" fill="'+accent+'">'+String(n.i+1).padStart(2,'0')+'</text>'+
      '<text x="12" y="42" font-family="Arial,sans-serif" font-weight="bold" font-size="15" fill="#faf7ff">'+n.title+'</text></g>'
  })
  return arrow + lines.join('') + cards.join('')
}

export function svgFile(data) {
  const box = layout(data)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+box.width+'" height="'+box.height+'" viewBox="0 0 '+box.width+' '+box.height+'"><rect width="100%" height="100%" fill="#111119"/>'+illustration(data,box,false,false)+'</svg>'
}

export function scene(data) {
  const box = layout(data)
  let seed = 1
  const base = (type,id,x,y,width,height,strokeColor) => ({
    id,type,x,y,width,height,angle:0,strokeColor,backgroundColor:'transparent',
    fillStyle:'solid',strokeWidth:2,strokeStyle:'solid',roughness:0,opacity:100,
    groupIds:[],frameId:null,roundness:null,seed:seed++,version:1,versionNonce:seed++,
    isDeleted:false,boundElements:[],updated:1,link:null,locked:false
  })
  const cards = data.nodes.map(n => {
    const {x,y} = box.positions[n.i]
    const id = 'box'+n.i
    const color = palette[n.family][2]
    const rect = {...base('rectangle',id,x-77,y-29,154,58,color),roundness:{type:3},backgroundColor:'#f8f9ff'}
    const label = (n.disabled ? 'Off · ' : '') + n.title
    const size = label.length > 15 ? 13 : 16
    const text = {...base('text','label'+n.i,x-72,y-size*.625,144,size*1.25,color),
      text:label,originalText:label,fontFamily:2,fontSize:size,textAlign:'center',verticalAlign:'middle',
      containerId:id,lineHeight:1.25,autoResize:true}
    rect.boundElements.push({id:text.id,type:'text'})
    return [rect,text]
  })
  const arrows = data.edges.map((edge,i) => {
    const [a,b] = edge, path = route(data,box,edge)
    const [x,y] = path[0], points = path.map(([u,v])=>[u-x,v-y])
    function bind(k,[u,v]) {
      const rect = cards[k][0]
      if (!rect.boundElements.some(el=>el.id==='edge'+i)) rect.boundElements.push({type:'arrow',id:'edge'+i})
      return {elementId:rect.id,mode:'orbit',fixedPoint:[(u-rect.x)/rect.width,(v-rect.y)/rect.height]}
    }
    const size = k => Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]))
    return {...base('arrow','edge'+i,x,y,size(0),size(1),'#747198'),points,
      startBinding:bind(a,path[0]),endBinding:bind(b,path.at(-1)),startArrowhead:null,endArrowhead:'arrow',elbowed:false}
  })
  return {type:'excalidraw',version:2,source:'https://github.com/myriamlmiii/workflow-lens',
    elements:[...arrows,...cards.flat()],appState:{viewBackgroundColor:'#ffffff'},files:{}}
}
