/* Apex Rush – all GLSL (ES 3.00) sources */
const HEAD = `#version 300 es
precision highp float; precision highp int;
precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DArrayShadow; precision highp samplerCube;
`;

/* material ids, shared between TypeScript meshes and GLSL */
const MAT = { MATTE: 0, PAINT: 1, CARBON: 2, METAL: 3, CHROME: 4, RUBBER: 5, VISOR: 6, EMIT: 7, ROAD: 8, BRAKE: 9, KERB: 10, TERRAIN: 11, ROCK: 12, BARK: 13, FOLIAGE: 14, CLOTH: 15, CONCRETE: 16, FENCE: 17, SIGN: 18, DISC: 19, ARM: 20, FLAG: 21, HEADLAMP: 22, LED: 23, SKIN: 24, GRASS: 25 };
const DEFS = Object.entries(MAT).map(([k, v]) => `#define M_${k} ${v}\n`).join('') + '#define PI 3.14159265\n';

const FSQ_VS = HEAD + `out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
float fbm2(vec2 p){ return vnoise(p)*.55 + vnoise(p*2.13+17.)*.3 + vnoise(p*4.41+5.)*.15; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
`;

/* analytic sky: gradient, sun halo, ground below the horizon. Radiance, linear */
const SKY = `
uniform vec3 uZenith, uHorizon, uHazeCol, uSunDir, uSunE, uGroundCol;
vec3 skyRadiance(vec3 d){
  float h = d.y, m = max(dot(d, uSunDir), 0.);
  vec3 c = mix(uHorizon, uZenith, pow(clamp(h,0.,1.), .5));
  c = mix(uHazeCol, c, smoothstep(-.01, .2, h));
  c += uSunE*(.006*pow(m,6.) + .02*pow(m,48.) + .09*pow(m,600.));
  c = mix(c, uGroundCol, smoothstep(0., -.06, h));
  return c;
}`;

const CSM = `
uniform sampler2DArrayShadow uShadow; uniform mat4 uSunVP[3]; uniform vec3 uCascade, uTexelW; uniform float uShadowTexel; uniform int uShadowTaps;
float shadowAt(int c, vec3 p, vec3 n){
  float texel = c==0 ? uTexelW.x : c==1 ? uTexelW.y : uTexelW.z;
  vec4 q = uSunVP[c]*vec4(p + n*texel*1.6, 1.); vec3 s = q.xyz*.5+.5;
  if(any(lessThan(s.xy, vec2(.002))) || any(greaterThan(s.xy, vec2(.998))) || s.z>1.) return 1.;
  float ref = s.z - .00025, r = uShadowTexel*(c==0?1.9:1.3), sum = 0.;
  for(int i=0;i<uShadowTaps;i++){ float a = float(i)*2.39996, k = sqrt((float(i)+.5)/float(uShadowTaps));
    sum += texture(uShadow, vec4(s.xy + vec2(cos(a),sin(a))*k*r*1.6, float(c), ref)); }
  return sum/float(uShadowTaps);
}
float sunShadow(vec3 p, vec3 n, float dist){
  if(dist < uCascade.x){ float a = shadowAt(0,p,n); float t = smoothstep(uCascade.x*.85, uCascade.x, dist); return t>0. ? mix(a, shadowAt(1,p,n), t) : a; }
  if(dist < uCascade.y){ float a = shadowAt(1,p,n); float t = smoothstep(uCascade.y*.85, uCascade.y, dist); return t>0. ? mix(a, shadowAt(2,p,n), t) : a; }
  if(dist < uCascade.z) return mix(shadowAt(2,p,n), 1., smoothstep(uCascade.z*.8, uCascade.z, dist));
  return 1.;
}`;

/* ---------- geometry ---------- */
const GEO_VS_BODY = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol;
layout(location=3) in vec4 iM0; layout(location=4) in vec4 iM1; layout(location=5) in vec4 iM2; layout(location=6) in vec4 iTint;
uniform mat4 uViewProj; uniform float uTime, uExcite;
out vec3 vW, vN, vObj, vObjN; out vec4 vCol, vTint; flat out int vMat;
void main(){
  vec3 p = aPos, n = aNrm; int m = int(aCol.a+.5);
  float seed = fract(iM0.w*.137 + iM2.w*.291);
  if(m==M_ARM){ float s = sign(p.x), cheer = uExcite*step(.35, fract(seed*7.3)), a = s*(.15 + cheer*(2.3 + .5*sin(uTime*7.+seed*40.)));
    vec2 o = vec2(s*.23, 1.02), d = p.xy-o; p.xy = o + mat2(cos(a), sin(a), -sin(a), cos(a))*d; }
  if(m==M_ARM || m==M_CLOTH || m==M_SKIN) p.y += uExcite*step(.6,seed)*abs(sin(uTime*6.+seed*30.))*.12;
  if(m==M_FOLIAGE || m==M_GRASS){ float k = m==M_GRASS ? .14 : .006; float h = max(p.y, 0.);
    p.x += sin(uTime*1.7 + seed*40. + h)*k*h; p.z += cos(uTime*1.3 + seed*23. + h*.7)*k*h*.7; }
  if(m==M_FLAG){ float x = max(p.x, 0.); p.z += sin(x*3.4 - uTime*8. + seed*30.)*.16*x; }
  vec4 lp = vec4(p,1.);
  vec3 w = vec3(dot(iM0,lp), dot(iM1,lp), dot(iM2,lp));
  vec3 s2 = vec3(dot(vec3(iM0.x,iM1.x,iM2.x),vec3(iM0.x,iM1.x,iM2.x)), dot(vec3(iM0.y,iM1.y,iM2.y),vec3(iM0.y,iM1.y,iM2.y)), dot(vec3(iM0.z,iM1.z,iM2.z),vec3(iM0.z,iM1.z,iM2.z)));
  vec3 nn = n/max(s2, vec3(1e-6));
  vN = vec3(dot(iM0.xyz,nn), dot(iM1.xyz,nn), dot(iM2.xyz,nn));
  vW = w; vObj = aPos*sqrt(s2); vObjN = n; vCol = aCol; vTint = iTint; vMat = m;
  gl_Position = uViewProj*vec4(w,1.);
}`;
const GEO_VS = HEAD + DEFS + GEO_VS_BODY;

const FENCE_CUT = `
bool fenceHole(vec3 o){ vec2 q = vec2(o.x+o.y, o.x-o.y)*5.; vec2 d = abs(fract(q)-.5); vec2 w = fwidth(q);
  float line = max(smoothstep(.5-.07-w.x, .5-.07+w.x, d.x), smoothstep(.5-.07-w.y, .5-.07+w.y, d.y));
  return line < .45; }`;

const SHADOW_FS = HEAD + DEFS + FENCE_CUT + `
in vec3 vObj; flat in int vMat; out vec4 o;
void main(){ if(vMat==M_FENCE && fenceHole(vObj)) discard; o = vec4(0.); }`;

/* top-down capture used to bake the indirect light: albedo + height */
const TOP_FS = HEAD + DEFS + `
in vec3 vW; in vec4 vCol, vTint; flat in int vMat; out vec4 o;
uniform vec3 uRoadAlbedo;
void main(){
  if(vMat==M_FENCE) discard;
  vec3 c = vCol.r<0. ? vTint.rgb*(-vCol.r) : vCol.rgb;
  if(vMat==M_ROAD) c = uRoadAlbedo;
  o = vec4(c, max(vW.y, 0.));
}`;

const SCENE_FS = HEAD + DEFS + NOISE + SKY + CSM + FENCE_CUT + `
in vec3 vW, vN, vObj, vObjN; in vec4 vCol, vTint; flat in int vMat;
layout(location=0) out vec4 oColor;
uniform vec3 uCam, uRoadAlbedo; uniform float uTime, uRoadW, uRoadLen, uWet, uIsCar, uEnvMips, uCloudCover, uSSR, uNight;
uniform sampler2DArray uMatTex; uniform samplerCube uEnv, uIrr; uniform sampler2D uGI, uSigns, uPrevColor, uPrevDepth; uniform sampler3D uNoise3;
uniform vec4 uGIRect; uniform mat4 uPrevVP; uniform vec2 uNearFar; uniform float uGIOn, uCloudShadow;
uniform vec3 uHeadPos, uHeadDir, uTailPos; uniform float uHeadOn, uTail; uniform int uGroundLayer;

