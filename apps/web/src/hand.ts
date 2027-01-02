import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshPhongMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three'
import type { Pose } from './pose'
import { fretRig, pickRig, type Digit, type PickTip, type Rig } from './handRig'

const tau=2*Math.PI
const skin=new Color('#eab789'), joint=new Color('#cb845f'), bed=new Color('#f6d3b0')
const edge=new Color('#ffead1'), fold=new Color('#834733')
const sides=32
const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z)

// Fixed topology. Each row is a cross-section, ordered along the bone.
// The shared seam vertices keep the lighting continuous around the finger.
function surface(group:Group,material:MeshPhongMaterial,rows:number,loop=true){
  const cols=loop?sides:sides+1
  const position=new BufferAttribute(new Float32Array(rows*cols*3),3)
  const color=new BufferAttribute(new Float32Array(rows*cols*3),3)
  const geometry=new BufferGeometry()
  const index:number[]=[]
  for(let i=0;i<rows-1;i++)for(let j=0;j<sides;j++){
    const a=i*cols+j,b=i*cols+(j+1)%cols
    index.push(a,a+cols,b,b,a+cols,b+cols)
  }
  geometry.setIndex(index)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const mesh=new Mesh(geometry,material)
  mesh.frustumCulled=false
  group.add(mesh)
  return {
    set(row:number,col:number,p:Vector3,tint:Color){
      const i=row*cols+col
      position.setXYZ(i,p.x,p.y,p.z)
      color.setXYZ(i,tint.r,tint.g,tint.b)
    },
    geometry,
    update(){
      position.needsUpdate=color.needsUpdate=true
      geometry.computeVertexNormals()
    },
    dispose:()=>geometry.dispose()
  }
}

// Bone coordinate, half-width, dorsal height, contrast, crease strength.
// A flatter shaft separates the wider joint heads. Only the short zones
// either side of a joint rotate with both adjacent bones.
const sections=[
  [-1,.42,.48,0],[-.8,.8,.9,0],[-.6,1,.95,0],[-.4,1,1,0],[-.22,1,1,.08],
  [-.1,1.12,1.07,.22],[0,1.13,1.07,.36],[.09,1.11,1.03,.23],[.18,1.08,1,.1],
  [.29,1,.94,.06],[.43,.952,.891,.02],[.65,.90,.84,0],[.80,.91,.85,.15],
  [.90,.95,.88,.38],[.94,.98,.90,.52,.69],[.97,.992,.95,.47],
  [1,1,.96,.42],[1.045,.99,.935,.52,.67],[1.09,.974,.92,.4],[1.19,.90,.866,.21],
  [1.40,.827,.80,0],[1.68,.788,.755,.04],[1.83,.8,.75,.26],[1.91,.84,.76,.39,.54],
  [1.98,.86,.80,.43],[2.045,.857,.79,.42,.56],[2.13,.827,.75,.4],
  [2.25,.785,.707,.23],[2.45,.76,.67,.17],[2.70,.764,.65,.26],
  [2.91,.779,.65,.4],[3,.774,.64,.42],[3.12,.73,.592,.43],
  [3.22,.619,.497,.44],[3.30,.47,.35,.42],[3.35,.26,.20,.38],[3.37,.001,.001,.35]
] as const
const nailRows=[0,.035,.1,.23,.48,.70,.84,.87,.94,1]
const clamp=(n:number)=>Math.min(1,Math.max(0,n))

