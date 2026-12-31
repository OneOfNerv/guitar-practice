<script setup lang="ts">
defineProps<{name:string}>()
const paths:Record<string,string>={
home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
center:'M4 5h4v14H4zM12 5l9 7-9 7Z',
library:'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
records:'M4 20V10m6 10V4m6 16v-7m5 7H2',
tools:'M3 8h18v12H3zM8 8V4h8v4M3 13h18m-9-1v3',
settings:'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
strings:'M3 4h18M3 9h18M3 14h18M3 19h18M8 4v15m8-15v15',
chord:'M4 3v18M12 3v18M20 3v18M4 5h16M4 12h16M4 19h16M10 9h4M18 16h4',
scale:'M3 20h5v-5h5v-5h5V5h4M4 10l6-6m-5 0h5v5',
metro:'M4 21 9 3h5l5 18ZM7 16h9m-5 0L20 4',
finger:'M7 13V5a2 2 0 0 1 4 0v7-9a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v8q0 8-7 8-4 0-9-9a2 2 0 0 1 3-2z',
add:'M4 12h16M12 4v16',
tune:'M2 12h3l2-6 3 14 4-17 3 13 2-4h3',
time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
play:'M6 4v16l13-8Z'
}
</script>
<template><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" :fill="name==='play'?'currentColor':'none'" aria-hidden="true"><path :d="paths[name]"/></svg></template>
