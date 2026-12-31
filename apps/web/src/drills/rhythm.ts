import type {Drill} from './types'
import type {Step} from '../exercise'

// Each cell is a pick or an explicit damping action. Group cells by quarter note.
function rhythm(title:string,level:Drill['level'],bpm:number,pattern:string,goal:string,guide:string,check:string):Drill {
  const beats=pattern.split(' ')
  const division=beats[0]!.length
  if((division!==1 && division!==2 && division!==4) || beats.length%4 || beats.some(b=>b.length!==division||!/^[xX-]+$/.test(b)))
    throw Error('节奏格式错误 '+title)
  const steps=beats.join('').split('').map((cell,i):Step=>{
    const accent=cell==='X', rest=cell==='-'
    const direction=i%2 && division>1?'↑':'↓'
    return {name:'',grip:[],accent,strokes:rest?[]:[{string:3,fret:0}],
      cue:rest?'止音':direction+(accent?' 重拨':' 轻拨')}
  })
  return {title,level,bpm,group:'节奏训练',steps,division,goal,guide,check}
}
export const rhythms=[
  rhythm('强弱拍练习','入门',72,'X x x x X x x x','每小节只突出第一拍','只弹三弦空弦。四拍都下拨，第一拍加深触弦，其余三拍轻拨。','关掉节拍器回听，能听出每小节的起点。'),
  rhythm('二四拍重音','入门',68,'x X x X x X x X','把重音移到第 2、4 拍','保持四次下拨等距，不跟着节拍器第一拍加重。','连续四小节，重音没有回到第一拍。'),
  rhythm('隔拍止音','入门',64,'X - x - X - x -','弹一拍，停一拍','一、三拍拨弦，二、四拍用右手指腹轻触三弦制音。','休止时只听见节拍器，下一次起音准时。'),
  rhythm('八分均分','入门',60,'Xx xx Xx xx Xx xx Xx xx','一拍内均匀下拨和上拨','数 1 & 2 & 3 & 4 &。数字下拨，& 上拨，不随手腕回程加速。','每两次拨弦之间的间隔相等。'),
  rhythm('纯反拍','进阶',60,'-X -X -X -X -X -X -X -X','每次都弹在两次点击正中间','正拍下行时制音，手腕回程上拨出声。先数出 & 再弹。','每次起音都避开点击声，休止时没有余音。'),
  rhythm('前半拍短音','进阶',72,'X- x- X- x- X- x- X- x-','把每个音截短到半拍','点击时下拨，& 时贴弦止音，手腕继续回程。','四个短音长度一致，没有拖到下一拍。'),
  rhythm('密疏交替','进阶',68,'Xx x- Xx x- X- xx X- xx','在连续八分和半拍留白间切换','每拍手腕都下一上。第一小节偶数拍回程制音，第二小节换到奇数拍。','换小节不减速，每小节恰好六次起音。'),
  rhythm('弱起接正拍','进阶',64,'-- -- -- -x Xx xx xx xx','数三拍半后在第四拍后半进入','前三拍保持空摆，4 的 & 上拨，紧接第一拍下拨重音。','循环回到静默小节后仍能准确弱起。'),
  rhythm('八分切分重音','进阶',64,'xX xX xx Xx xX xx xX Xx','连续拨弦时移动重音','所有八分都拨响，第一小节重在 1&、2& 和 4，第二小节改为 1&、3& 和 4。','重音前后没有多出空隙，正拍依然稳定。'),
  rhythm('三三二分组','挑战',64,'Xx xX xx Xx Xx xX xx Xx','用重音把八格分为 3 + 3 + 2','嘴里数一二三、一二三、一二；重音落在 1、2& 和 4。','每小节三次重音，下一组准时落回第一拍。'),
  rhythm('十六分均分','挑战',48,'Xxxx Xxxx Xxxx Xxxx Xxxx Xxxx Xxxx Xxxx','一拍四次交替拨弦','数 1 e & a，每拍下上下上，第一格加重，缩小拨片行程。','一小节十六次起音，四次重音与点击重合。'),
  rhythm('十六分缺口','挑战',48,'X-xx X-xx Xxx- Xxx- Xx-x Xx-x -xxx -xxx','控制一拍内不同位置的休止','每拍保持四次摆动。依次在 e、a、& 和数字处止音，每种练两拍。','每拍只响三次，休止位置改变时不抢拍。')
]
