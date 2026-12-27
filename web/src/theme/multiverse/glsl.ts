import type { Look } from '../../lib/look'

/** Noise and star dots that every shader of this theme uses. `p` is the point on the unit sphere. */
export const NOISE = /* glsl */ `
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
float dots(vec3 p,float z,float r){vec3 s=p*z;return step(r,h(floor(s)))*smoothstep(.42,.05,length(fract(s)-.5));}
varying vec3 p,vN,vV;varying vec2 vU;uniform float t;
`

export const VERTEX = /* glsl */ `
varying vec3 p,vN,vV;varying vec2 vU;
void main(){
  p=normalize(position);vU=uv;
  vec4 m=modelViewMatrix*vec4(position,1.);
  vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);
  gl_Position=projectionMatrix*m;
}`

/** Purple and teal clouds with stars. Drawn once into a cube map, see Sky.tsx. */
export const SKY = /* glsl */ `
void main(){
  vec3 d=p;float w=fbm(d*1.6+3.),f=fbm(d*2.6+w*2.4),r=pow(1.-abs(2.*fbm(d*2.1+w*1.7+9.)-1.),7.);
  vec3 c=vec3(.028,.014,.06);
  c+=vec3(.30,.07,.42)*pow(f,2.6)*1.5;
  c+=vec3(.05,.30,.42)*smoothstep(.5,.85,fbm(d*1.9-w*2.+20.))*.75;
  c+=vec3(.75,.26,.16)*r*smoothstep(.45,.75,w)*.5;
  c+=vec3(1.,.95,.88)*(dots(d,85.,.9935)*.9+dots(d,140.,.994)*.55);
  gl_FragColor=vec4(c,1.);
}`

/** A slow whirl of light, brightest in the middle. */
export const DISC = /* glsl */ `
uniform float o,s;uniform vec3 c1,c2,c3;
void main(){
  vec2 u=vU*2.-1.;float r=length(u),a=atan(u.y,u.x)+r*2.6-t*.16;
  float f=fbm(vec3(cos(a)*r*3.2,sin(a)*r*3.2,s)),g=.55+.45*sin(r*34.+f*7.);
  vec3 c=mix(c1,mix(c2,c3,smoothstep(.45,1.,r)),smoothstep(0.,.5,r));
  gl_FragColor=vec4(c*pow(f,1.5)*g*2.4*o*smoothstep(1.,.62,r),1.);
}`

/** The floor of one ring in the rings layout. */
export const RING = /* glsl */ `
uniform float o,s;uniform vec3 c1,c2;
void main(){
  vec2 u=(vU*2.-1.)*1.16;float r=length(u),a=atan(u.y,u.x)-t*.05;
  float f=fbm(vec3(cos(a)*r*4.,sin(a)*r*4.,s));
  float e=smoothstep(.02,0.,abs(r-1.13))+smoothstep(.012,0.,abs(r-.84))*.7+smoothstep(.008,0.,abs(r-.56))*.4;
  gl_FragColor=vec4((mix(c2,c1,f)*pow(f,2.)*(.35+.65*r)*1.25+c1*e*.75)*o*smoothstep(.3,.6,r),1.);
}`

/** The space inside a bubble. */
export const INSIDE = /* glsl */ `
uniform vec3 a,g;uniform float sd;
void main(){
  float f=fbm(p*1.6+sd+vec3(0.,t*.012,0.)),k=fbm(p*3.1+f*2.2+sd);
  vec3 c=a*.16+vec3(.012,.008,.03);
  c+=mix(a,g,k)*pow(k,2.2)*.95;
  c+=g*pow(1.-abs(2.*f-1.),9.)*.22;
  c+=vec3(1.)*(dots(p,34.,.986)*.75+dots(p,62.,.985)*.5);
  gl_FragColor=vec4(c,1.);
}`

/** The glass: a rainbow rim, two highlights, orange cracks while it waits (wt), and a flash (fa) for test results. */
export const GLASS = /* glsl */ `
uniform vec3 g,fl;uniform float sd,fa,wt,fade;
void main(){
  float f=pow(1.-abs(dot(vN,vV)),2.3),k=fbm(p*2.+vec3(t*.05,sd,t*.04));
  vec3 iri=.5+.5*cos(6.283*(vec3(0.,.33,.67)+f*.9+k*.9));
  vec3 c=mix(g,iri,.38)*f*1.35,r=reflect(-vV,vN);
  c+=pow(max(dot(r,normalize(vec3(-.55,.7,.5))),0.),30.)*.85;
  c+=pow(max(dot(r,normalize(vec3(.6,-.62,.5))),0.),55.)*.35;
  c+=g*smoothstep(.55,.95,dot(vN,normalize(vec3(-.62,.7,.25))))*.13;
  float cr=pow(1.-abs(2.*n(p*2.7+sd)-1.),20.)+pow(1.-abs(2.*n(p*5.3+sd)-1.),24.)*.5;
  c+=vec3(1.,.52,.1)*cr*wt*(.8+.35*sin(t*3.));
  c+=fl*fa*(f*1.3+.22);
  gl_FragColor=vec4(c*fade,1.);
}`