function makeFinger(group:Group,material:MeshPhongMaterial,polish:MeshPhongMaterial){
  const body=surface(group,material,sections.length)
  const nail=surface(group,polish,nailRows.length,false)
  const centre=vec(),direction=vec(),axis=vec(),back=vec(),p=vec(),tint=new Color()
  return {
    geometry:body.geometry,
    draw({joints,radius,twist}:Digit,base:ReturnType<typeof palmShape>,index:number){
      const bones=joints.slice(1).map((j,i)=>j.clone().sub(joints[i]!).normalize())
      const across=vec().subVectors(joints[3],joints[0])
      across.set(across.y,-across.x,0).normalize()
      const frame=(u:number)=>{
        const i=Math.max(0,Math.min(2,Math.floor(u)))
        centre.lerpVectors(joints[i]!,joints[i+1]!,u-i)
        direction.copy(bones[i]!)
        const hinge=Math.round(u)
        if(hinge>0 && hinge<3 && Math.abs(u-hinge)<.22){
          const mix=(u-hinge+.22)/.44
          direction.lerpVectors(bones[hinge-1]!,bones[hinge]!,mix).normalize()
          // Round the inside of the bend without bowing the shaft.
          const inset=.22*mix*(1-mix)
          centre.addScaledVector(bones[hinge-1]!,-inset*joints[hinge]!.distanceTo(joints[hinge-1]!))
            .addScaledVector(bones[hinge]!,inset*joints[hinge]!.distanceTo(joints[hinge+1]!))
        }
        axis.copy(across).addScaledVector(direction,-across.dot(direction)).normalize()
          .applyAxisAngle(direction,twist)
        back.crossVectors(axis,direction)
      }
      sections.forEach(([u,w,h,contrast,crease],row)=>{
        frame(Math.max(u,-.23))
        for(let k=0;k<sides;k++){
          const theta=k*tau/sides, x=Math.cos(theta),z=Math.sin(theta)
          const dorsal=Math.max(0,z)
          const line=(crease??0)*dorsal**3*(.87+.13*Math.cos(x*13))
          const rounding=1+.12*x*x*z*z
          p.copy(centre).addScaledVector(axis,radius*w*x*rounding)
            .addScaledVector(back,radius*(h*z*rounding-.066*line-(u>2?.105*(1-dorsal):0)))
          tint.copy(skin).lerp(joint,contrast).lerp(fold,Math.min(1,line*1.35))
            .multiplyScalar(1-.25*x*x-.18*Math.max(0,-z))
          if(row<=9 && index<4)base(p,tint,row,index,k)
          if(index===4 && row<9){
            const scale=clamp((row+1)/6)
            p.lerpVectors(joints[0],p,scale)
          }
          body.set(row,k,p,tint)
        }
      })
      body.update()
      // A curved nail plate with rounded corners, a cuticle and a thin free edge.
      frame(2.6)
      nailRows.forEach((t,row)=>{
        for(let k=0;k<=sides;k++){
          const s=1-2*k/sides
          const u=.32+.83*t+.11*s*s*(1-2*t)
          const width=.57*(1-.30*Math.exp(-t*24)-.19*Math.exp((t-1)*26))
          const bevel=clamp(Math.min(t,1-t,1-Math.abs(s))*14)
          const z=.742-.065*u-.181*s*s+.038*bevel
          p.lerpVectors(joints[2],joints[3],u).addScaledVector(axis,radius*s*width)
            .addScaledVector(back,radius*z)
          tint.copy(bed).lerp(edge,t>=.87?.87:.26)
            .lerp(fold,(1-bevel)*.55)
          nail.set(row,k,p,tint)
        }
      })
      nail.update()
    },
    dispose(){body.dispose();nail.dispose()}
  }
}

