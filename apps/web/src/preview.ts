import { defineStore } from 'pinia'

export const strings = [
  { id: 1, name: 'E4' }, { id: 2, name: 'B3' }, { id: 3, name: 'G3' },
  { id: 4, name: 'D3' }, { id: 5, name: 'A2' }, { id: 6, name: 'E2' },
] as const

export const usePracticeSettings = defineStore('practiceSettings', {
  state: () => ({ labels: true, mirror: false, muted: false, xTab: false, rightHand:true }),
})