/* tangent frame from screen derivatives, so meshes need no tangents or UVs */
vec3 perturb(vec3 N, vec2 uv, vec2 xy){
  vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 p2 = cross(dp2,N), p1 = cross(N,dp1);
  vec3 T = p2*d1.x + p1*d2.x, B = p2*d1.y + p1*d2.y;
  float m = max(dot(T,T), dot(B,B)); if(m < 1e-20) return N;
  float k = inversesqrt(m);
  return normalize(T*k*xy.x + B*k*xy.y + N*sqrt(max(1.-dot(xy,xy), .15)));
}
vec2 planar(vec3 p, vec3 n){ vec3 a = abs(n); return a.y>a.x && a.y>a.z ? p.xz : a.x>a.z ? p.zy : p.xy; }
vec4 mapAt(int layer, vec2 uv){ return texture(uMatTex, vec3(uv, float(layer))); }

float D_GGX(float NoH, float a){ float a2=a*a, d=NoH*NoH*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Smith(float NoV, float NoL, float a){ float a2=a*a; float v = NoL*sqrt(NoV*NoV*(1.-a2)+a2), l = NoV*sqrt(NoL*NoL*(1.-a2)+a2); return .5/max(v+l, 1e-5); }
vec3 F_Schlick(vec3 f0, float u){ float k=pow(1.-u,5.); return f0 + (vec3(1.)-f0)*k; }
vec2 envBRDF(float r, float NoV){ vec4 c0=vec4(-1.,-.0275,-.572,.022), c1=vec4(1.,.0425,1.04,-.04); vec4 p=r*c0+c1; float a=min(p.x*p.x, exp2(-9.28*NoV))*p.x+p.y; return vec2(-1.04,1.04)*a+p.zw; }
float linDepth(float d){ float n=uNearFar.x, f=uNearFar.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }

/* screen-space reflection: march the reflected ray through the previous frame */
vec4 traceSSR(vec3 P, vec3 R, float jit){
  float t = .25, step_ = .35, prevT = 0.;
  for(int i=0;i<36;i++){
    vec3 p = P + R*(t + step_*jit*.5);
    vec4 c = uPrevVP*vec4(p,1.); if(c.w<=uNearFar.x) break;
    vec2 uv = c.xy/c.w*.5+.5; if(any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) break;
    float zs = linDepth(textureLod(uPrevDepth, uv, 0.).r), diff = c.w - zs;
    if(diff > 0. && diff < max(step_*1.6, .6) && zs < uNearFar.y*.5){
      float a = prevT, b = t + step_*jit*.5;
      for(int k=0;k<5;k++){ float mid=(a+b)*.5; vec4 q=uPrevVP*vec4(P+R*mid,1.); vec2 u=q.xy/q.w*.5+.5; if(q.w > linDepth(textureLod(uPrevDepth,u,0.).r)) b=mid; else a=mid; }
      vec4 q=uPrevVP*vec4(P+R*b,1.); vec2 u=q.xy/q.w*.5+.5;
      vec2 e = smoothstep(vec2(0.), vec2(.08), u)*(1.-smoothstep(vec2(.92), vec2(1.), u));
      return vec4(textureLod(uPrevColor,u,0.).rgb, e.x*e.y*(1.-smoothstep(60.,110.,b)));
    }
    prevT = t; t += step_; step_ *= 1.09;
  }
  return vec4(0.);
}

void main(){
  int m = vMat;
  if(m==M_FENCE && fenceHole(vObj)) discard;
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  /* make the shading normal agree with the side of the triangle we see (thin parts are two-sided) */
  vec3 gn = cross(dFdx(vW), dFdy(vW)); if(dot(gn,V)<0.) gn = -gn; if(dot(N, normalize(gn)) < -.05) N = -N;
  vec3 Ng = N; float dist = length(uCam - vW);
  vec3 albedo = vCol.r<0. ? vTint.rgb*(-vCol.r) : vCol.rgb;
  float rough = .85, metal = 0., coat = 0., ao = 1., trans = 0., f0d = .04; vec3 emis = vec3(0.);
  vec2 objUv = planar(vObj, vObjN), wUv = planar(vW, N);

  if(m==M_PAINT){
    rough = .34; metal = .35; coat = 1.;
    float fl = 1.-smoothstep(3.,14.,dist);
    if(fl>0.){ vec3 c = floor(vObj*520.); N = normalize(N + (vec3(hash13(c),hash13(c+7.),hash13(c+13.))-.5)*.09*fl); }
    vec4 t = mapAt(8, objUv*.7); N = perturb(N, objUv*.7, (t.rg*2.-1.)*.22*(1.-smoothstep(20.,45.,dist))); ao = mix(1.,t.a,.35);
  } else if(m==M_CARBON){
    vec2 uv = objUv*5.; vec4 t = mapAt(1, uv); N = perturb(N, uv, (t.rg*2.-1.)*.8);
    albedo *= .55 + .9*t.a; rough = .28 + .25*t.b; coat = .7; f0d = .05;
  } else if(m==M_METAL){
    vec2 uv = objUv*2.; vec4 t = mapAt(7, uv); N = perturb(N, uv, (t.rg*2.-1.)*.5); metal = 1.; rough = .2 + .3*t.b;
  } else if(m==M_CHROME){ metal = 1.; rough = .09;
  } else if(m==M_RUBBER){
    /* cylindrical mapping round the axle (local x) */
    float ang = atan(vObj.y, vObj.z), r = length(vObj.yz);
    bool tread = abs(vObjN.x) < .55;
    vec2 uv = tread ? vec2(vObj.x*3.2, ang*.42*3.2) : vec2(ang*2.2, r*9.);
    vec4 t = mapAt(tread ? 10 : 9, uv); N = perturb(N, uv, (t.rg*2.-1.)*(tread?.9:.45));
    rough = .78 + .2*t.b; albedo *= .75 + .5*t.a;
    if(!tread){ float band = smoothstep(.006,.0,abs(r-.335)-.009); float txt = step(.45, fract(ang*.955))*step(.3,vnoise(vec2(ang*38.,r*70.)));
      albedo = mix(albedo, vec3(.75,.5,.02), band*step(.2, fract(ang*.64)));
      albedo = mix(albedo, vec3(.55), smoothstep(.005,0.,abs(r-.29)-.014)*txt*.8); rough = mix(rough,.55,band); }
  } else if(m==M_VISOR){ rough = .03; metal = .92; coat = 0.;
  } else if(m==M_EMIT){ emis = albedo*4.; albedo *= .2;
  } else if(m==M_BRAKE){ emis = vec3(1.,.02,.01)*(.7 + 11.*vTint.a); albedo = vec3(.1,0.,0.); rough=.2;
  } else if(m==M_HEADLAMP){ emis = vec3(1.,.93,.8)*(1. + 3.2*uNight); albedo = vec3(.3); rough=.1;
  } else if(m==M_LED){ emis = (vTint.rgb*2.6 + .15)*(.35+.65*uNight); albedo = vec3(.05); rough=.2;
  } else if(m==M_DISC){ metal = .8; rough = .5; emis = vec3(1.,.22,.03)*vTint.a*vTint.a*6.;
    albedo *= .8 + .4*vnoise(vec2(length(vObj.yz)*140., 0.));
  } else if(m==M_ROAD){
    float lat = vCol.r, along = vCol.g, W = uRoadW;
    vec2 uv = vW.xz/2.1; vec4 t = mapAt(0, uv), t2 = mapAt(0, vec2(vW.z, -vW.x)/13. + .37);
    albedo = uRoadAlbedo*(.6 + .8*t.a)*(.75 + .5*fbm2(vW.xz*.11))*(.85+.3*t2.a);
    rough = .72 + .26*t.b;
    float aa = max(fwidth(lat), 1e-3), al = max(fwidth(along), 1e-3);
    float groove = exp(-pow((abs(lat - 1.6*sin(along*.021)) - 1.7)/1.3, 2.))*(.6+.4*vnoise(vec2(lat*5., along*.06)));
    albedo *= 1. - .34*groove; rough -= .12*groove;
    float line = smoothstep(aa,-aa, abs(abs(lat)-(W-1.)) - .2);
    line = max(line, smoothstep(aa,-aa, abs(lat)-.16)*step(fract(along/10.), .45));
    float grid = step(along, uRoadLen) * step(uRoadLen-34., along) * step(abs(abs(lat)-3.4), 1.5) * smoothstep(al,-al, abs(fract((uRoadLen-along)/7.)-.9)*7.-.15);
    line = max(line, grid);
    float wear = .72 + .28*smoothstep(.25,.6, vnoise(vW.xz*3.1) + .3*vnoise(vW.xz*17.));
    albedo = mix(albedo, vec3(.62)*wear, line); rough = mix(rough, .55, line);
    if(along < 3.2){ float ck = mod(floor(lat/.8) + floor(along/.8), 2.); albedo = mix(vec3(.02), vec3(.7), ck)*wear; rough = .5; }
    float nstr = 1.;
    float wn = fbm2(vW.xz*.047 + 3.) + .16*smoothstep(W*.35, W, abs(lat)) + .05*(t.a-.5);
    float damp = smoothstep(.66-uWet*.34, .80-uWet*.34, wn)*step(.01,uWet);
    float pud = smoothstep(.80-uWet*.30, .825-uWet*.30, wn)*step(.12,uWet);
    albedo *= 1. - .45*damp - .25*pud; rough = mix(rough, .22 + .2*t.b, damp); rough = mix(rough, .025, pud); nstr *= (1.-.5*damp)*(1.-pud);
    N = perturb(N, uv, (t.rg*2.-1.)*.42*nstr*(1.-.6*smoothstep(15.,70.,dist)));
    N = perturb(N, vec2(vW.z,-vW.x)/13.+.37, (t2.rg*2.-1.)*.18*nstr);
  } else if(m==M_KERB){
    vec4 t = mapAt(6, wUv*.6); N = perturb(N, wUv*.6, (t.rg*2.-1.)*.8); albedo *= .6 + .8*t.a; rough = .55 + .3*t.b;
  } else if(m==M_TERRAIN){
    int layer = uGroundLayer;
    vec2 uv = vW.xz/3.6; vec4 t = mapAt(layer, uv), t2 = mapAt(layer, vec2(vW.z,-vW.x)/19.+.21);
    float macro = fbm2(vW.xz*.035), patchy = smoothstep(.45,.7, fbm2(vW.xz*.013+9.));
    albedo *= (.45+1.1*t.a)*(.7+.6*t2.a)*(.72+.56*macro);
    albedo = mix(albedo, albedo*vec3(1.55,1.15,.6), patchy*.6);
    N = perturb(N, uv, (t.rg*2.-1.)*.9*(1.-smoothstep(30.,90.,dist)));
    float slope = 1.-Ng.y;
    if(slope>.08){ vec4 r = mapAt(4, wUv/7.); float k = smoothstep(.1,.28,slope); albedo = mix(albedo, vec3(.16,.11,.08)*(.5+r.a), k); N = perturb(N, wUv/7., (r.rg*2.-1.)*k); }
    rough = .93;
  } else if(m==M_ROCK){
    float s = dist>250. ? 1./38. : 1./4.5; vec2 uv = wUv*s; vec4 t = mapAt(4, uv); N = perturb(N, uv, (t.rg*2.-1.)*1.2);
    float strata = .78 + .3*vnoise(vec2(vW.y*.32 + 2.*fbm2(vW.xz*.03), 0.)) + .14*vnoise(vec2(vW.y*1.7,1.));
    albedo *= (.45+1.1*t.a)*strata; ao = mix(.6,1.,t.a); rough = .9;
  } else if(m==M_BARK){
    vec2 uv = vec2((vObj.x+vObj.z)*1.6, vObj.y*.55); vec4 t = mapAt(5, uv); N = perturb(N, uv, (t.rg*2.-1.)); albedo *= .4+1.2*t.a; rough = .9;
  } else if(m==M_FOLIAGE || m==M_GRASS){
    rough = .72; trans = m==M_GRASS ? .5 : .7;
    ao = m==M_GRASS ? clamp(.35 + vObj.y*2.4, 0., 1.) : clamp(.45 + .55*smoothstep(.2,1.6,length(vObj.xz)) , 0., 1.);
    albedo *= .78 + .44*fract(vTint.a*13.7);
  } else if(m==M_CLOTH || m==M_ARM){ rough = .88;
    vec2 uv = objUv*4.; vec4 t = mapAt(9, uv); N = perturb(N, uv, (t.rg*2.-1.)*.5*(1.-smoothstep(8.,20.,dist)));
  } else if(m==M_SKIN){ rough = .6; trans = .12;
  } else if(m==M_CONCRETE){
    vec2 uv = wUv/2.4; vec4 t = mapAt(6, uv); N = perturb(N, uv, (t.rg*2.-1.)*.8); albedo *= (.55+.9*t.a)*(.8+.4*vnoise(vec2(wUv.x*.7, wUv.y*.18))); rough = .8 + .2*t.b;
  } else if(m==M_FENCE){ metal = .7; rough = .45;
  } else if(m==M_SIGN){
    float panel = floor(mod(vTint.a, 8.));
    vec2 uv = vec2(vObj.x/6. + .5, clamp((vObj.y-.55)/1.5, 0., 1.));
    if(vObjN.z < 0.) uv.x = 1.-uv.x;
    vec2 a = vec2((mod(panel,2.) + clamp(uv.x,.004,.996))/2., (floor(panel/2.) + 1. - clamp(uv.y,.01,.99))/4.);
    albedo = texture(uSigns, a).rgb; rough = .42; emis = albedo*.35*uNight;
  } else if(m==M_FLAG){ rough = .8; trans = .5;
  } else { vec4 t = mapAt(6, wUv*.8); N = perturb(N, wUv*.8, (t.rg*2.-1.)*.3); rough = .62; albedo *= .85+.3*t.a; }

  /* specular anti-aliasing: widen the lobe where the normal changes quickly */
  vec3 dn = fwidth(N); float var_ = dot(dn,dn);
  rough = clamp(sqrt(rough*rough + min(var_*.25, .12)), .025, 1.);

  float NoV = clamp(dot(N,V), 1e-3, 1.);
  float a = max(rough*rough, .0015);
  vec3 f0 = mix(vec3(f0d), albedo, metal), diffC = albedo*(1.-metal);

  /* sun */
  float NoL = max(dot(N,uSunDir), 0.), gNoL = dot(Ng,uSunDir);
  float sh = (gNoL > -.05 || trans>0.) ? sunShadow(vW, Ng, dist) : 0.;
  if(uCloudShadow>0.){ vec2 q = vW.xz + uSunDir.xz/max(uSunDir.y,.15)*(520.-vW.y) + vec2(uTime*6.,uTime*2.);
    float cd = textureLod(uNoise3, vec3(q*.00062, .35), 0.).r; sh *= 1. - .55*uCloudShadow*smoothstep(1.02-uCloudCover, 1.16-uCloudCover, cd); }
  vec3 H = normalize(V+uSunDir); float NoH = clamp(dot(N,H),0.,1.), VoH = clamp(dot(V,H),0.,1.);
  vec3 F = F_Schlick(f0, VoH);
  vec3 direct = (diffC*(1.-F)/PI + min(D_GGX(NoH,a)*V_Smith(NoV,NoL,a), 40.)*F)*uSunE*NoL*sh;
  if(trans>0.) direct += albedo*uSunE*sh*trans*(.10 + .55*pow(max(dot(-V,uSunDir),0.),4.))/PI;

  /* indirect: sky irradiance, baked sky visibility and bounce */
  float skyVis = 1.; vec3 bounce = vec3(0.);
  if(uGIOn>0.){ vec2 g = (vW.xz + Ng.xz*1.2 - uGIRect.xy)/uGIRect.zw;
    if(g.x>0. && g.x<1. && g.y>0. && g.y<1.){ vec4 gi = texture(uGI, g); float fade = 1.-smoothstep(1.5, 9., vW.y);
      skyVis = mix(1., gi.a, fade); bounce = gi.rgb*fade*(1.-.55*max(N.y,0.)); } }
  vec3 amb = diffC*(texture(uIrr, N).rgb*skyVis + bounce)*ao;

  vec3 R = reflect(-V, N);
  float specOcc = mix(mix(.25,1.,skyVis), 1., clamp(R.y*2.,0.,1.));
  float jit = ign(gl_FragCoord.xy);
  vec3 env = textureLod(uEnv, R, rough*(uEnvMips-1.)).rgb*specOcc;
  float ssrW = uSSR*(1.-smoothstep(.16,.36,rough));
  if(ssrW>0. && coat==0. && dist<120.){ vec4 s = traceSSR(vW + Ng*.03, R, jit); env = mix(env, s.rgb, s.a*ssrW); }
  vec2 ab = envBRDF(rough, NoV);
  vec3 spec = env*(f0*ab.x + ab.y)*ao;

  vec3 ccol = vec3(0.);
  if(coat>0.){
    vec3 Nc = Ng; float NcV = clamp(dot(Nc,V),1e-3,1.), NcL = max(dot(Nc,uSunDir),0.), NcH = clamp(dot(Nc,H),0.,1.);
    float Fc = (.04 + .96*pow(1.-NcV,5.))*coat;
    vec3 Rc = reflect(-V,Nc); vec3 ec = textureLod(uEnv, Rc, .4).rgb*mix(mix(.25,1.,skyVis),1.,clamp(Rc.y*2.,0.,1.));
    if(uSSR>0.){ vec4 s = traceSSR(vW + Ng*.03, Rc, jit); ec = mix(ec, s.rgb, s.a); }
    ccol = ec*Fc + min(D_GGX(NcH,.012)*V_Smith(NcV,NcL,.012),60.)*(.04+.96*pow(1.-VoH,5.))*uSunE*NcL*sh*coat;
    direct *= 1.-Fc; amb *= 1.-Fc; spec *= 1.-Fc;
  }

  /* local lights: the player's headlights and brake light */
  vec3 local = vec3(0.);
  if(uHeadOn>0.){ vec3 L = uHeadPos - vW; float d = length(L); L /= d;
    float cone = smoothstep(.82,.97, dot(-L, uHeadDir)); float att = cone*smoothstep(60.,4.,d)/(1.+d*d*.012);
    if(att>0. && uIsCar<.5){ vec3 h = normalize(V+L); float nl = max(dot(N,L),0.);
      local += (diffC/PI + min(D_GGX(max(dot(N,h),0.),max(a,.04))*V_Smith(NoV,nl,a),20.)*F_Schlick(f0,max(dot(V,h),0.)))*vec3(1.,.9,.72)*14.*att*nl*uHeadOn; } }
  if(uTail>0. && uIsCar<.5){ vec3 L = uTailPos - vW; float d2 = dot(L,L); local += diffC*vec3(1.,.02,.01)*uTail*max(dot(N,L*inversesqrt(d2)),0.)*1.6/(1.+d2); }

  vec3 indirect = amb + spec;
  vec3 col = direct + indirect + ccol + local + emis;
  float lum = dot(col, vec3(.2126,.7152,.0722));
  float ambFrac = clamp(dot(amb, vec3(.2126,.7152,.0722))/max(lum,1e-4), 0., 1.);
  oColor = vec4(col, ambFrac*.45 + (uIsCar>.5 ? .5 : 0.));
}`;

const SKY_VS = HEAD + `out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1., .9999999, 1.); }`;
const SKY_FS = HEAD + SKY + `
in vec2 vUv; out vec4 o; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uDisk;
void main(){
  vec4 p = uInvVP*vec4(vUv*2.-1., 1., 1.); vec3 d = normalize(p.xyz/p.w - uCam);
  vec3 c = skyRadiance(d);
  c += uSunE*smoothstep(.99993,.99997,dot(d,uSunDir))*3.*uDisk;
  o = vec4(c, 0.);
}`;

/* ---------- screen-space passes ---------- */
const DEPTHFN = `uniform vec2 uNearFar; float linDepth(float d){ float n=uNearFar.x, f=uNearFar.y; return 2.*n*f/(f+n-(d*2.-1.)*(f-n)); }`;

const SSAO_FS = HEAD + NOISE + DEPTHFN + `
in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform mat4 uProj; uniform vec2 uTexel;
vec3 vpos(vec2 u){ float z = linDepth(textureLod(uDepth,u,0.).r); return vec3((u*2.-1.)*z/vec2(uProj[0][0],uProj[1][1]), -z); }
void main(){
  vec3 P = vpos(vUv); if(-P.z > 140.){ o = vec4(1.); return; }
  vec3 r = vpos(vUv+vec2(uTexel.x,0.))-P, l = P-vpos(vUv-vec2(uTexel.x,0.)), u = vpos(vUv+vec2(0.,uTexel.y))-P, d = P-vpos(vUv-vec2(0.,uTexel.y));
  vec3 N = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
  float rad = clamp(.35 - P.z*.025, .4, 1.6);
  float ang = 6.2832*(mod(gl_FragCoord.x,4.)*4.+mod(gl_FragCoord.y,4.))/16.;
  vec2 pr = vec2(uProj[0][0],uProj[1][1])*.5*rad/(-P.z);
  float occ = 0.;
  for(int i=0;i<12;i++){ float k = (float(i)+.5)/12., a = ang + float(i)*2.39996;
    vec3 v = vpos(vUv + vec2(cos(a),sin(a))*pr*sqrt(k)) - P; float dd = dot(v,v);
    occ += max(dot(v,N) + P.z*.002 - .02, 0.)/(dd+.04)*(1.-smoothstep(rad*rad, rad*rad*3., dd)); }
  float ao = clamp(1. - occ*rad*.2, 0., 1.);
  o = vec4(vec3(mix(ao*ao, 1., smoothstep(80.,140.,-P.z))), 1.);
}`;

/* ray-marched height fog with sun shafts through the shadow map */
const FOG_FS = HEAD + NOISE + DEPTHFN + CSM + `
in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform mat4 uInvVP; uniform vec3 uCam, uSunDir, uSunE, uAmbFog; uniform float uFog; uniform int uSteps;
void main(){
  float d = texture(uDepth,vUv).r; vec4 p = uInvVP*vec4(vUv*2.-1., d*2.-1., 1.); vec3 w = p.xyz/p.w, v = w-uCam;
  float len = length(v); vec3 rd = v/len; len = min(len, 170.);
  float c = max(dot(rd,uSunDir),0.), phase = .05 + .55*pow(c,8.) + .5*pow(c,40.);
  float jit = (mod(gl_FragCoord.x,4.)*4.+mod(gl_FragCoord.y,4.)+.5)/16.;
  float T = 1.; vec3 S = vec3(0.); float prev = 0.;
  for(int i=0;i<uSteps;i++){
    float k = (float(i)+jit)/float(uSteps), t = len*k*(.35+.65*k), ds = max(t-prev, 0.); prev = t;
    vec3 q = uCam + rd*t;
    float dens = uFog*exp(-max(q.y,0.)*.11);
    float lit = 1.; int cas = t < uCascade.x ? 0 : t < uCascade.y ? 1 : 2;
    vec4 s = uSunVP[cas]*vec4(q,1.); vec3 sp = s.xyz*.5+.5;
    if(all(greaterThan(sp.xy,vec2(0.))) && all(lessThan(sp.xy,vec2(1.))) && sp.z<1.) lit = texture(uShadow, vec4(sp.xy, float(cas), sp.z-.001));
    float a = 1.-exp(-dens*ds);
    S += T*a*(uSunE*phase*lit*.55 + uAmbFog); T *= 1.-a;
  }
  o = vec4(S, T);
}`;

/* volumetric clouds, temporally accumulated */
const CLOUD_FS = HEAD + NOISE + SKY + `
in vec2 vUv; out vec4 o; uniform mat4 uInvVP, uPrevVP; uniform vec3 uCam; uniform float uTime, uCover, uFrame, uBlend; uniform int uSteps; uniform sampler3D uNoise3; uniform sampler2D uHist;
const float H0 = 420., H1 = 860.;
float density(vec3 p, bool fine){
  float h = (p.y-H0)/(H1-H0); if(h<0.||h>1.) return 0.;
  vec3 q = p + vec3(uTime*6., 0., uTime*2.);
  float weather = textureLod(uNoise3, vec3(q.xz*.00017, .71), 0.).r;
  float base = textureLod(uNoise3, q*.00062, 0.).r;
  float prof = smoothstep(0.,.12,h)*smoothstep(1.,.35,h);
  float d = base*prof + (weather-.55)*.45 - (1.-uCover); if(d<=0.) return 0.;
  if(fine){ vec3 n = textureLod(uNoise3, q*.0043, 0.).gba; d -= (n.x*.6+n.y*.3+n.z*.1)*.16*(1.-d); }
  return clamp(d*2.6, 0., 1.);
}
void main(){
  vec4 pp = uInvVP*vec4(vUv*2.-1., 1., 1.); vec3 rd = normalize(pp.xyz/pp.w - uCam);
  vec4 res = vec4(0.,0.,0.,1.);
  if(rd.y > .006){
    float t0 = (H0-uCam.y)/rd.y, t1 = (H1-uCam.y)/rd.y; t1 = min(t1, t0+2600.);
    if(t0 < 16000.){
      float ds = (t1-t0)/float(uSteps), t = t0 + ds*fract(ign(gl_FragCoord.xy) + uFrame*.61803);
      float c = dot(rd,uSunDir);
      float g1 = .55, g2 = -.2, hg = mix((1.-g1*g1)/pow(1.+g1*g1-2.*g1*c,1.5), (1.-g2*g2)/pow(1.+g2*g2-2.*g2*c,1.5), .4)/(4.*3.14159);
      float T = 1.; vec3 S = vec3(0.);
      for(int i=0;i<uSteps && T>.02;i++){
        vec3 p = uCam + rd*t; float d = density(p, true);
        if(d>0.){
          float od = 0.; for(int j=1;j<=4;j++){ od += density(p + uSunDir*float(j*j)*16., false)*float(j)*28.; }
          float sun = exp(-od*.022) + .25*exp(-od*.004);
          float h = (p.y-H0)/(H1-H0);
          vec3 amb = mix(uHazeCol*.55, uZenith*1.3 + uHorizon*.25, h) + .03;
          vec3 lum = uSunE*sun*(hg*1.9+.06) + amb;
          float a = 1.-exp(-d*ds*.02);
          S += T*a*lum; T *= 1.-a;
        }
        t += ds;
      }
      float far = exp(-t0*.000135);
      res = vec4(mix(skyRadiance(rd)*(1.-T), S, far), T);
    }
  }
  /* reuse last frame: clouds are far away, so only the camera's rotation matters */
  vec4 pc = uPrevVP*vec4(rd, 0.);
  if(pc.w>0.){ vec2 u = pc.xy/pc.w*.5+.5; if(all(greaterThan(u,vec2(0.))) && all(lessThan(u,vec2(1.)))) res = mix(texture(uHist,u), res, uBlend); }
  o = res;
}`;

const COMPOSITE_FS = HEAD + NOISE + SKY + DEPTHFN + `
in vec2 vUv; out vec4 o; uniform sampler2D uScene, uDepth, uAO, uFogTex, uCloud; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 uHalfTexel; uniform float uHazeK, uAOOn, uFogOn, uCloudOn;
void main(){
  vec4 sc = texture(uScene, vUv); float d = texture(uDepth, vUv).r, z = linDepth(d);
  float car = step(.49, sc.a), amb = (sc.a - car*.5)/.45;
  vec3 col = sc.rgb;
  vec4 p = uInvVP*vec4(vUv*2.-1., d*2.-1., 1.); vec3 v = p.xyz/p.w - uCam; float len = length(v); vec3 rd = v/len;
  bool isSky = d > .999999;
  float ws = 0., aos = 0.; vec4 fg = vec4(0.);
  for(int i=-2;i<2;i++) for(int j=-2;j<2;j++){
    vec2 u = vUv + (vec2(float(i),float(j))+.5)*uHalfTexel;
    float w = 1./(.02 + abs(linDepth(textureLod(uDepth,u,0.).r)-z)/(.04*z+.1));
    ws += w; aos += textureLod(uAO,u,0.).r*w; fg += textureLod(uFogTex,u,0.)*w;
  }
  aos /= ws; fg /= ws;
  if(!isSky && uAOOn>0.) col *= mix(1., aos, clamp(amb*1.25+.12, 0., 1.));
  if(isSky && uCloudOn>0.){ vec4 c = texture(uCloud, vUv); col = col*c.a + c.rgb; }
  if(!isSky){
    /* aerial perspective: distance fades into the colour of the sky behind it */
    float h = 1.-exp(-max(len-70.,0.)*uHazeK*exp(-max(uCam.y+rd.y*len*.5,0.)*.006));
    col = mix(col, skyRadiance(normalize(vec3(rd.x, max(rd.y,.02)+.02, rd.z))), min(h,.92));
  }
  if(uFogOn>0.) col = col*fg.a + fg.rgb;
  o = vec4(col, car);
}`;

const DOWN_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 d){ vec3 c = textureLod(uTex, vUv+d*uTexel, 0.).rgb; if(uFirst>0.){ c = min(c, vec3(24.)); float l = max(c.r,max(c.g,c.b)); float k = clamp(l-.9, 0., .8); c *= max(k*k/3.2, l-1.3)/max(l,1e-4); } return c; }
void main(){
  vec3 c = s(vec2(0))*.125 + (s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125
    + (s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125 + (s(vec2(0,-2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2)))*.0625;
  o = vec4(c,1.);
}`;
const UP_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0.);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ float w = (i==0?2.:1.)*(j==0?2.:1.); c += textureLod(uTex, vUv+vec2(i,j)*uTexel, 0.).rgb*w; }
  o = vec4(c/16.*.82, 1.);
}`;

const FINAL_FS = HEAD + NOISE + `
in vec2 vUv; out vec4 o; uniform sampler2D uHdr, uBloom, uDepth; uniform mat4 uInvVP, uPrevVP; uniform float uExposure, uBlur, uBloomK, uNitro, uSpeed, uSat;
vec3 aces(vec3 v){
  v = mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777)*v;
  v = (v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602)*v, 0., 1.);
}
void main(){
  vec4 base = texture(uHdr, vUv); vec3 c = base.rgb;
  if(uBlur>0. && base.a<.5){
    float d = texture(uDepth,vUv).r; vec4 p = uInvVP*vec4(vUv*2.-1., d*2.-1., 1.); vec4 q = uPrevVP*vec4(p.xyz/p.w, 1.);
    vec2 v = (vUv - (q.xy/q.w*.5+.5))*uBlur; float l = length(v); if(l>.03) v *= .03/l;
    if(l>.0008){ float j = ign(gl_FragCoord.xy)-.5, ws = 1.; for(int i=0;i<12;i++){ vec4 s = texture(uHdr, vUv + v*((float(i)+j)/11.-.5)); float w = 1.-step(.5,s.a); c += s.rgb*w; ws += w; } c /= ws; }
  }
  vec2 cc = vUv-.5;
  if(uNitro>0.){ vec2 v = cc*dot(cc,cc)*.016*uNitro; c.r = mix(c.r, texture(uHdr, vUv+v).r, .6); c.b = mix(c.b, texture(uHdr, vUv-v).b, .6); }
  c += texture(uBloom, vUv).rgb*uBloomK;
  c *= uExposure;
  c = aces(c);
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = mix(vec3(l), c, uSat);
  c *= 1. - dot(cc,cc)*(.38 + .25*uSpeed);
  c += vec3(.002,.01,.035)*uNitro*smoothstep(.18,.5,dot(cc,cc));
  c = mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(.0031308, c));
  o = vec4(c + (ign(gl_FragCoord.xy)-.5)/255., 1.);
}`;

/* ---------- particles and skid marks ---------- */
const PART_VS = HEAD + `
layout(location=0) in vec4 aPosSize; layout(location=1) in vec4 aCol; layout(location=2) in vec4 aVelKind;
uniform mat4 uView, uProj; out vec2 vUv; out vec4 vCol; out float vKind, vZ, vSeed;
void main(){
  vec2 q = vec2(gl_VertexID&1, gl_VertexID>>1)*2.-1.;
  vec4 c = uView*vec4(aPosSize.xyz,1.); float kind = floor(aVelKind.w), size = aPosSize.w;
  if(kind==1.){ vec3 vv = mat3(uView)*aVelKind.xyz; vec2 dir = normalize(vv.xy+1e-5); float len = size + length(vv.xy)*.022;
    c.xy += dir*q.x*len + vec2(-dir.y,dir.x)*q.y*size*.35; }
  else { float a = fract(aVelKind.w)*6.2832; mat2 r = mat2(cos(a),sin(a),-sin(a),cos(a)); c.xy += r*q*size; }
  vUv = q; vCol = aCol; vKind = kind; vZ = -c.z; vSeed = fract(aVelKind.w);
  gl_Position = uProj*c;
}`;
const PART_FS = HEAD + DEPTHFN + `
in vec2 vUv; in vec4 vCol; in float vKind, vZ, vSeed; out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes; uniform sampler3D uNoise3;
void main(){
  float r = length(vUv), zs = linDepth(texture(uDepth, gl_FragCoord.xy/uRes).r), soft = clamp((zs - vZ)/(vKind==0.?.9:.08), 0., 1.), a;
  if(vKind==0.){ float n = texture(uNoise3, vec3(vUv*.32 + vSeed, vSeed*3.)).r; a = smoothstep(1.,.1, r + (.32-n)*1.3); soft *= clamp((vZ-.8)/2.5,0.,1.); }
  else if(vKind==2.){ if(abs(vUv.x)+abs(vUv.y)*.8 > .9) discard; a = 1.; }
  else a = pow(clamp(1.-r,0.,1.), 1.6);
  a *= vCol.a*soft; if(a<.003) discard;
  bool add = vKind==1. || vKind==3.;
  o = vec4(vCol.rgb*a, add ? 0. : a);
}`;

const SKID_VS = HEAD + `layout(location=0) in vec4 aPos; uniform mat4 uViewProj; out float vA; out vec2 vP; void main(){ vA = aPos.w; vP = aPos.xz; gl_Position = uViewProj*vec4(aPos.xyz,1.); }`;
const SKID_FS = HEAD + NOISE + `in float vA; in vec2 vP; out vec4 o; void main(){ o = vec4(vec3(.004), vA*(.45+.4*vnoise(vP*9.))); }`;

/* ---------- baking: material maps, cloud noise, environment, indirect light ---------- */
/* each layer: RG normal xy, B roughness variation, A albedo factor */
const MATGEN_FS = HEAD + NOISE + `
in vec2 vUv; out vec4 o; uniform int uLayer; uniform float uSize;
float h2(vec2 p, vec2 per){ return hash12(mod(p,per) + float(uLayer)*19.3); }
float pn(vec2 u, vec2 per){ vec2 p=u*per, i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,per),h2(i+vec2(1,0),per),f.x), mix(h2(i+vec2(0,1),per),h2(i+vec2(1,1),per),f.x), f.y); }
/* tileable cellular noise: nearest, second nearest, cell random */
vec3 cells(vec2 u, float n){ vec2 p=u*n, i=floor(p); float a=9., b=9., id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y); vec2 q=c+vec2(h2(c,vec2(n)), h2(c+37.,vec2(n))); float d=length(q-p); if(d<a){b=a;a=d;id=h2(c+71.,vec2(n));} else if(d<b) b=d; }
  return vec3(a,b,id); }
