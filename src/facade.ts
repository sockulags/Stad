import * as T from 'three'
import { language } from './languages.ts'
import type { Lot } from './layout.ts'

// One draw call for every tower. The facade is generated in UV space so
// window geometry and GPU memory don't grow with the number of floors.
export function towers(lots: Lot[]) {
  const geo = new T.BoxGeometry()
  geo.setAttribute(
    'detail',
    new T.InstancedBufferAttribute(
      new Float32Array(
        lots.flatMap((l) => [Math.round(l.w * 5), Math.max(3, Math.round(l.h * 4)), l.seed % 301]),
      ),
      3,
    ),
  )
  const styles = ['TypeScript', 'JavaScript', 'C#', 'Python', 'Rust', 'SQL', 'Go', 'Java']
  geo.setAttribute(
    'styleData',
    new T.InstancedBufferAttribute(
      new Float32Array(
        lots.flatMap(({ file }) => [
          styles.indexOf(language(file.path)),
          file.coverage ?? -1,
          file.cycleSize || file.cycle?.length || (file.complexity ?? 0) >= 30 ? 1 : 0,
        ]),
      ),
      3,
    ),
  )
  const material = new T.ShaderMaterial({
    vertexShader: `
      attribute vec3 detail,styleData;
      flat varying vec3 vDetail,vColor,vNormal,vStyle;
      varying vec2 vUv;
      void main(){
        vColor=instanceColor;
        vDetail=detail;vStyle=styleData;
        vNormal=normal;
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      flat varying vec3 vDetail,vColor,vNormal,vStyle;
      varying vec2 vUv;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 p=vUv*vDetail.xy;
        vec2 cell=floor(p);
        vec2 q=fract(p);
        float seed=vDetail.z;
        float side=.47+.27*vNormal.z-.10*vNormal.x;
        float light=rnd(cell+seed+vNormal.x);
        vec3 wall=vec3(.014,.028,.056)+vColor*.20;
        vec3 col=wall*side;
        if(vNormal.y>.5){
          col=vec3(.035,.056,.098)+vColor*.31;
          float d=min(min(p.x,vDetail.x-p.x),min(vUv.y,1.-vUv.y)*vDetail.x);
          if(d<.14)col=vColor*.82;
          if(d>.32 && d<.43)col*=.4;
        }else{
          float row=rnd(vec2(cell.y,seed));
          float edge=min(p.x,vDetail.x-p.x);
          float kind=vStyle.x;
          bool glass=kind==0.||kind==6.||kind==1.&&mod(seed,3.)<1.;
          bool band=kind==3.||kind==7.||kind==1.&&mod(seed,3.)>=2.;
          vec2 offset=abs(q-.5);
          vec2 span=vec2(band?.47:.31,glass?.42:.26);
          if(kind==0.){span=vec2(.445,.45);col+=vColor*.09;}
          if(kind==2.){span=vec2(.25,.43);if(q.x<.19)col+=vec3(.23)*side;}
          if(kind==4.){span=vec2(.38,.115);col+=vec3(.17,.13,.1)*side;}
          if(kind==5.){span=vec2(.11,.47);col+=vec3(.18)*side;}
          if(kind==3.)col+=vec3(.01,.12,.026)*side;
          vec2 aa=clamp(fwidth(p)*.52,.001,.3);
          vec2 pane=1.-smoothstep(span-aa,span+aa,offset);
          float lit=step(.49,light*.77+row*.35);
          if(vStyle.y>=0.)lit=1.-step(vStyle.y,light);
          vec3 win=mix(vColor,vec3(1.,.79,.45)*length(vColor),step(.945,light));
          if(kind==1.)win*=1.17;
          if(vStyle.z>.5 && rnd(cell+seed)>.75)col=mix(col,vec3(.38,.104,.045)*side,.65);
          col+=pane.x*pane.y*win*side*(.10+lit*(.5+light*.83));
          if(edge<.12)col=wall*(glass?2.45:.65);
          if(vDetail.y-p.y<.14)col=vColor*1.1;
          if(q.y<.11 && !glass)col*=.46;
          col*=.47+.53*smoothstep(0.,2.8,p.y);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.InstancedMesh(geo, material, Math.max(lots.length, 1))
  mesh.count = lots.length
  if (!lots.length) mesh.setColorAt(0, new T.Color())
  lots.forEach((l, i) => {
    mesh.setMatrixAt(i, new T.Matrix4().makeScale(l.w, l.h, l.w).setPosition(l.x, l.h / 2, l.z))
    mesh.setColorAt(i, new T.Color(l.district.color))
  })
  return mesh
}
