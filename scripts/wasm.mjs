import { statSync, readdirSync } from 'node:fs'
import { execSync } from 'node:child_process'

const inputs = ['Cargo.toml','Cargo.lock','rust-toolchain.toml', ...['dsp','dsp-web'].flatMap(name => {
  const base = 'crates/'+name
  return [base+'/Cargo.toml', ...readdirSync(base+'/src',{recursive:true}).map(file => base+'/src/'+file)]
})]
const latest = Math.max(...inputs.map(file=>statSync(file).mtimeMs))
if (['dsp_web.js','dsp_web.d.ts','dsp_web_bg.wasm'].some(file =>
    (statSync('crates/dsp-web/pkg/'+file,{throwIfNoEntry:false})?.mtimeMs ?? 0) < latest)) {
  execSync('pnpm wasm:build',{stdio:'inherit'})
}
