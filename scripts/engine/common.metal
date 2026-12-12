// Fictional engine interior. All geometry and motion are for the shot alone.
#include <metal_stdlib>
using namespace metal;
struct Params { int width, height; float time; int steps; };
typedef texture3d<float,access::sample> Field;
constant float tau = 6.2831853;
constant float3 steel = float3(.51,.71,.97);
constant float3 amber = float3(1.,.209,.023);

float noise(Field field,float3 p) {
    constexpr sampler s(coord::normalized,address::repeat,filter::linear);
    return field.sample(s,p/128.).r;
}
float hash(float2 uv) {
    float3 p = fract(uv.xyx * float3(.1031,.1030,.0973));
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float2 rotate(float2 p,float angle) {
    float c = cos(angle), s = sin(angle);
    return float2(p.x*c-p.y*s,p.x*s+p.y*c);
}
float line(float d, float w) {return exp(-abs(d)/w);}
float lens(float2 p, float scale) {
    return exp(-length(p)*scale);
}
float metalEdge(float x, float w) {
    return .09 + .16*smoothstep(-w,0.,x) + .08*line(x,2.*w)
          + .9*line(x+w,w*.23) + .33*line(x-w,w*.17)
          - .22*line(x,w*.31);
}
float fractal(Field f,float3 q) {
    float a=noise(f,q);
    q=q.yzx*2.08+5.2;
    float b=noise(f,q);
    q=q.zxy*2.13+3.7;
    float c=noise(f,q);
    q=q.yxz*2.02+1.6;
    float d=noise(f,q);
    return .511*a+.261*b+.134*c+.066*d+.028*noise(f,q*2.16);
}

float sq(float a) {return a*a;}
float bell(float z) {
    float v=saturate((z-2.56)/2.58);
    return 1.-.578*smoothstep(1.28,2.57,z)+1.636*(v*sqrt(v)*(2.186-1.186*v));
}
float strip(float d,float w) {return 1.-smoothstep(w*.8,w,abs(d));}

// Clip a ray to a finite bounding cylinder before evaluating the volume.
float2 bounds(float3 o,float3 d,float r,float nearZ,float farZ) {
    float b=dot(o.xy,d.xy),a=max(1e-7,dot(d.xy,d.xy));
    float c=dot(o.xy,o.xy)-r*r;
    float s=b*b-a*c;
    if (s<0.)return float2(1.,-1.);
    float2 hit=(-b+sqrt(s)*float2(-1.,1.))/a;
    float2 cap=(float2(nearZ,farZ)-o.z)/(abs(d.z)<1e-6?1.e-6:d.z);
    return float2(max(0.,max(hit.x,min(cap.x,cap.y))), min(hit.y,max(cap.x,cap.y)));
}

// Extend the bell in world space while preserving the painted rings and
// leaving the motion of the free plume independent of the silhouette.
constant float flareLength=1.94;
float localZ(float z) {
    float offset=saturate((z-2.56)/(2.58+flareLength));
    return z-offset*flareLength;
}
float sceneZ(float z) {return z+flareLength*saturate((z-2.56)/2.58);}
