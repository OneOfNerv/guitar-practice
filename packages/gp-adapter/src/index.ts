import { importer, model } from '@coderline/alphatab/core'
import { PPQ, TempoMap, type Connection, type GuitarString, type Note, type PracticeScore, type Target } from '@guitar/core'

export const parserVersion = 'alphaTab 1.10.0 / gp5-8'
const pickingFingers=['P','I','M','A','C'] as const
const invalid = '曲谱数据不完整或损坏，请检查原文件。'
const limit = '曲谱过长，最多支持 5000 小节、100000 个事件。'

function orderOf(bars: model.MasterBar[]) {
  const order: number[] = []
  let open = -1
  for (const b of bars) {
    if (b.directions?.size || b.alternateEndings || (b.isRepeatStart && open >= 0)) return null
    if (b.isRepeatStart) open = b.index
    order.push(b.index)
    if (b.isRepeatEnd) {
      const from = Math.max(open, 0)
      if (open < 0 && order.length !== b.index+1) return null
      for (let pass=1; pass<b.repeatCount; pass++) {
        for (let i=from; i<=b.index; i++) {
          if (order.length >= 5000) throw Error(limit)
          order.push(i)
        }
      }
      open = -1
    }
    if (order.length > 5000) throw Error(limit)
  }
  return open < 0 ? order : null
}

function tempoChanges(bar:model.MasterBar){
  const changes=bar.tempoAutomations.filter(a=>a.value>0)
  // alphaTab 1.10 appends a copy of the GP5 header tempo after the beat
  // events. It must not overwrite an explicit change on the first beat.
  const first=changes[0],last=changes.at(-1)
  if(!bar.index && first && last && first!==last && first.ratioPosition===0 &&
    last.ratioPosition===0 && last.value===first.value)changes.pop()
  return changes.sort((a,b)=>a.ratioPosition-b.ratioPosition)
}

export function readGp5(bytes: Uint8Array) {
  if (bytes.length > 10*1024*1024) throw Error('文件超过 10 MiB，请选择较小的 GP5。')
  if (bytes[0] !== 24 || !/^FICHIER GUITAR PRO v5\.(00|10)$/.test(String.fromCharCode(...bytes.subarray(1,25))))
    throw Error('仅支持 Guitar Pro 5.00 / 5.10 文件，请检查文件内容。')
  let score: model.Score
  try { score = importer.ScoreLoader.loadScoreFromBytes(bytes) }
  catch { throw Error(invalid) }
  const bars = score.masterBars
  if (!bars.length || !score.tracks.length) throw Error(invalid)
  if (bars.length > 5000) throw Error(limit)
  const order = orderOf(bars)
  const first=bars[0]!
  const initialBpm=tempoChanges(first).filter(a=>a.ratioPosition===0).at(-1)?.value ?? score.tempo
  const meter=first.timeSignatureNumerator+'/'+first.timeSignatureDenominator
  const tracks = score.tracks.map((t,index)=>{
    const s = t.staves[0]!
    const reason = s.isPercussion ? '打击乐' : s.tuning.length !== 6 ? '需要六弦轨'
      : !s.bars.some(b=>b.voices.some(v=>v.beats.some(x=>x.notes.length))) ? '没有弦品音符' : ''
    return {index,name:t.name.trim() || '轨道 '+(index+1),reason,capo:s.capo,tuning:s.tuning}
  })
  return {
    info:{title:score.title.trim(), tracks, needsWritten:!order,initialBpm,meter},
    convert(index:number, id:string, written=false) {
      if (tracks[index]?.reason !== '') throw Error('请选择可用的六弦轨道。')
      if (!order && !written) throw Error('请确认按书写顺序预览。')
      return convert(score,index,id,order ?? bars.map(b=>b.index),!order)
    }
  }
}

// Some GP5 writers mark beats as empty even when they contain fretted notes.
function skipBeat(b:model.Beat) {
  return b.isEmpty && !b.notes.length
}

function duration(b:model.Beat, full:number) {
  if (b.isFullBarRest && !b.notes.length) return full
  const ratio = b.tupletNumerator > 0 ? b.tupletDenominator/b.tupletNumerator : 1
  return PPQ*4/b.duration * (2-2**(-b.dots)) * ratio
}

