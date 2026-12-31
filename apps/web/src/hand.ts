import type { Pose } from './pose'
import {
  AmbientLight, CatmullRomCurve3, Color, DirectionalLight, Mesh, MeshPhongMaterial,
  OrthographicCamera, Scene, SphereGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three'

// Orthographic coordinates are measured in the source instrument's pixels.
// The palm and thumb are behind the neck. Only the curled fingers come over it.
export function createHand(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setSize(1080, 724, false)
  const camera = new OrthographicCamera(730, 1810, 0, -724, 1, 2200)
  camera.position.z = 1200
  const scene = new Scene()
  const skin = new MeshPhongMaterial({ color: 0x478ff5, specular: new Color(0xb5e8ff), shininess: 22 })
  skin.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (vViewPosition.z > 1200.0 && vViewPosition.y > 209.0) discard;
      float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      outgoingLight += vec3(0.35,0.76,1.0) * pow(edge, 1.7);
      #include <opaque_fragment>
    `)
  }
  const key = new DirectionalLight(0xe5f5ff, 2.3)
  key.position.set(-4, 6, 4)
  scene.add(key, new AmbientLight(0xc2deff, 1.15))
  const sphere = new SphereGeometry(1, 28, 20)
  const palm = new Mesh(sphere, skin)
  palm.scale.set(210, 89, 96)
  scene.add(palm)
  const fingers = [48, 50, 47, 40].map(radius => {
    const tip = new Mesh(sphere, skin)
    const base = new Mesh(sphere, skin)
    const path = new CatmullRomCurve3(Array.from({length:5},(_,j)=>new Vector3(0,j,0)))
    const shaft = new Mesh(new TubeGeometry(path,32,radius,16),skin)
    shaft.frustumCulled = false
    scene.add(tip, base, shaft)
    return { radius, tip, base, shaft, path }
  })

  // Solve the two segments between the palm and the last joint. The
  // outward bend keeps the middle knuckle clear of the fingerboard.
  const axis = new Vector3()
  const bend = new Vector3()
  const tangent = new Vector3()
  const normal = new Vector3()
  const cross = new Vector3()
  const point = new Vector3()
  const vertex = new Vector3()
  function pose({ centre, pads, roll }: Pose) {
    palm.position.set(centre, -178-roll*14, -118)
    palm.rotation.z = roll*.09
    fingers.forEach(({ radius, tip, base, shaft, path }, i) => {
      const { press, x, y, lift, barre } = pads[i]!
      const spread = i - 1.5
      const anchor = centre + spread * 108
      const [root, knuckle, middle, distal, pad] = path.points as [Vector3,Vector3,Vector3,Vector3,Vector3]
      root.set(anchor, -157+spread*roll*10, -101)
      knuckle.set(anchor+spread*9,-118-12*spread**2-32*roll+spread*roll*10,30)
      pad.set(x,-y,radius*.82+lift-press*4)
      const angle = .36 + .35*press + .08*roll - .0012*lift
      const length = [105,113,107,91][i]!
      distal.set(x-spread*6,-y+Math.sin(angle)*length,pad.z+Math.cos(angle)*length)
      const upper = [182,198,188,158][i]!
      const lower = [139,150,145,123][i]!
      axis.subVectors(distal,knuckle)
      const distance = Math.min(axis.length(),upper+lower-4)
      axis.normalize()
      knuckle.copy(distal).addScaledVector(axis,-distance)
      const along = (upper**2-lower**2+distance**2)/(2*distance)
      bend.set(spread*.055,-.26,1)
      bend.addScaledVector(axis,-axis.dot(bend)).normalize()
      middle.copy(knuckle).addScaledVector(axis,along)
        .addScaledVector(bend,Math.sqrt(Math.max(0,upper**2-along**2)))
      // Straighten the pressing surface over the strings covered by a barre.
      if(barre){
        const amount=Math.min(1,barre/96)
        distal.lerp(point.set(x,-y+Math.min(100,barre),pad.z),amount)
        middle.lerp(point.set(x,-y+Math.max(130,barre),pad.z+3),amount)
        knuckle.lerp(point.set(x,-y+Math.max(200,barre+60),pad.z+15),amount)
      }

      // Reuse the mesh and transport the ring normal along the curved finger.
      const geometry = shaft.geometry
      const vertices = geometry.attributes.position!
      normal.set(1,0,0)
      for (let j = 0; j <= 32; j++) {
        const t = j / 32
        path.getPoint(t,point)
        path.getTangent(t,tangent)
        cross.crossVectors(tangent,normal).normalize()
        normal.crossVectors(cross,tangent)
        const width = radius*(1.08-.26*t+.044*Math.cos(t*8*Math.PI))
        for (let k = 0; k <= 16; k++) {
          const theta = k*Math.PI/8
          vertex.copy(point).addScaledVector(normal,-width*Math.cos(theta))
            .addScaledVector(cross,width*Math.sin(theta))
          vertices.setXYZ(j*17+k,vertex.x,vertex.y,vertex.z)
        }
      }
      vertices.needsUpdate = true
      geometry.computeVertexNormals()
      tip.position.copy(pad)
      tip.scale.set(radius*.87,radius*.89,radius*(.9-.09*press))
      base.position.copy(root)
      base.scale.setScalar(radius * 1.11)
    })
    renderer.render(scene, camera)
  }

  return { pose, dispose() {
    fingers.forEach(f => f.shaft.geometry.dispose())
    sphere.dispose()
    skin.dispose()
    renderer.dispose()
  } }
}

