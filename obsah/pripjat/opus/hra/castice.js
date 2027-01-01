// Pripjať (Opus 5.6) – oheň a kouř: hrst natočených čtverců, které si pohyb počítají ve vertex shaderu. Alfu scény nemění (post.js v ní má vzdálenost).
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {spolecne} from '../materialy.js';
const VS=`uniform float uCas,roz,vys,vel,rych,vitr;varying vec2 u;varying float t,h;
void main(){float i=float(gl_InstanceID);h=fract(sin(i*12.99)*437.5);t=fract(uCas*rych*(.8+.4*h)+i*.618);float a=i*2.399,r=roz*sqrt(fract(i*.381))*(1.-.45*t);
  vec3 c=vec3(cos(a)*r+vitr*t*t*vys*.35+sin(uCas*2.+i)*.05*vys*t,t*vys*(.7+.5*h),sin(a)*r+cos(uCas*1.7+i*2.)*.05*vys*t);u=position.xy*2.;float o=i*1.7+uCas*(h-.5)*1.6;mat2 R=mat2(cos(o),sin(o),-sin(o),cos(o));
  vec4 m=modelViewMatrix*vec4(c,1.);m.xy+=R*position.xy*VEL;gl_Position=projectionMatrix*m;}`;
const druhy={
  ohen:{n:44,roz:1.35,vys:1.7,vel:.78,rych:1.05,vitr:.12,VEL:'vel*(1.1-.7*t)*(.7+.6*h)*vec2(.8,1.25)',fs:'float d=length(u*vec2(1.,.8)),a=smoothstep(1.,.15,d+.25*sin(u.x*7.+t*9.+h*6.)*u.y)*smoothstep(0.,.12,t)*(1.-t);a*=smoothstep(1.,.65,max(abs(u.x),abs(u.y)));gl_FragColor=vec4(mix(vec3(1.05,.42,.075),vec3(.62,.085,.008),smoothstep(.05,.7,t+d*.4))*a*jas*.62,0.);',blend:{blendSrc:T.OneFactor,blendDst:T.OneFactor}},
  svetlice:{n:26,roz:.03,vys:.55,vel:.13,rych:1.7,vitr:.10,VEL:'vel*(1.3-.9*t)*(.6+.8*h)',fs:'float d=length(u),a=smoothstep(1.,.0,d)*smoothstep(0.,.06,t)*(1.-t);gl_FragColor=vec4(mix(vec3(2.6,1.0,.75),vec3(1.5,.10,.06),smoothstep(0.,.35,t))*a*jas*1.2,0.);',blend:{blendSrc:T.OneFactor,blendDst:T.OneFactor}},
  plamen:{n:7,roz:.006,vys:.055,vel:.034,rych:1.5,vitr:.03,VEL:'vel*(1.1-.8*t)*vec2(.7,1.5)',fs:'float d=length(u),a=smoothstep(1.,.0,d)*smoothstep(0.,.1,t)*(1.-t);gl_FragColor=vec4(mix(vec3(1.5,.95,.42),vec3(1.1,.42,.08),t)*a*jas*1.5,0.);',blend:{blendSrc:T.OneFactor,blendDst:T.OneFactor}},
  vyfuk:{n:14,roz:.02,vys:1.0,vel:.1,rych:.42,vitr:.5,VEL:'(.05+.40*t)',fs:'float d=length(u),a=smoothstep(1.,.0,d+.15*sin(u.x*5.+h*9.)*cos(u.y*6.+t*5.))*smoothstep(0.,.08,t)*(1.-t)*.20*jas;gl_FragColor=vec4((okoli*.55+.01)*a,a);',blend:{blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}},
  kour:{n:96,roz:.22,vys:40,vel:1.2,rych:.034,vitr:.34,VEL:'(.7+vel*4.6*t)',fs:'float d=length(u),a=smoothstep(1.,.0,d+.18*sin(u.x*5.+h*9.)*cos(u.y*6.+t*5.))*smoothstep(0.,.05,t)*min(1.,(1.-t)*1.7)*.80*jas;gl_FragColor=vec4((okoli*1.1+.02)*mix(vec3(.80,.07,.035),vec3(.58,.17,.12),t)*a,a);',blend:{blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}}};
export function castice(druh){
  const D=druhy[druh],g=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(1,1);g.index=q.index;g.setAttribute('position',q.attributes.position);g.instanceCount=D.n;const jas={value:1};
  const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendEquation:T.AddEquation,...D.blend,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:{uCas:spolecne.uCas,okoli:spolecne.okoli,jas,...Object.fromEntries(['roz','vys','vel','rych','vitr'].map(k=>[k,{value:D[k]}]))},
    vertexShader:VS.replace('VEL',D.VEL),fragmentShader:'varying vec2 u;varying float t,h;uniform float jas;uniform vec3 okoli;void main(){'+D.fs+'}'}));m.frustumCulled=false;m.renderOrder=9;m.jas=jas;return m}
