import {patternSteps, type Step} from '../exercise'
import type {Drill} from './types'

// First position, in chromatic order from E2. Prefer the open string at each crossing.
const positions = [
  '60','61','62','63','64','50','51','52','53','54',
  '40','41','42','43','44','30','31','32','33','20',
  '21','22','23','24','10','11','12','13','14'
]
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const degrees = ['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7']
const major = [0,2,4,5,7,9,11]
const minor = [0,2,3,5,7,8,10]
const pentatonic = [0,2,4,7,9]
const minorPentatonic = [0,3,5,7,10]

// Numbers index the chosen scale, not frets. E.g. 6 is the upper tonic
// of a pentatonic scale. The cue always gives the interval against the tonic.
function line(root:number, scale:number[], sequence:string):Step[]{
  const offsets=sequence.trim().split(/\s+/).map(token=>{
    const index=Number(token)-1
    return scale[index%scale.length]!+12*Math.floor(index/scale.length)
  })
  const steps=patternSteps(offsets.map(n=>positions[root+n-40]).join(' '))
  if(steps.length!==offsets.length) throw Error('音阶超出第一把位或小节不完整')
  return steps.map((step,i)=>{
    const n=offsets[i]!
    const midi=root+n
    const name=n%12===6 && root===40?'B♭':names[midi%12]
    return {...step,cue:degrees[n%12]+' · '+name+(Math.floor(midi/12)-1)}
  })
}

