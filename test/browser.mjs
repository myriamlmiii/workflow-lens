import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir, readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
const base='http://127.0.0.1:8181'
await mkdir('shots',{recursive:true})
try {
  const page=await browser.newPage({viewport:{width:1370,height:900}})
  page.setDefaultTimeout(8000)
  const errors=[], requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>requests.push(r.url()))
  await page.goto(base)
  await page.locator('.node').first().waitFor()
  assert.equal(await page.locator('.node').count(),7)
  const save = async (button,path) => {
    const [download]=await Promise.all([page.waitForEvent('download'),page.click(button)])
    await download.saveAs(path)
  }
  await page.screenshot({path:'shots/wide.png',fullPage:true})
  await save('#example','shots/sample.png')
  await page.click('#loop')
  assert.match(await page.innerText('#warning'),/Loop/)
  await page.click('#orders')
  assert.equal(await page.locator('.wire').count(),5)
  await page.click('[data-node="2"]')
  assert.match(await page.innerText('#info'),/1 in \/ 2 out/)
  await page.focus('[data-node="2"]')
  await page.keyboard.press('ArrowRight')
  assert.match(await page.innerText('#title'),/Spreadsheet/)
  await page.click('#play')
  await page.waitForFunction(()=>document.querySelector('#stage').value==='2')
  await page.click('#play')
  assert.match(await page.innerText('#play'),/Play/)
  await page.setInputFiles('#file','shots/sample.png')
  await page.waitForFunction(()=>document.querySelector('#origin').textContent==='ComfyUI PNG')
  await page.click('#more')
  await page.click('#fit')
  await save('#svg','shots/diagram.svg')
  assert.match(await readFile('shots/diagram.svg','utf8'),/Save image/)
  await save('#scene','shots/diagram.excalidraw')
  const diagram=await readFile('shots/diagram.excalidraw','utf8')
  assert.equal(JSON.parse(diagram).elements.length,23)
  await page.setInputFiles('#file',{name:'file.json',mimeType:'application/json',buffer:Buffer.from('{"bad":true}')})
  await page.locator('#message').waitFor()
  assert.equal(await page.locator('.node').count(),7)
  await page.click('#sample')
  for (const width of [390,320,768]) {
    await page.setViewportSize({width,height:860})
    await page.waitForFunction(w=>document.documentElement.scrollWidth===w,width)
    await page.screenshot({path:'shots/view-'+width+'.png',fullPage:true})
  }
  assert.deepEqual(errors,[])
  assert.ok(requests.every(url=>url.startsWith(base+'/')||url.startsWith('blob:')))
  console.log('Passed file import, error recovery, downloads, graph controls, network isolation and three small screen widths.')
  // Use the actual Excalidraw importer in a separate test page. No library ships with the app.
  await page.goto(base+'/.check/')
  await page.waitForFunction(()=>typeof window.loadScene==='function')
  const imported=await page.evaluate(async json=>{
    const scene=await window.loadScene(new Blob([json],{type:'application/json'}))
    return ['arrow','text','rectangle'].map(type=>scene.elements.filter(el=>!el.isDeleted&&el.type===type).length)
  },diagram)
  assert.deepEqual(imported,[9,7,7])
  console.log('Excalidraw loaded all 9 connectors, 7 labels and 7 shapes.')
} finally {
  await browser.close()
}
