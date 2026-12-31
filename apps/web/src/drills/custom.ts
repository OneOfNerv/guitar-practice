import {patternSteps,type Step} from '../exercise'
import type {Drill} from './types'
export interface Recipe {name:string,pattern:string,division:1|2|4,bpm:number}
export function buildCustom(recipe:Recipe):Step[]{
  const tokens=recipe.pattern.trim().split(/\s+/)
  if(tokens.length%(recipe.division*4) || tokens.length>64 || tokens.every(t=>t==='-'))return []
  const parsed=patternSteps(tokens.map(t=>t==='-'?'60':t.replace(/^!/, '')).join(' '))
  return parsed.map((s,i)=>{
    const token=tokens[i]!
    if(token==='-')return {grip:[],strokes:[],name:'',cue:'止音'}
    const accent=token.startsWith('!')
    return {...s,accent,cue:(accent?'重拨 · ':'')+s.strokes[0]!.string+' 弦'}
  })
}
export function asDrill(recipe:Recipe):Drill {
  return {title:recipe.name||'自定义训练',group:'自定义训练',level:'入门',division:recipe.division,
    bpm:recipe.bpm,steps:buildCustom(recipe),goal:'按自编顺序练习',
    guide:'按谱面弦号、品位演奏。重拨时突出音头，遇到休止立即止音。',
    check:'回听录音，检查重音、空拍和换弦是否与编排一致。'}
}
export const templates:Recipe[]=[
  {name:'跨弦与回位',bpm:64,division:1,pattern:'!60 30 50 30 !40 20 30 10'},
  {name:'半拍制音',bpm:56,division:2,pattern:'!30 - 20 10 !30 - 20 10'},
  {name:'四指往返',bpm:48,division:4,pattern:'!41 42 43 44 !44 43 42 41 !31 32 33 34 !34 33 32 31'}
]