export const scaleDrills:Drill[]=[
  {
    title:'C大调音阶',group:'音阶训练',level:'入门',bpm:80,
    goal:'从五弦三品的 C 开始，按顺序弹出一个八度。',
    guide:'每拍一音，边弹边唱音名。换到四弦、三弦和二弦前，先看下一音的弦号。',
    check:'连续三轮不漏音，能说出两个半音位置 E–F 和 B–C。',
    steps:line(48,major,'1 2 3 4 5 6 7 8')
  },
  {
    title:'C 大调下行',group:'音阶训练',level:'入门',bpm:64,
    goal:'从二弦一品向低音区回走，练习空弦后的落指。',
    guide:'C 回到空弦 B 时，提前准备三弦二品的 A。经过空弦 G 时准备四弦三品。',
    check:'不看提示也能倒唱八个音，三次换弦都不拖拍。',
    steps:line(48,major,'8 7 6 5 4 3 2 1')
  },
  {
    title:'G 大调导音',group:'音阶训练',level:'入门',bpm:60,
    goal:'听出 F♯ 向上解决到 G 的半音距离。',
    guide:'先从六弦三品上行，再反复弹四弦四品与三弦空弦。小指靠近品丝，换弦后放松。',
    check:'每次 F♯ 都在四弦四品，最后两小节的 G 清楚且准时。',
    steps:line(43,major,'1 2 3 4 5 6 7 8 7 8 7 8 5 6 7 8')
  },
  {
    title:'A 自然小调',group:'音阶训练',level:'入门',bpm:64,
    goal:'在与 C 大调相同的音集合里，建立以 A 为主音的听感。',
    guide:'从五弦空弦出发。高音 A 连弹两拍，再沿原路返回，注意 C、F、G 分别是降三级、降六级、降七级。',
    check:'上行与下行各八拍，能在不看谱时落回五弦空弦。',
    steps:line(45,minor,'1 2 3 4 5 6 7 8 8 7 6 5 4 3 2 1')
  },
  {
    title:'C 大调五声',group:'音阶训练',level:'入门',bpm:68,
    goal:'用 C、D、E、G、A 五个音练习跳过四级和七级。',
    guide:'先走到高音 C 再退回。留意 E 到 G、A 到 C 都跨三个半音，最后一小节用 G、E、D 回到 C。',
    check:'能独立弹完四小节，整轮没有 F 或 B。',
    steps:line(48,pentatonic,'1 2 3 4 5 6 5 4 3 2 1 2 4 3 2 1')
  },
  {
    title:'A 小调五声回转',group:'音阶训练',level:'进阶',bpm:56,division:2,
    goal:'让 A、C、D、E、G 的小调五声指型在相邻弦间连续移动。',
    guide:'每拍两音，按四音一组练习。每组上行三音再退一音，第二小节转为下行，最后落在低音 A。',
    check:'四组都能准确转向，A 到 C 和 E 到 G 的跳进不抢拍。',
    steps:line(45,minorPentatonic,'1 2 3 2 3 4 5 4 6 5 4 3 4 3 2 1')
  },
  {
    title:'D 大调双升号',group:'音阶训练',level:'进阶',bpm:72,
    goal:'把 D 大调拆成两个四音组，定位 F♯ 与 C♯。',
    guide:'先练 D、E、F♯、G 往返，再练 A、B、C♯、D 往返。两个四音组最后一步都是半音。',
    check:'F♯ 在四弦四品，C♯ 在二弦二品。两个方向都能直接落指。',
    steps:line(50,major,'1 2 3 4 4 3 2 1 5 6 7 8 8 7 6 5')
  },
  {
    title:'C 大调三度',group:'音阶训练',level:'进阶',bpm:56,division:2,
    goal:'依次从每个音级起跳三度，辨别大三度和小三度。',
    guide:'每拍一对，先唱 C–E、D–F、E–G，再继续向上。最后一对由高音 C 跳到一弦空弦 E。',
    check:'每拍首音连起来正好是一条 C 大调上行音阶，第二音没有停顿。',
    steps:line(48,major,'1 3 2 4 3 5 4 6 5 7 6 8 7 9 8 10')
  },
  {
    title:'G 大调主音支点',group:'音阶训练',level:'进阶',bpm:52,division:2,
    goal:'用固定低音 G 对照二度到八度的音程距离。',
    guide:'每拍先弹六弦三品，再弹逐级升高的第二音。弹五弦三品的 C 时，无名指移到相邻弦再回到六弦。',
    check:'低音 G 音量一致，最后两拍能在六弦和三弦间直接往返。',
    steps:line(43,major,'1 2 1 3 1 4 1 5 1 6 1 7 1 8 1 8')
  },
  {
    title:'A 和声小调',group:'音阶训练',level:'进阶',bpm:60,
    goal:'分辨自然小调中的 G 与和声小调中的 G♯。',
    guide:'第一小节弹 E、F、G、A。随后把 G 换成三弦一品的 G♯，留意 F 到 G♯ 的增二度。',
    check:'能分辨两种七级音，在后面三小节只使用升高后的 G♯。',
    steps:[
      ...line(45,minor,'5 6 7 8'),
      ...line(45,[0,2,3,5,7,8,11],'5 6 7 8 8 7 6 5 5 6 7 8')
    ]
  },
  {
    title:'E 小调双八度',group:'音阶训练',level:'进阶',bpm:60,division:2,
    goal:'连接六弦空弦到一弦空弦的两个自然小调八度。',
    guide:'每拍两音。上行和下行都把中间的 E 弹两次，分开两个八度。两处 F♯ 分别在六弦二品和四弦四品。',
    check:'第一、二、三、四小节末音依次为 E3、E4、E3、E2。',
    steps:line(40,minor,'1 2 3 4 5 6 7 8 8 9 10 11 12 13 14 15 15 14 13 12 11 10 9 8 8 7 6 5 4 3 2 1')
  },
  {
    title:'C 大调四音模进',group:'音阶训练',level:'挑战',bpm:64,division:2,
    goal:'保持四音上行的形状，把起音逐级抬高。',
    guide:'每两拍换一组，先弹 C、D、E、F，再从 D 开始。每组末音回落三度进入下一组。',
    check:'八组的首音连起来是完整的 C 大调，最后在一弦一品 F 收尾。',
    steps:line(48,major,'1 2 3 4 2 3 4 5 3 4 5 6 4 5 6 7 5 6 7 8 6 7 8 9 7 8 9 10 8 9 10 11')
  },
  {
    title:'A 小调下行三度',group:'音阶训练',level:'挑战',bpm:68,division:2,
    goal:'将三度音程倒过来弹，训练跨弦后准确回到下一个起音。',
    guide:'从二弦一品 C 开始，每拍向下跳三度。下一拍回升一级，从 B 接着往下走。',
    check:'八对音的第二音从 A3 逐级降到 A2，最后一对是 C–A。',
    steps:line(45,minor,'10 8 9 7 8 6 7 5 6 4 5 3 4 2 3 1')
  },
  {
    title:'E 布鲁斯蓝音',group:'音阶训练',level:'挑战',bpm:56,division:2,
    goal:'在 E 小调五声中加入降五级 B♭，听清 A、B♭、B 的连接。',
    guide:'先在五弦用空弦、一品、二品练半音连接，再把同一组音移高八度到三弦二品、三品和二弦空弦。',
    check:'两次上行和回落都听得到独立的 B♭，换弦时保持每拍两音。',
    steps:line(40,[0,3,5,6,7,10],'1 2 3 4 5 4 3 2 7 8 9 10 11 10 9 8')
  }
]
