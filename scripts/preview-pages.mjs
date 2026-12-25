import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'), id=process.argv[2]
const port=Number(process.argv[3]??4178)
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id??'')||!Number.isInteger(port)||port<1024||port>65535)throw Error('用法：node scripts/preview-pages.mjs <runId> [port]')
const base=path.join(root,'.weavefe/pages',id), prefix='/weavefe-studio/'
if(!fs.existsSync(path.join(base,'release.json')))throw Error('缺少发布制品，请先运行 prepare-pages')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'}
const server=http.createServer((req,res)=>{
  try{
    const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(!url.startsWith(prefix)){res.writeHead(404).end();return}
    const relative=url.slice(prefix.length)+(url.endsWith('/')?'index.html':'')
    if(relative.split('/').some(s=>!s||s.startsWith('.')||s.includes('\\'))){res.writeHead(404).end();return}
    const file=path.resolve(base,relative)
    if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.lstatSync(file).isFile()||!fs.realpathSync(file).startsWith(fs.realpathSync(base)+path.sep)){res.writeHead(404).end();return}
    res.writeHead(200,{'content-type':types[path.extname(file)]??'application/octet-stream','cache-control':'no-store'});res.end(fs.readFileSync(file))
  }catch{res.writeHead(400).end()}
})
server.listen(port,'127.0.0.1',()=>console.log('WeaveFE Studio: http://127.0.0.1:'+port+prefix+'engineering/'))