vec3 surf(vec2 u){ /* height, roughness, albedo */
  if(uLayer==0){ vec3 c=cells(u,56.), f=cells(u,150.); vec3 k=cells(u + (vec2(pn(u,vec2(9)),pn(u+.5,vec2(9)))-.5)*.09, 4.);
    float stone = smoothstep(.55,.2,c.x)*(.6+.4*c.z), crack = smoothstep(.022,.0,k.y-k.x)*smoothstep(.55,.75,pn(u,vec2(5)));
    float h = stone*.55 + smoothstep(.6,.1,f.x)*.25 + pn(u,vec2(12))*.2 - crack*.9;
    float al = .42 + stone*(c.z-.3)*.55 + (f.z>.93?.32:0.) + (pn(u,vec2(256))-.5)*.3 - crack*.35;
    return vec3(h*.0125, .5 + .5*(1.-stone) + (c.z-.5)*.4, al); }
  if(uLayer==1){ vec2 p=u*8., i=floor(p), f=fract(p); float over = mod(i.x+i.y,4.)<2. ? 1. : 0.;
    float across = over>0. ? f.y : f.x, along = over>0. ? f.x : f.y;
    float bulge = sin(across*3.14159); float strand = sin(across*3.14159*9.);
    return vec3((bulge*.5 + .06*strand + .12*sin(along*3.14159))*.004, over, .25 + .45*over*bulge + .12*(1.-over)*bulge + .05*strand); }
  if(uLayer==2){ float n=pn(u,vec2(8)), m=pn(u,vec2(32)), f=pn(u,vec2(128)); vec3 c=cells(u + (pn(u,vec2(24))-.5)*.02, 38.);
    float blade = smoothstep(.5,.0,c.x); return vec3((blade*.6 + f*.3 + m*.4)*.02, .5, .22 + .3*blade*c.z + .3*f + .18*n + .1*m); }
  if(uLayer==3){ float n=pn(u,vec2(6)), f=pn(u,vec2(200)); vec3 c=cells(u,30.); float peb = smoothstep(.22,.12,c.x)*step(.62,c.z);
    float rip = sin((u.x*14. + pn(u,vec2(5))*2.4)*6.2832)*.5+.5;
    return vec3((peb*1.2 + rip*.35 + f*.15)*.014, .5, .5 + (n-.5)*.3 + (f-.5)*.35 + peb*(fract(c.z*9.)-.55)*.8 + rip*.06); }
  if(uLayer==4){ vec3 c=cells(u+(vec2(pn(u,vec2(6)),pn(u+.3,vec2(6)))-.5)*.14, 6.), d=cells(u,19.);
    float h = smoothstep(0.,.22,c.y-c.x)*.6 + c.z*.25 + smoothstep(0.,.2,d.y-d.x)*.2 + pn(u,vec2(48))*.18 + pn(u,vec2(128))*.07;
    return vec3(h*.09, .5, .2 + h*.55 + (c.z-.5)*.2); }
  if(uLayer==5){ float w = pn(u,vec2(6,3))*1.4; float r = abs(fract(u.x*9. + w + pn(u,vec2(12,6))*.6)-.5)*2.;
    float h = smoothstep(.05,.6,r)*.7 + pn(u,vec2(64,16))*.3; return vec3(h*.035, .5, .15 + h*.65); }
  if(uLayer==6){ float a=pn(u,vec2(5)), b=pn(u,vec2(20)), f=pn(u,vec2(160)); vec3 c=cells(u,44.); float pit=smoothstep(.2,.08,c.x)*step(.75,c.z);
    return vec3((a*.2 + b*.25 + f*.2 - pit*.8)*.006, .3 + b*.5, .5 + (a-.5)*.4 + (b-.5)*.2 + (f-.5)*.18 - pit*.2); }
  if(uLayer==7){ float s = pn(u,vec2(3,220)), s2 = pn(u,vec2(9,480)); return vec3((s*.6+s2*.4)*.0012, s*.7 + pn(u,vec2(7))*.3, .5); }
  if(uLayer==8){ /* body panels: seams and rivets */
    vec2 p = u*vec2(2.,3.); vec2 cell = floor(p); p.x += .5*mod(cell.y,2.)*h2(cell,vec2(2,3)); vec2 f = fract(p);
    float seam = smoothstep(.018,.006, min(min(f.x,1.-f.x)/2., min(f.y,1.-f.y)/3.));
    vec2 r = vec2(fract(u.x*16.)-.5, (min(f.y,1.-f.y)-.09)/3.*16.); float rivet = smoothstep(.2,.12,length(r));
    return vec3(-seam*.008 + rivet*.004, .5, 1.-seam*.7-rivet*.15); }
  if(uLayer==9){ vec2 p=u*64.; float a = sin(p.x*3.14159)*sin(p.y*3.14159); return vec3(a*.0016 + pn(u,vec2(128))*.0012, .5, .5 + .1*a); }
  /* tyre tread: fine grain with three grooves and marbles picked up from the road */
  float x = fract(u.x); float groove = smoothstep(.025,.012,abs(x-.25)) + smoothstep(.025,.012,abs(x-.5)) + smoothstep(.025,.012,abs(x-.75));
  vec3 c = cells(u,40.); float marb = smoothstep(.34,.18,c.x)*step(.83,c.z);
  return vec3(-groove*.012 + marb*.004 + pn(u,vec2(180))*.0016, pn(u,vec2(24)), .48 + marb*.3 - groove*.25 + (pn(u,vec2(90))-.5)*.25);
}
void main(){
  float e = 1./uSize; vec3 s = surf(vUv);
  float dx = surf(vUv+vec2(e,0)).x - surf(vUv-vec2(e,0)).x, dy = surf(vUv+vec2(0,e)).x - surf(vUv-vec2(0,e)).x;
  vec3 n = normalize(vec3(-dx/(2.*e), -dy/(2.*e), 1.));
  o = vec4(n.xy*.5+.5, clamp(s.y,0.,1.), clamp(s.z,0.,1.));
}`;

/* tileable 3D noise: R = Perlin-Worley (cloud shape), GBA = Worley octaves (erosion) */
const NOISE3_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform float uZ;
vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float perlin(vec3 p, float per){ vec3 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); float v[8];
  for(int k=0;k<8;k++){ vec3 c=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 g = h33(mod(i+c,per)+1.7)*2.-1.; v[k]=dot(g,f-c); }
  return mix(mix(mix(v[0],v[1],u.x), mix(v[2],v[3],u.x), u.y), mix(mix(v[4],v[5],u.x), mix(v[6],v[7],u.x), u.y), u.z); }
float worley(vec3 p, float per){ vec3 i=floor(p), f=fract(p); float d=9.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 c=vec3(x,y,z); vec3 q=c+h33(mod(i+c,per))-f; d=min(d,dot(q,q)); }
  return 1.-clamp(sqrt(d),0.,1.); }
void main(){
  vec3 p = vec3(vUv, uZ);
  float pf = 0., a = .5, fr = 4.; for(int k=0;k<4;k++){ pf += a*perlin(p*fr, fr); a *= .5; fr *= 2.; }
  pf = clamp(pf*.9+.5, 0., 1.);
  float w1 = worley(p*4.,4.), w2 = worley(p*8.,8.), w3 = worley(p*16.,16.);
  float wf = w1*.625 + w2*.25 + w3*.125;
  float pw = clamp((pf - (1.-wf)*.55)/(1.-(1.-wf)*.55), 0., 1.);
  o = vec4(pw, w2*.625+w3*.375, w3, worley(p*24.,24.));
}`;

