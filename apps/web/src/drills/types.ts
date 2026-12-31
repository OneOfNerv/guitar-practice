import type {Step} from '../exercise'
export interface Drill {
  title:string
  group:'基础训练'|'和弦训练'|'音阶训练'|'节奏训练'|'技巧训练'|'自定义训练'
  level:'入门'|'进阶'|'挑战'
  goal:string
  guide:string
  check:string
  bpm:number
  steps:Step[]
  division?:1|2|4
}