// Each of the four finger meshes grows from one quarter of the palm.
// Their edges meet at the same coordinates up to the interdigital webs.
function palmShape({fingers,palm,depth}:Rig){
  const roots=fingers.slice(0,4).map(f=>f.joints[0])
  const mid=vec().lerpVectors(roots[0]!,roots[3]!,.5)
  const width=vec().subVectors(roots[3]!,roots[0]!)
  const half=width.length()/2+fingers[0]!.radius
  width.normalize()
  const forward=vec().subVectors(mid,palm[3]!).normalize()
  const curve=[...palm,vec().lerpVectors(palm[3]!,mid,.43),vec().lerpVectors(palm[3]!,mid,.75),
    mid,mid.clone().addScaledVector(forward,depth*.34),
    mid.clone().addScaledVector(forward,depth*.65),mid.clone().addScaledVector(forward,depth*.9)]
  const normals=curve.map((_,i)=>vec().crossVectors(width,
    vec().subVectors(curve[Math.min(9,i+1)]!,curve[Math.max(0,i-1)]!)).normalize())
  const pos=vec(),shade=new Color()
  const widths=[.65,.74,.88,.966,1,1.01,1.015,1.015,1,1]
  const heights=[1.19,1.17,1.15,1.10,1,.84,.765,.69,.57,.45]
  const weights=[0,0,0,0,.03,.18,.44,.72,.91,.99]
  return (p:Vector3,tint:Color,row:number,i:number,k:number)=>{
    const theta=tau*k/sides
    const offset=Math.max(-1,Math.min(1,Math.cos(theta)/.89))
    const x=(i-1.5+offset*.5)/2
    const top=Math.max(-1,Math.min(1,Math.sin(theta)/.38))
    const profile=Math.sqrt(Math.max(0,1-x**6))
    const ridge=(1-offset*offset)**2*clamp((row-2)/4)
    const w=[.65,.74,.88,.966,1,1.01,1.015,1.015,1,1][row]!
    const h=heights[row]!
    const volume=top*h*profile+ridge*.32*Math.max(0,top)
    pos.copy(curve[row]!).addScaledVector(width,x*half*w)
      .addScaledVector(normals[row]!,depth*volume)
      .addScaledVector(forward,depth*(.16-.42*x*x)*clamp(row/5))
    const contrast=clamp((row-3)/4)
    shade.copy(skin).lerp(joint,.30*contrast).multiplyScalar(1-.13*x*x+.06*ridge-.23*contrast*offset**4)
    // Project the MCP heads through the skin, leaving the webbing attached.
    const blend=weights[row]!*(1-offset**8)
    const split=row<=7?0:row===8?.59:1
    const mix=blend+(1-blend)*split
    p.lerp(pos,1-mix)
    tint.lerp(shade,1-mix)
  }
}

// The fretting wrist continues behind the fingerboard. Its visible edge
// is shaded by the neck and fades out at the lower edge of the illustration.
function makeWrist(group:Group,material:MeshPhongMaterial){
  const rings=[
    [300,0,164,76,.71],[500,5,157,73,.51],[533,8,153,73,.49],
    [554,13,146,72,.74],[587,26,135,68,.93],[624,43,127,65,.98],
    [678,76,125,63,1],[740,113,131,66,1]
  ] as const
  const wrist=surface(group,material,rings.length)
  const v=vec(),tint=new Color()
  return {
    draw({palm}:Rig){
      rings.forEach(([y,x,r,d,shade],row)=>{
        for(let k=0;k<sides;k++){
          const u=Math.cos(tau*k/sides),z=Math.sin(tau*k/sides)
          v.set(palm[0]!.x+x+r*u,y-r*u*.24,-205+d*z)
          tint.copy(skin).lerp(joint,.24).multiplyScalar(shade*(1-.26*u*u))
          wrist.set(row,k,v,tint)
        }
      })
      wrist.update()
    },dispose:wrist.dispose
  }
}

