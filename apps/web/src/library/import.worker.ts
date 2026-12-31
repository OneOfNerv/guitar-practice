import { readGp5, parserVersion } from '@guitar/gp-adapter'

let file:ReturnType<typeof readGp5> | undefined
self.onmessage=({data})=>{
  try {
    if (data.bytes) {
      file=readGp5(data.bytes)
      self.postMessage({info:file.info,parserVersion})
    } else if (file) {
      self.postMessage({score:file.convert(data.index,data.id,data.written)})
    }
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : '无法读取曲谱。'})
  }
}
