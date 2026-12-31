import { createApp, defineAsyncComponent, type Component } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import { params, prefs } from './journal'
import { usePracticeSettings } from './preview'

const App = defineAsyncComponent<Component>(() => params.has('audio')
  ? import('./audio/Diagnostics.vue') : params.has('practice')
    ? import('./App.vue') : import('./Hub.vue'))
const app=createApp(App).use(createPinia())
const settings=usePracticeSettings()
settings.$patch(prefs.value)
settings.$subscribe((_,state)=>{prefs.value={...state}},{detached:true,flush:'sync'})
app.mount('#app')

// Refresh local summaries when returning from a cached practice page.
window.addEventListener('pageshow',event=>{
  if(event.persisted && !params.has('practice') && !params.has('audio')) location.reload()
})
