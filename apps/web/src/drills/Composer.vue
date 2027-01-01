<script setup lang="ts">
import {ref,computed} from 'vue'
import {read,write} from '../journal'
import {defaultPattern} from '../exercise'
import {buildCustom,templates,type Recipe} from './custom'
import PatternGrid from './PatternGrid.vue'
const revision=ref(0)
const previous=ref('')
const message=ref('')
const saved=ref(read<Recipe[]>('myDrills',[]))
const initial:Recipe={name:'',pattern:read('pattern',defaultPattern),division:1,bpm:80}
const form=ref(read('currentRecipe',initial))
const notes=computed(()=>buildCustom(form.value))
const tokens=computed(()=>form.value.pattern.trim().split(/\s+/))
const size=computed(()=>form.value.division*4)
const bad=computed(()=>tokens.value.findIndex(t=>!/^(!?[1-6][0-4]|-)$/.test(t)))
const reason=computed(()=>{
  if(!form.value.pattern.trim())return '请编排至少一小节。'
  if(bad.value>=0)return '第 '+(bad.value+1)+' 格格式有误，请检查弦号和品位。'
  if(tokens.value.length>64)return '最多支持 64 格。'
  const remainder=tokens.value.length%size.value
  if(remainder)return '最后一小节还差 '+(size.value-remainder)+' 格。'
  if(!notes.value.length)return '至少需要一个发声音。'
  return ''
})
function load(r:Recipe){
  form.value={...r}
  revision.value++
  previous.value=message.value=''
}
function edit(pattern:string){
  previous.value=form.value.pattern
  form.value.pattern=pattern
}
function remove(r:Recipe){
  if(!confirm('删除自定义练习「'+r.name+'」？'))return
  const next=saved.value.filter(s=>s!==r)
  if(write('myDrills',next)){
    saved.value=next
    if(form.value.name===r.name)form.value.name=''
    message.value='已删除「'+r.name+'」'
  }
}
function practice(r:Recipe){
  if(write('currentRecipe',r))location.href='?practice=自定义训练&center=自定义训练'
}
function launch(start=true){
  if(reason.value)return
  const r={...form.value,name:form.value.name.trim(),pattern:tokens.value.join(' ')}
  if(r.name){
    const old=saved.value.find(s=>s.name===r.name)
    if(old && JSON.stringify(old)!==JSON.stringify(r) && !confirm('更新已保存的「'+r.name+'」？'))return
    const next=[r,...saved.value.filter(s=>s.name!==r.name)]
    if(!write('myDrills',next))return
    saved.value=next
    message.value='已保存「'+r.name+'」'
  }
  if(start)practice(r)
}
</script>
<template>
<form class="panel" id="custom" @submit.prevent="launch()" @input="message=''">
  <h2>自定义训练</h2>
  <p>选择模板修改，或直接输入自己的指法。填写名称后可保存多套练习。</p>
  <div class="choices">
    <button v-for="t in templates" type="button" @click="load(t)">{{ t.name }}</button>
  </div>
  <div v-for="r in saved" :key="r.name" class="rowLink">
    <b>{{ r.name }}<small>{{ r.bpm }} BPM · 每拍 {{ r.division }} 格</small></b>
    <button type="button" @click="practice(r)">练习</button>
    <button type="button" @click="load(r)">编辑</button>
    <button type="button" @click="remove(r)">删除</button>
  </div>
  <div class="choices">
    <input type="text" v-model="form.name" maxlength="24" aria-label="练习名称" placeholder="练习名称（可选）">
    <select v-model="form.division" aria-label="每拍格数">
      <option v-for="n in [1,2,4]" :value="n">每拍 {{ n }} 格</option>
    </select>
    <label>{{ form.bpm }} BPM <input v-model.number="form.bpm" type="range" min="32" max="120" step="4" aria-label="起始速度"></label>
  </div>
  <p>每格用两位数字表示弦号（1–6）和品位（0–4）。60 是六弦空弦，!60 表示重拨，- 表示休止。用空格分隔，每小节 {{ size }} 格，最多 64 格。</p>
  <textarea aria-label="自定义指法" v-model="form.pattern" @input="previous=''" rows="2"></textarea>
  <p v-if="reason" role="alert">{{ reason }}</p>
  <PatternGrid v-if="bad<0 && tokens.length<=64" :key="revision" :tokens="tokens" :division="form.division" @edit="edit"/>
  <div class="save">
    <button class="primary" :disabled="!!reason">保存并练习</button>
    <button type="button" :disabled="!!reason||!form.name.trim()" @click="launch(false)">仅保存</button>
    <button v-if="previous" type="button" @click="form.pattern=previous;previous=''">撤销上一步</button>
  </div>
  <p role="status" v-if="message">{{ message }}</p>
</form>
</template>
<style scoped>
.choices,.save{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}
.choices button,.choices input[type=text],select{border:1px solid white;background:#fffb;color:var(--accent);padding:10px 14px;border-radius:14px;font:inherit;width:auto;min-height:40px}
.choices input[type=text]{flex:1;min-width:100px}
label{gap:12px;font-size:14px}
label input{width:124px}
button:hover{color:var(--accent)}
.rowLink b{flex:1;min-width:120px}
.save button:not(.primary),.rowLink button{color:var(--accent);padding:8px 4px;min-height:40px}
.save button:disabled{opacity:.45}
.rowLink button:last-child,[role=alert]{color:#ad3728}
</style>