/** One surface for each kind of world: `o` is its paint and `e3` its own light. */
const SURFACE: Record<Look['kind'], string> = {
  // Living: sea, land, ice caps and moving clouds.
  0: /* glsl */ `float l=smoothstep(.485,.51,e);
    o=mix(mix(a*.45,a,smoothstep(.3,.49,e)),mix(b,c,smoothstep(.55,.68,e)),l);
    o=mix(o,vec3(.96),smoothstep(.84,.92,abs(p.y)+e*.12-.04));
    o=mix(o,vec3(1.),smoothstep(.5,.7,fbm(p*3.+vec3(t*.03,0.,sd)))*.8);`,
  // Lava: dark rock with glowing cracks.
  1: /* glsl */ `float k=1.-abs(2.*fbm(q*1.5)-1.);
    o=mix(a,b,smoothstep(.35,.65,e))*1.3;e3=c*pow(k,11.)*1.7*(.85+.2*sin(t*1.7+e*18.));`,
  // Ice: pale plates with blue cracks.
  2: /* glsl */ `float k=1.-abs(2.*fbm(q*1.7)-1.);
    o=mix(b,c,smoothstep(.4,.6,e));o=mix(o,a,pow(k,13.)*.85);`,
  // Machine: a grid with lit windows.
  3: /* glsl */ `float z=smoothstep(.42,.55,e);vec3 s=abs(fract(p*13.)-.5);
    o=a*(1.+e*2.);e3=b*(smoothstep(.44,.5,s.x)+smoothstep(.44,.5,s.y)+smoothstep(.44,.5,s.z))*.3*z;
    e3+=mix(b,c,h(floor(p*24.)+3.))*step(.72,h(floor(p*46.)))*z*.95;`,
  // Desert: wavy bands and dust.
  4: /* glsl */ `float k=fbm(p*vec3(2.,6.,2.)+sd);
    o=mix(a,b,.5+.5*sin((p.y+(k-.5)*.4)*15.));o=mix(o,c,smoothstep(.5,.72,fbm(p*vec3(3.,13.,3.)+sd))*.7);`,
  // Crystal: dark sea, land with glowing spots.
  5: /* glsl */ `float l=smoothstep(.45,.49,e);
    o=mix(a,b*(.6+e),l);e3=c*pow(n(p*19.),7.)*1.7*l+g*pow(1.-abs(2.*e-1.),16.)*.3;`,
}

export const planet = (kind: Look['kind']) => /* glsl */ `
uniform vec3 a,b,c,g;uniform float sd;
void main(){
  vec3 q=p*2.1+sd,o,e3=vec3(0.);float e=fbm(q);
  ${SURFACE[kind]}
  float d=max(dot(vN,normalize(vec3(-.55,.6,.72))),0.),f=pow(1.-max(dot(vN,vV),0.),3.);
  gl_FragColor=vec4(o*(.13+d*1.12)+e3*(1.-.3*d)+g*f*(.3+d*.9),1.);
}`

/** Light that runs along a timeline from the core to a universe. */
export const TIMELINE = /* glsl */ `
uniform vec3 g,f0;uniform float tt,op;
void main(){
  float x=vU.x,w=pow(fract(x*1.6-tt*.32),7.);
  vec3 c=mix(f0,g,x)*(.34+.12*sin(x*40.-tt*2.))+vec3(1.,.95,.85)*w*.9;
  gl_FragColor=vec4(c*op,1.);
}`

/** Dashes of light between two sessions that write to each other, or the soft glow around them. Each message flies along, `fly` from 0 to 1. */
export const TALK = /* glsl */ `
uniform vec3 c;uniform float op,many,run,fly,back,soft;
void main(){
  float x=mix(vU.x,1.-vU.x,back),f=fract(vU.x*many-run*mix(1.,-1.,back));
  float dash=smoothstep(0.,.12,f)*smoothstep(.66,.54,f),d=fly*1.4-x;
  float comet=step(0.,fly)*smoothstep(-.02,.01,d)*exp(-max(d,0.)*7.);
  float facing=max(dot(vN,vV),0.);
  vec3 line=c*dash+vec3(1.,.97,.85)*comet*2.,glow=(c*.16+vec3(1.,.9,.6)*comet*.9)*facing*facing*facing;
  gl_FragColor=vec4(mix(line,glow,soft)*op,1.);
}`

export const SPARK_VERTEX = /* glsl */ `
attribute vec3 k;uniform float t,px;varying float l;
void main(){
  l=fract(t*(.7+k.y*.9)+k.z);float a=k.x+t*1.9;
  vec2 d=vec2(cos(a),sin(a)),g=vec2(-d.y,d.x),o=d*(1.+k.y*.02)+(g*-.5+d*.34*k.z)*l*l;
  vec4 m=modelViewMatrix*vec4(o,(k.y-.5)*.12*l,1.);
  gl_Position=projectionMatrix*m;gl_PointSize=px*(.045+.075*k.z)*(1.-l*.7)/-m.z;
}`
export const SPARK = /* glsl */ `
varying float l;
void main(){
  float d=length(gl_PointCoord-.5);
  gl_FragColor=vec4(mix(vec3(1.,.9,.6),vec3(1.,.4,.05),l)*smoothstep(.5,.1,d)*(1.-l)*1.5,1.);
}`
