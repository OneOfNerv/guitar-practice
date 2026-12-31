import type { Finger, GuitarString } from '@guitar/core'
import type { Step, Stop } from '../exercise'
import type { Drill } from './types'

type Fret = 0 | Finger
const fingers = ['空弦', '食指', '中指', '无名指', '小指'] as const
const tuning = ['', 'E4', 'B3', 'G3', 'D3', 'A2', 'E2'] as const
const right = ['', '无名指', '中指', '食指', '拇指', '拇指', '拇指'] as const

function note(string:GuitarString, fret:Fret, cue:string, held:Stop[]=[]):Step {
  const grip = fret ? [...held, {string, fret, finger:fret}] : held
  return {name:'', strokes:[{string,fret}], grip, cue}
}
function open(strings:GuitarString[], cue:(s:GuitarString,i:number)=>string=s=>right[s]) {
  return strings.map((s,i)=>note(s,0,cue(s,i)))
}
function position(strings:GuitarString[], frets:Fret[]) {
  return strings.flatMap(s=>frets.map(f=>note(s,f,fingers[f])))
}
function alternate(steps:Step[], upFirst=false) {
  return steps.map((step,i)=>({...step,cue:(i%2===0)!==upFirst?'↓ 下拨':'↑ 上拨'}))
}