function model(canvas:HTMLCanvasElement,picking:boolean){
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setSize(picking?846:1080,picking?540:724,false)
  const camera=new OrthographicCamera(picking?0:730,picking?282:1810,0,picking?-180:-724,1,2200)
  camera.position.z=1200
  const scene=new Scene(),group=new Group()
  group.scale.y=-1
  const material=new MeshPhongMaterial({vertexColors:true,specular:0x734321,shininess:30})
  const polish=new MeshPhongMaterial({vertexColors:true,specular:0xffead1,shininess:34})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(vViewPosition.z>1200.0 && vViewPosition.y>209.0 && vViewPosition.y<529.0) discard;
      float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      outgoingLight += vec3(0.48,0.25,0.10) * pow(edge, 2.65);
      #include <opaque_fragment>`)
  }
  const key=new DirectionalLight(0xfff8eb,2.3)
  key.position.set(-4,6,5)
  const rim=new DirectionalLight(0xffdfb6,1.02)
  rim.position.set(4,1,-2)
  scene.add(group,key,rim,new HemisphereLight(0xfff3e7,0xf9d5be,1.26))
  const wrist=picking?undefined:makeWrist(group,material)
  const fingers=Array.from({length:picking?5:4},()=>makeFinger(group,material,polish))
  return {
    draw(rig:Rig){
      wrist?.draw(rig)
      const base=palmShape(rig)
      rig.fingers.forEach((f,i)=>fingers[i]!.draw(f,base,i))
      // Average normals on both banks of the palm's shared edges.
      const normal=vec(),other=vec()
      for(let i=0;i<3;i++){
        const a=fingers[i]!.geometry.attributes.normal!,b=fingers[i+1]!.geometry.attributes.normal!
        for(let row=0;row<=7;row++)for(const k of [2,sides-2]){
          const j=row*sides+k,l=row*sides+(sides*1.5-k)%sides
          normal.fromBufferAttribute(a,j).add(other.fromBufferAttribute(b,l)).normalize()
          a.setXYZ(j,normal.x,normal.y,normal.z)
          b.setXYZ(l,normal.x,normal.y,normal.z)
        }
      }
      renderer.render(scene,camera)
    },
    dispose(){
      wrist?.dispose()
      fingers.forEach(f=>f.dispose())
      material.dispose()
      polish.dispose()
      renderer.dispose()
    }
  }
}

export function createHand(canvas:HTMLCanvasElement){
  const hand=canvas.getContext('webgl2',{alpha:true,antialias:true})
    ?model(canvas,false):projectHand(canvas,false)
  return {pose:(pose:Pose)=>hand.draw(fretRig(pose)),dispose:hand.dispose}
}
export function createPickingHand(canvas:HTMLCanvasElement){
  const hand=canvas.getContext('webgl2',{alpha:true,antialias:true})
    ?model(canvas,true):projectHand(canvas,true)
  return {pose:(tips:PickTip[],wrist:number)=>hand.draw(pickRig(tips,wrist)),dispose:hand.dispose}
}

// Project the same joints in the same camera on devices without WebGL.
function projectHand(canvas:HTMLCanvasElement,picking:boolean){
  canvas.width=picking?564:1080
  canvas.height=picking?360:724
  const ctx=canvas.getContext('2d')!
  if(picking)ctx.scale(2,2)
  else ctx.translate(-730,0)
  ctx.lineCap=ctx.lineJoin='round'
  const stroke=(points:Vector3[],width:number,color:string,dy=0)=>{
    ctx.beginPath()
    for(const p of points)ctx.lineTo(p.x,p.y+dy)
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.stroke()
  }
  return {
    draw({palm,fingers}:Rig){
      if(picking)ctx.clearRect(0,0,282,180)
      else {
        ctx.clearRect(730,0,1080,724)
        stroke(fingers.map(f=>f.joints[0]),112,'#eab789')
      }
      for(const {joints,radius} of [...fingers].reverse()){
        for(let i=0;i<3;i++){
          const segment=joints.slice(i,i+2)
          const width=radius*(2-i*.19)
          stroke(segment,width,'#a26441')
          stroke(segment,width*.85,'#e3ad7f',-width*.04)
          stroke(segment,width*.26,'#ffe0bc',-width*.24)
        }
      }
      if(picking){
        stroke(palm,109,'#eab789')
        stroke(fingers.slice(0,4).map(f=>f.joints[0]),32,'#eab789')
      }
    },
    dispose(){ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height)}
  }
}