const CUBEDIR = `uniform int uFace; vec3 cubeDir(vec2 uv){ vec2 c = uv*2.-1.;
  vec3 d = uFace==0?vec3(1,-c.y,-c.x): uFace==1?vec3(-1,-c.y,c.x): uFace==2?vec3(c.x,1,c.y): uFace==3?vec3(c.x,-1,-c.y): uFace==4?vec3(c.x,-c.y,1):vec3(-c.x,-c.y,-1);
  return normalize(d); }`;
/* GGX prefilter of the captured environment (specular) and cosine convolution (diffuse) */
const FILTER_FS = HEAD + CUBEDIR + `
in vec2 vUv; out vec4 o; uniform samplerCube uSrc; uniform float uRough, uSrcSize; uniform int uDiffuse;
float vdc(uint b){ b=(b<<16u)|(b>>16u); b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u); b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return float(b)*2.3283064365386963e-10; }
void main(){
  vec3 N = cubeDir(vUv), up = abs(N.y)<.99?vec3(0,1,0):vec3(1,0,0), T = normalize(cross(up,N)), B = cross(N,T);
  const int S = 96; vec3 sum = vec3(0.); float w = 0.;
  for(int i=0;i<S;i++){
    vec2 x = vec2(float(i)/float(S), vdc(uint(i))); float ph = 6.2831853*x.x;
    if(uDiffuse==1){ float r = sqrt(x.y); vec3 L = T*cos(ph)*r + B*sin(ph)*r + N*sqrt(1.-x.y); sum += textureLod(uSrc, L, 3.).rgb; w += 1.; }
    else { float a = uRough*uRough, ct = sqrt((1.-x.y)/(1.+(a*a-1.)*x.y)), st = sqrt(1.-ct*ct);
      vec3 H = T*cos(ph)*st + B*sin(ph)*st + N*ct; vec3 L = 2.*dot(N,H)*H - N; float nl = dot(N,L);
      if(nl>0.){ sum += textureLod(uSrc, L, uRough*3.).rgb*nl; w += nl; } }
  }
  o = vec4(sum/max(w,1e-4), 1.);
}`;

