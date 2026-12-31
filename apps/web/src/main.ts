import { createApp, defineAsyncComponent, type Component } from 'vue'
import { createPinia } from 'pinia'
import './style.css'

const query = new URLSearchParams(location.search)
const App = defineAsyncComponent<Component>(() => query.has('audio')
  ? import('./audio/Diagnostics.vue') : query.has('library')
    ? import('./library/Library.vue') : import('./App.vue'))
createApp(App).use(createPinia()).mount('#app')