const basic='基础训练'
const skills='技巧训练'
export const foundations:Drill[]=[
  {
    group:basic, title:'标准弦序', level:'入门', bpm:56,
    goal:'把六根空弦的弦号和标准音高对应起来。',
    guide:'从最粗的六弦开始，每弦弹两次。第一拍读弦号，第二拍读音名。需要调音时先打开工具箱的调音器。',
    check:'不看提示能按 E、A、D、G、B、E 顺序弹出，并分清高低两个 E。',
    steps:open([6,6,5,5,4,4,3,3,2,2,1,1],(s,i)=>i%2?tuning[s]:s+' 弦')
  },
  {
    group:basic, title:'反向识弦', level:'入门', bpm:60,
    goal:'从最细的一弦向低音弦移动，再按指定弦号跳回。',
    guide:'前六拍逐弦下行。后六拍按 4、2、6、3、5、1 找弦，落指前想好下一根弦的位置。',
    check:'连续两轮弦号正确，跳弦时没有顺手多弹一根弦。',
    steps:open([1,2,3,4,5,6,4,2,6,3,5,1],s=>s+'弦 '+tuning[s])
  },
  {
    group:basic, title:'拇指找低音', level:'入门', bpm:64,
    goal:'用右手拇指独立定位六、五、四弦。',
    guide:'手掌保持放松，只移动拇指。先往返相邻低音弦，再从六弦直接跳到四弦。',
    check:'每个音只有一次清晰的起音，越过五弦时不刮响它。',
    steps:open([6,5,4,5,6,4,6,4,5,4,5,6],s=>'拇指 '+s+'弦')
  },
  {
    group:basic, title:'高音三指分工', level:'入门', bpm:56,
    goal:'让食指、中指、无名指分别负责三、二、一弦。',
    guide:'右手三指先悬在各自的弦上。第一小节从三弦开始，第二小节反向，最后跳过二弦再回到它。',
    check:'无名指拨一弦时，食指和中指没有跟着离开各自的位置。',
    steps:open([3,2,1,2,1,2,3,2,3,1,2,1])
  },
  {
    group:basic, title:'食指按放', level:'入门', bpm:52,
    goal:'在同一根弦上交替弹空弦和一品，听清半音差。',
    guide:'左手食指靠近第一根品丝按下，指尖避开品丝。下一拍垂直抬起，空弦也要重新拨响。',
    check:'一品不打品，松开时没有勾弦杂音。三根弦各做两次按放。',
    steps:position([1,2,3],[0,1,0,1])
  },
  {
    group:basic, title:'四指落点', level:'进阶', bpm:48,
    goal:'在第一把位找到每根手指对应的品位。',
    guide:'只弹三弦。每两拍换一根手指，从空弦到指定品位，食指按一品，小指按四品。后半程反向练习。',
    check:'听到八组清楚的高低变化，小指按四品时手腕依然放松。',
    steps:position([3],[0,1,0,2,0,3,0,4,0,4,0,3,0,2,0,1])
  },
  {
    group:basic, title:'邻弦清音', level:'进阶', bpm:56,
    goal:'检查按弦手指是否误碰旁边的空弦。',
    guide:'前两小节保持二弦一品，轮流弹二弦和两侧空弦。后两小节换成三弦二品，保持指尖立起。',
    check:'按住的音和两侧空弦都能正常发声，换弦时按弦手指没有抬起。',
    steps:([2,3] as const).flatMap(string=>{
      const fret=string===2?1:2
      const held={string,fret,finger:fret} as const
      return [string-1,string+1].flatMap(s=>[
        note(string,fret,'按住'),note(s as GuitarString,0,'听邻弦',[held]),
        note(string,fret,'保持'),note(s as GuitarString,0,'听邻弦',[held])
      ])
    })
  },
  {
    group:basic, title:'同品换弦', level:'进阶', bpm:56,
    goal:'把同一根左手手指移到相邻弦的相同品位。',
    guide:'先用中指在四至一弦的二品间往返，再用无名指走三品。每次轻抬再落下，避免拖过琴弦。',
    check:'两遍都在同一品内移动，返回时没有按到邻品。',
    steps:([2,3] as const).flatMap(f=>position([4,3,2,1,2,3,4,3],[f]))
  },
  {
    group:basic, title:'四指分解拨弦', level:'进阶', bpm:60,
    goal:'把低音拇指和高音三指接成连续的四音单元。',
    guide:'右手依次用拇指、食指、中指、无名指。每小节第一拍拇指换低音弦，另外三指保持三、二、一弦分工。',
    check:'低音按六、五、四、五弦轮换，每个小节的一弦都能按时响起。',
    steps:open([6,3,2,1,5,3,2,1,4,3,2,1,5,3,2,1])
  },
  {
    group:basic, title:'双手同步落点', level:'挑战', bpm:52, division:2,
    goal:'让左手换指和右手拨弦在同一时刻完成。',
    guide:'每拍弹两音，右手食指、中指轮流拨弦。左手按一至四品后下行，换弦时仍保持每拍两音。',
    check:'连续三轮没有提前拨出的空弦音，换弦前后时值相同。',
    steps:position([3,2,1,2],[1,2,3,4,4,3,2,1]).map((s,i)=>({...s,cue:i%2?'右中指':'右食指'}))
  },
  {
    group:skills, title:'单弦交替拨', level:'入门', bpm:60, division:2,
    goal:'以稳定的下拨、上拨交替弹八分音符。',
    guide:'拨片只露出一点尖端。第一小节只弹三弦，第二小节只弹二弦。拍点向下，半拍向上。',
    check:'两种方向音量接近，换弦后的第一音仍是下拨。',
    steps:alternate(position([3,2],[0,0,0,0,0,0,0,0]))
  },
  {
    group:skills, title:'无名指与小指', level:'入门', bpm:52,
    goal:'单独训练左手三、四指交替落下和抬起。',
    guide:'每根弦先用无名指弹三品，再换小指弹四品。第二小节倒过来，小指先落。每个音都重新拨弦。',
    check:'四品与三品一样清楚，换到小指起拍时手型不散。',
    steps:position([2,3],[3,4,3,4,4,3,4,3])
  },
  {
    group:skills, title:'食指固定换指', level:'进阶', bpm:56, division:2,
    goal:'保持食指按弦，其余三指单独落下和抬起。',
    guide:'食指按住二弦一品。右手每隔一音回到二弦，左手中指、无名指和小指先练三弦，再练一弦。',
    check:'每次回到二弦都听到同一个 C，其他手指移动时食指未松开。',
    steps:([3,1] as const).flatMap(s=>([2,3,4,3] as const).flatMap(f=>[
      note(2,1,'食指固定'),note(s,f,fingers[f],[{string:2,fret:1,finger:1}])
    ]))
  },
  {
    group:skills, title:'交叉指序', level:'进阶', bpm:48, division:2,
    goal:'打破顺序落指的惯性，练习一三二四和四二三一。',
    guide:'一指一品，第一组先用食指跳到无名指，回到中指再落小指。第二组逆向返回，完成后换弦。',
    check:'每根弦都完整弹出两组镜像指序，没有把中间两音弹成顺序上行。',
    steps:position([4,3,2,1],[1,3,2,4,4,2,3,1])
  },
  {
    group:skills, title:'两弦内外交替拨', level:'进阶', bpm:56, division:2,
    goal:'比较拨片在两根弦外侧和内侧换向的手感。',
    guide:'前八音从三弦下拨到二弦上拨。后八音改为二弦下拨、三弦上拨，拨片在两弦之间换向。',
    check:'两组速度相同，切换时二弦连续两音分别用上拨和下拨。',
    steps:alternate(open([3,2,3,2,3,2,3,2,2,3,2,3,2,3,2,3]))
  },
  {
    group:skills, title:'隔弦跳拨', level:'进阶', bpm:52, division:2,
    goal:'准确越过中间一根弦，并在目标弦上换向。',
    guide:'每拍先向下弹较粗的弦，再向上弹较细的弦。每两拍移动一组，从六、四弦一路移到三、一弦。',
    check:'只听到每组的两个目标音，中间一根弦没有擦响。',
    steps:alternate(open([6,4,6,4,5,3,5,3,4,2,4,2,3,1,3,1]))
  },
  {
    group:skills, title:'上拨起拍', level:'进阶', bpm:60, division:2,
    goal:'反转惯用拨向，在正拍上拨，后半拍下拨。',
    guide:'先在同一根弦上弹空弦和二品，再移动到相邻细弦。回程从二品返回空弦，继续上拨起拍。',
    check:'八次正拍全部上拨，回程没有无意识地换成下拨。',
    steps:alternate([...position([4,3,2,1],[0,2]),...position([1,2,3,4],[2,0])],true)
  },
  {
    group:skills, title:'拇指与高音轮换', level:'挑战', bpm:56, division:2,
    goal:'低音稳定交替时，让高音手指独立改变顺序。',
    guide:'每拍拇指在六、四弦间交替。后半拍先按三、二、一、二弦走，下一小节换成一、二、三、二弦。后半段低音改为五、四弦。',
    check:'高音反向、低音换组时，拇指都能守住四个正拍。',
    steps:([6,5] as const).flatMap(bass=>open([
      bass,3,4,2,bass,1,4,2,bass,1,4,2,bass,3,4,2
    ]))
  },
  {
    group:skills, title:'每弦三音换向', level:'挑战', bpm:48, division:2,
    goal:'跨弦时保持连续交替拨弦，适应奇数个音后的换向。',
    guide:'每根弦弹一、二、四品，四弦走到一弦后反向按四、二、一品返回。每弦第一音依次用下拨、上拨。',
    check:'全程二十四音连续交替，三音分组不改变每拍两音的速度。',
    steps:alternate([...position([4,3,2,1],[1,2,4]),...position([1,2,3,4],[4,2,1])])
  },
  {
    group:skills, title:'十六分单双弦', level:'挑战', bpm:40, division:4,
    goal:'从一拍四音的同弦交替拨过渡到两弦切换。',
    guide:'每拍数四格，下、上、下、上。第一小节每拍换弦，第二小节每两音换弦。先分小节慢练，再连起来。',
    check:'两个小节各有十六个均匀的起音，增加换弦次数后仍能对齐下一拍。',
    steps:alternate([
      ...position([3,2,3,2],[0,1,2,3]),
      ...position([3,2,3,2,3,2,3,2],[0,2])
    ])
  },
]
