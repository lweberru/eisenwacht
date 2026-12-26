// Imported only for an open profile. Keep the GLB and shared textures in the game's
// template cache, but release this actor and its WebGL context on close.
import * as T from './vendor/three.module.min.js'
import { preloadAvatar, realisticHero } from './realisticHero.js'

export async function showAvatar(holder,kit,signal) {
  await preloadAvatar('',kit,kit.weapon)
  if (signal.aborted) return
  const body = realisticHero(kit.armorTier === undefined?'hero':'armor', kit.color, kit.weapon, '', kit)
  if (!body) throw Error('avatar')
  let renderer, frame
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame)
    body.disposeAvatar()
    body.traverse(part=>part.skeleton?.dispose())
    renderer?.dispose()
    renderer?.forceContextLoss()
  },{once:true})
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.05,20)
  const key = new T.DirectionalLight(0xffe6c6,2.4), rim = new T.DirectionalLight(0xffc674,2.35)
  key.position.set(-2,3,5)
  rim.position.set(3,3,-4)
  scene.add(body,key,rim,new T.HemisphereLight(0xe4efff,0xcdaca1,1.9))
  body.animate(0,0,0)
  // Fit the posed, visible meshes once. Hidden effects and arrows can extend
  // well beyond the head. Allow for the weapon through a full turn.
  body.updateMatrixWorld(true)
  let bottom = Infinity, top = -Infinity, reach = 0
  const v = new T.Vector3()
  body.traverseVisible(part=>{
    if (!part.isMesh || !part.geometry.attributes.position) return
    for (let i=0;i<part.geometry.attributes.position.count;i++) {
      part.getVertexPosition(i,v).applyMatrix4(part.matrixWorld)
      bottom = Math.min(bottom,v.y)
      top = Math.max(top,v.y)
      reach = Math.max(reach,v.x*v.x+v.z*v.z)
    }
  })
  const mid = (top+bottom)/2
  const scale = Math.max((top-bottom)/2+.14,Math.sqrt(reach)+.07)
  holder.style.setProperty('--feet',(50+25*(top-bottom)/scale)+'%')
  camera.position.set(0,mid+.32,6)
  camera.lookAt(0,mid,0)
  camera.zoom = 1/scale
  camera.updateProjectionMatrix()
  renderer = new T.WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(520,520,false)
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden','true')
  let angle = -.35, drag, last = -Infinity
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(now) {
    if (signal.aborted) return
    if (!still) frame = requestAnimationFrame(draw)
    if (now-last < 40) return
    last = now
    body.animate(still?0:now/1000,0,0)
    body.rotation.y = angle
    renderer.render(scene,camera)
  }
  function turn(delta) {
    angle += delta
    last = -Infinity
    if (still) draw(0)
  }
  canvas.onpointerdown = e=>{
    if (drag || e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    drag = {id:e.pointerId,x:e.clientX}
  }
  canvas.onpointermove = e=>{
    if (drag?.id!==e.pointerId) return
    turn((e.clientX-drag.x)*.018)
    drag.x = e.clientX
  }
  canvas.onlostpointercapture = ()=>{ drag = null }
  holder.onkeydown = e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
    e.preventDefault()
    turn(e.key==='ArrowLeft'?-.3:.3)
  }
  holder.replaceChildren(canvas)
  draw(performance.now())
}