function convert(score:model.Score,index:number,id:string,order:number[],written:boolean):PracticeScore {
  const staff = score.tracks[index]!.staves[0]!
  const {tuning,capo} = staff
  if (capo<0 || capo>24 || tuning.some(n=>n<0 || n+capo>127)) throw Error(invalid)
  const notices = new Set<string>()
  if (written) notices.add('复杂反复或跳转未展开，按书写顺序预览。')
  let bpm = score.tempo
  if (!(bpm>0)) { bpm=80; notices.add('缺少速度，使用 80 BPM。') }
  const layout = score.masterBars.map(m=>{
    const num=m.timeSignatureNumerator, den=m.timeSignatureDenominator
    const full=PPQ*4*num/den
    if (!Number.isSafeInteger(full) || full<=0) throw Error(invalid)
    let length=full
    if (!m.index) {
      let used=0
      for (const track of score.tracks) for (const v of track.staves[0]!.bars[0]!.voices) {
        const ticks=v.beats.reduce((sum,b)=>sum+(skipBeat(b) || b.graceType ? 0 : duration(b,full)),0)
        used=Math.max(used,Math.round(ticks))
      }
      if (used>0 && used<full) { length=used; notices.add('首小节未满，按弱起处理。') }
    }
    if (m.tripletFeel) notices.add('摇摆节奏按谱面时值示范。')
    const initial=bpm
    const changes=tempoChanges(m)
    for (const a of changes) bpm=a.value
    return {num,den,full,length,initial,changes}
  })
  const tempos:PracticeScore['tempos']=[], bars:PracticeScore['bars']=[], targets:Target[]=[]
  function tempo(tick:number,value:number) {
    if (value<=0) return
    const last=tempos.at(-1)
    if (last?.tick===tick) last.bpm=value
    else if (last?.bpm!==value) tempos.push({tick,bpm:value})
  }
  // Some exporters put the H/P bit on every arrival instead of the departure.
  // Require independent terminal marks before inferring the head of a chain.
  let trailing=0
  for(const bar of staff.bars)for(const voice of bar.voices)for(const beat of voice.beats)
    for(const n of beat.notes)if(n.isHammerPullOrigin && !n.hammerPullDestination && !n.hammerPullOrigin &&
      beat.previousBeat?.notes.some(p=>p.string===n.string && p.fret!==n.fret))trailing++
  const held=new Map<number,{target:Target,note:Note,raw:model.Note}>()
  const marked:{target:Target,note:Note,raw:model.Note}[]=[]
  const occurrences=new Map<number,number>()
  let start=0, count=0
  for (const source of order) {
    const {num,den,full,length,initial,changes}=layout[source]!
    const end=start+length, sourceBar=source+1
    const pass=(occurrences.get(source)??0)+1
    occurrences.set(source,pass)
    bars.push({id:sourceBar+'-'+pass,start,end,num,den,sourceBar,pass})
    tempo(start,initial)
    for (const a of changes) {
      const offset=Math.round(a.ratioPosition*full)
      if (offset>=0 && offset<length) tempo(start+offset,a.value)
    }
    const groups=new Map<number,{beat:model.Beat,until:number}[]>()
    for (const v of staff.bars[source]!.voices) {
      let cursor=0
      for (const beat of v.beats) {
        if (skipBeat(beat)) continue
        if (++count>100000) throw Error(limit)
        if (beat.graceType) { notices.add('装饰音已略过。'); continue }
        const at=start+Math.round(cursor)
        cursor+=duration(beat,full)
        const until=start+Math.round(cursor)
        if (until>end || until<=at) throw Error('第 '+sourceBar+' 小节时值超出拍号。')
        if (!groups.has(at)) groups.set(at,[])
        groups.get(at)!.push({beat,until})
      }
    }
    if (!groups.size) groups.set(start,[])
    for (const [at,events] of [...groups].sort(([a],[b])=>a-b)) {
      const notes:Note[]=[], originals:model.Note[]=[]
      let until=at, continuation=false
      for (const {beat,until:stop} of events) {
        if (beat.chord?.name && !beat.notes.length) notices.add('仅标注和弦的节奏不推测音高。')
        for (const n of beat.notes) {
          const string=(7-n.string) as GuitarString
          const old=held.get(string)
          if (n.isTieDestination && old?.note.end===at && old.note.fret===n.fret) {
            old.note.end=stop
            old.target.end=Math.max(old.target.end,stop)
            continuation=true
            continue
          }
          const midi=tuning[string-1]!+capo+n.fret
          if (!Number.isInteger(midi) || midi<0 || midi>127 || n.fret<0 || n.fret>36) throw Error(invalid)
          const complex=beat.brushType || beat.tap || beat.slap || beat.pop || beat.hasWhammyBar ||
            beat.isTremolo || beat.vibrato || n.isTieDestination || n.hasBend || n.isPalmMute ||
            n.slideInType || (n.slideOutType && n.slideOutType!==model.SlideOutType.Legato && n.slideOutType!==model.SlideOutType.Shift) ||
            n.isHarmonic || n.isGhost || n.isDead || n.isTrill || n.vibrato || n.isLeftHandTapped
          if (complex) notices.add('其他复杂奏法简化为普通拨弦，死音静音。')
          const finger=Number(n.leftHandFinger)
          const pickingFinger=pickingFingers[Number(n.rightHandFinger)]
          const note:Note={string,fret:n.fret,midi,tieIn:false,end:stop,
            ...(pickingFinger && {pickingFinger}),
            ...(n.fret>0 && (finger===1 || finger===2 || finger===3 || finger===4) && {finger}),
            ...(complex && {technique:n.isDead?'dead':'effect'})}
          if(old && old.note.end===at && old.note.fret!==n.fret && !old.raw.isDead && !n.isDead && !n.isTieDestination){
            const prev=old.raw
            let kind:Connection['kind']|undefined, inferred=false
            if(prev.slideTarget===n && prev.slideOutType===model.SlideOutType.Legato)kind='slide'
            else if(prev.slideTarget===n && prev.slideOutType===model.SlideOutType.Shift)kind='shift'
            else if(prev.hammerPullDestination===n)kind=n.fret>prev.fret?'hammer':'pull'
            else if(n.isHammerPullOrigin && !n.hammerPullOrigin && (!n.hammerPullDestination || trailing>=2)
              && n.beat.previousBeat===prev.beat && !prev.slideOutType && !prev.isTieDestination){
              kind=n.fret>prev.fret?'hammer':'pull'
              inferred=true
              notices.add('部分击勾弦标记位于落音，已按同弦相邻品位推断，谱面虚线表示推断。')
            }
            if(kind)old.note.outgoing=note.incoming={kind,from:prev.fret,to:n.fret,start:old.target.start,end:at,...(inferred && {inferred})}
          }
          notes.push(note)
          originals.push(n)
          until=Math.max(until,stop)
        }
      }
      const overlap=continuation || [...held.values()].some(h=>h.note.end!>at)
      if (!notes.length && overlap) continue
      if (!notes.length) until=events.length ? Math.min(...events.map(e=>e.until)) : end
      const grade=!notes.length?'rest':notes.length===1 && !overlap && !notes[0]!.technique ? 'single':'display'
      if (grade==='display' && (notes.length>1 || overlap)) notices.add('和弦及重叠声部仅供示范。')
      const target:Target={id:id+'-'+targets.length,sourceBar,start:at,end:until,notes,grade}
      const stroke=events.find(e=>e.beat.notes.length && (e.beat.brushType || e.beat.pickStroke))?.beat
      if(stroke)target.direction=stroke.brushType
        ? (stroke.brushType===model.BrushType.BrushUp || stroke.brushType===model.BrushType.ArpeggioUp?'up':'down')
        : (stroke.pickStroke===model.PickStroke.Up?'up':'down')
      const chord=events.find(e=>e.beat.notes.length && e.beat.chord?.name.trim())?.beat.chord
        ?? events.find(e=>e.beat.chord?.name.trim())?.beat.chord
      if(chord){
        target.chordLabel=chord.name.trim()
        // GP5 diagrams run from the lowest string to the highest.
        if(chord.strings.length===6 && chord.strings.every(f=>Number.isInteger(f) && f>=-1 && f<=36))
          target.chordFrets=chord.strings.slice().reverse()
      }
      targets.push(target)
      if (targets.length>100000) throw Error(limit)
      notes.forEach((note,i)=>{
        const raw=originals[i]!
        const entry={note,target,raw}
        held.set(note.string,entry)
        if(raw.isHammerPullOrigin || raw.slideOutType)marked.push(entry)
      })
    }
    start=end
  }
  for(const {note,target,raw} of marked){
    if(!note.outgoing && (raw.slideOutType || !note.incoming) && !note.technique){
      note.technique='effect'
      target.grade='display'
      notices.add('未能配对的奏法仅显示弦品，不参与单音评分。')
    }
  }
  new TempoMap(tempos)
  return {schema:1,id,trackId:String(index),capo,tuning:[...tuning],tempos,bars,targets,warnings:[...notices]}
}
