import {build} from 'esbuild'
import {readFileSync as read} from 'node:fs'
const bundle=await build({entryPoints:['client.js'],bundle:true,write:false,minify:true})
const files={'/vault.js':bundle.outputFiles[0].text}
for(const [path,name] of Object.entries({'/':'index.html','/style.css':'style.css','/script.js':'script.js'}))files[path]=read('public/'+name,'utf8')
await build({entryPoints:['server.js'],bundle:true,format:'esm',platform:'browser',conditions:['worker'],target:'es2022',outfile:'dist/server/index.js',define:{ASSETS:JSON.stringify(files)}})