/* baked global illumination for the static world: sky visibility and one sunlight bounce, from the top-down capture */
const GI_FS = HEAD + NOISE + `
in vec2 vUv; out vec4 o; uniform sampler2D uTop; uniform vec2 uExtent; uniform vec3 uSunDir, uSunE;
float H(vec2 u){ return textureLod(uTop,u,0.).a; }
float sunlit(vec2 u, float h){ vec2 dir = uSunDir.xz/max(length(uSunDir.xz),1e-3); float tanE = uSunDir.y/max(length(uSunDir.xz),1e-3);
  for(int i=1;i<=10;i++){ float d = float(i)*float(i)*.3; vec2 q = u + dir*d/uExtent; if(H(q) > h + d*tanE + .2) return 0.; } return 1.; }
void main(){
  float occ = 0.; vec3 bounce = vec3(0.);
  float rot = hash12(gl_FragCoord.xy)*6.2832;
  for(int i=0;i<10;i++){
    float a = rot + float(i)*.62832; vec2 dir = vec2(cos(a),sin(a)); float horizon = 0.;
    for(int j=0;j<6;j++){
      float d = 1.0*pow(1.75, float(j)); vec2 u = vUv + dir*d/uExtent; vec4 s = textureLod(uTop,u,0.);
      float h = s.a; horizon = max(horizon, (h-.3)/sqrt((h-.3)*(h-.3)+d*d));
      if(j<5){ float ndl = h>.5 ? max(dot(normalize(vec3(-dir.x, .35, -dir.y)), uSunDir),0.) : uSunDir.y;
        float w = h>.5 ? min(h/(d+1.),1.) : .22;
        bounce += s.rgb*ndl*w*sunlit(u,h)/(1.+d*.12); }
    }
    occ += max(horizon,0.);
  }
  o = vec4(bounce*uSunE/10./3.14159*.55, clamp(1.-occ/10.*.8, .15, 1.));
}`;
const BLUR_FS = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir;
void main(){ vec4 s = texture(uTex,vUv)*.227; for(int i=1;i<=4;i++){ float w = i==1?.194:i==2?.121:i==3?.054:.016; s += (texture(uTex,vUv+uDir*float(i))+texture(uTex,vUv-uDir*float(i)))*w; } o = s; }`;
