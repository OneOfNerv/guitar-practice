import type { Finger, GuitarString } from '@guitar/core'
import { chords } from '../exercise'

// Each tuple lists the string, fret and fretting finger.
function shape<Name extends string>(name:Name,bass:GuitarString,...stops:[GuitarString,number,Finger][]){
  return { name,bass,grip:stops.map(([string,fret,finger])=>({string,fret,finger})) }
}

export const dictionary=[
  ...chords,
  shape('D',4,[3,2,1],[2,3,3],[1,2,2]),
  shape('Dm',4,[3,2,2],[2,3,3],[1,1,1]),
  shape('E',6,[5,2,2],[4,2,3],[3,1,1]),
  shape('Em',6,[5,2,2],[4,2,3]),
  shape('A',5,[4,2,1],[3,2,2],[2,2,3]),
  shape('G',6,[6,3,2],[5,2,1],[1,3,3]),
  shape('A7',5,[4,2,1],[2,2,2]),
  shape('D7',4,[3,2,2],[2,1,1],[1,2,3]),
  shape('E7',6,[5,2,2],[3,1,1]),
  shape('Am7',5,[4,2,2],[2,1,1]),
  shape('Cmaj7',5,[5,3,3],[4,2,2]),
  shape('Em7',6,[5,2,2])
]

export type ChordName=typeof dictionary[number]['name']
export const voicings=Object.fromEntries(dictionary.map(chord=>[chord.name,chord])) as
  Record<ChordName,typeof dictionary[number]>
