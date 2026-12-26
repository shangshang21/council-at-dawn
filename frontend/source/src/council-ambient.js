// Quiet room effects for the live council only. No market or outcome data.
// The cup is the actual desk.js lathe at M(5.6, 0, .6), rim y=2.6.
// Three lightweight camera-facing, world-space ribbons share one draw call.
export function createCouncilAmbient({THREE, scene, uniforms, lowPower=false, reducedMotion=false}) {
  const lamp = uniforms?.uLampC?.value;
  const originalLamp = lamp?.clone?.();
  const motionPreference = reducedMotion ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const segments = lowPower ? 15 : 25;
  const count = 3, positions = [], coords = [], indices = [];
  for (let n=0; n<count; n++) {
    const first=positions.length/3;
    for(let j=0;j<=segments;j++) for(const side of [-1,1]) {
      positions.push(0,0,0);
      coords.push(j/segments,side,n);
    }
    for(let j=0;j<segments;j++) {
      const a=first+j*2;
      indices.push(a,a+1,a+2,a+1,a+3,a+2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('aVapor',new THREE.Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);
  const state={uClock:{value:0},uDaylight:{value:0}};
  const material=new THREE.ShaderMaterial({
    uniforms:state, transparent:true, depthTest:true, depthWrite:false,
    side:THREE.DoubleSide, toneMapped:false, blending:THREE.NormalBlending,
    vertexShader:`
      attribute vec3 aVapor;
      uniform float uClock;
      varying vec3 vVapor;
      vec3 path(float y,float n) {
        float wave=uClock*(.91+n*.09);
        float adv=y*1.75-wave;
        float base=(n-1.)*.38;
        float curl=sin(y*5.15+wave*.53+n*2.14);
        return vec3(5.6+base+y*(.06+.33*curl)+.13*y*sin(adv*3.1+n),
                    2.63+y*(2.75+.28*sin(n*2.7+uClock*.35)),
                     .6+(n==1.?.22:-.08)+y*.31*sin(y*4.7-wave+n));
      }
      void main() {
        float y=aVapor.x,n=aVapor.z;
        vec3 p=path(y,n), tangent=normalize(path(y+.01,n)-path(y-.01,n));
        vec3 cameraRay=normalize(cameraPosition-p);
        vec3 right=cross(tangent,cameraRay);
        right=dot(right,right)>.0001?normalize(right):vec3(1.,0.,0.);
        // Vapor diffuses upward and never extends as a solid pipe.
        float width=(.10+.25*y)*(.87+.13*sin(y*6.+n+uClock*.62));
        p += right*aVapor.y*width;
        vVapor=aVapor;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float uClock,uDaylight;
      varying vec3 vVapor;
      void main() {
        float y=vVapor.x,s=vVapor.y,n=vVapor.z;
        float edges=1.-smoothstep(.16,.98,abs(s));
        float taper=smoothstep(0.,.12,y)*(1.-smoothstep(.55,1.,y));
        float flow=.70+.30*sin(y*10.5-uClock*2.05+n*2.);
        // Pale warm steam with a trace of paper grain; not an emissive flame.
        float grain=fract(sin(dot(floor(gl_FragCoord.xy*.65),vec2(12.9898,78.233)))*43758.5453);
        float alpha=edges*taper*flow*(.24+.06*grain)*(1.-.30*uDaylight);
        vec3 tint=mix(vec3(.91,.88,.81),vec3(.84,.85,.82),uDaylight);
        gl_FragColor=vec4(tint,alpha);
      }`
  });
  const mesh=new THREE.Mesh(geometry, material);
  mesh.name='CouncilAmbient_RealCupVapor';
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  // No layer 1 => no shadow-map pass. Depth test keeps steam behind objects.
  scene.add(mesh);
  let lastClock = 0, lastLight = 1;
  function update(clock,phase,snapshot) {
    // phase/snapshot deliberately not used: ambience cannot fabricate a trade.
    const now=Number.isFinite(clock)?clock:0;
    const day=Math.max(0,Math.min(1,uniforms?.uDay?.value??0));
    const t=motionPreference ? 1.4 : now;
    state.uClock.value=t;
    state.uDaylight.value=day;
    lastClock=t;
    // Soft warm-light respiration; at dawn nearly imperceptible. No phase pulses.
    lastLight=motionPreference?1:1+(1-day*.90)*(.023*Math.sin(now*.71)+.009*Math.sin(now*1.63+.7));
    if(lamp&&originalLamp)lamp.copy(originalLamp).multiplyScalar(lastLight);
  }
  update(0,'idle',null);
  return {
    update,
    dispose(){scene.remove(mesh);geometry.dispose();material.dispose();if(lamp&&originalLamp)lamp.copy(originalLamp);},
    debug(){return {cup:[5.6,2.63,.6],ribbons:count,triangles:indices.length/3,clock:lastClock,lampFactor:lastLight,daylight:state.uDaylight.value,reducedMotion:motionPreference}}
  };
}
