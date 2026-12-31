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
    const shaft = new Mesh(new TubeGeometry(), skin)
    scene.add(tip, base, shaft)
    return { radius, tip, base, shaft }
  })

  function pose({ centre, pads }: Pose) {
    palm.position.set(centre, -178, -118)
    fingers.forEach(({ radius, tip, base, shaft }, i) => {
      const { press:reach, x:endX, y:endY, lift } = pads[i]!
      const spread = i - 1.5
      const x = centre + spread * 108
      const y = 106 + spread * spread * 12 + (endY - 340) * .1
      // Curled fingers point into the screen. The active finger unfolds
      // towards the viewer at the middle joint before touching the string.
      const root = new Vector3(x, -157, -101)
      const knuckle = new Vector3(x, -y, 30)
      const middle = new Vector3(x + (endX - x) * .42, -y - (endY - y) * .44, 164 + 26 * reach + lift*.4)
      const distal = new Vector3(endX, -endY + 18 + reach * 44, 76 + 20 * reach + lift*.85)
      const pad = new Vector3(endX, -endY, 28 + lift)
      const path = new CatmullRomCurve3([root, knuckle, middle, distal, pad])
      shaft.geometry.dispose()
      const geometry = new TubeGeometry(path, 24, radius, 16)
      const vertices = geometry.attributes.position!
      const v = new Vector3()
      for (let j = 0; j <= 24; j++) {
        const t = j / 24
        const centreline = path.getPointAt(t)
        const width = 1.06 - .24*t + .045*Math.cos(t*6*Math.PI)
        for (let k = 0; k <= 16; k++) {
          const index = j*17+k
          v.fromBufferAttribute(vertices,index).lerp(centreline,1-width)
          vertices.setXYZ(index,v.x,v.y,v.z)
        }
      }
      geometry.computeVertexNormals()
      shaft.geometry = geometry
      tip.position.copy(pad)
      tip.scale.setScalar(radius * .865)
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

