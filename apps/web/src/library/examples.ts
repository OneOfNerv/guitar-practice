// 内置示例谱：GP5 为二进制，仓库里以 base64 文本存放，播种时解码还原。
export interface ExampleSong {
  id:string
  title:string
  artist:string
  file:string
  capo:number
  bpm:number
}
export const EXAMPLES:ExampleSong[]=[
  {id:'example-nanfang-guniang',title:'南方姑娘',artist:'赵雷',file:'南方姑娘.gp5.b64',capo:5,bpm:60},
  {id:'example-women-de-shiguang',title:'我们的时光',artist:'赵雷',file:'我们的时光.gp5.b64',capo:4,bpm:84},
  {id:'example-dong-xiaojie',title:'董小姐',artist:'宋冬野',file:'董小姐.gp5.b64',capo:4,bpm:57},
  {id:'example-banma-banma',title:'斑马斑马',artist:'宋冬野',file:'斑马斑马.gp5.b64',capo:0,bpm:66},
]
export function decodeBase64(text:string):Uint8Array{
  const binary=atob(text.replace(/\s+/g,''))
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
  return bytes
}
