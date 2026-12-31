import { createApp, defineAsyncComponent } from 'vue'
import { createPinia } from 'pinia'
import './style.css'

const App = defineAsyncComponent(() => new URLSearchParams(location.search).has('audio')
  ? import('./audio/Diagnostics.vue') : new URLSearchParams(location.search).has('library')
    ? import('./library/Library.vue') : import('./App.vue'))
createApp(App).use(createPinia()).mount('#app')
