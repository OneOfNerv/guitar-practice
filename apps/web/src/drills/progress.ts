import {ref} from 'vue'
import {read,write} from '../journal'
export const passed=ref(read<string[]>('selfChecked',[]))
export function togglePassed(title:string){
  const next=passed.value.includes(title)?passed.value.filter(t=>t!==title):[...passed.value,title]
  if(write('selfChecked',next))passed.value=next
}
