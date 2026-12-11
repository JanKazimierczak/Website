// Original cutaway animation. The shapes and lighting are art-directed for the
// camera and depict a fictional engine. All coordinates are in screen units.
#include <metal_stdlib>
using namespace metal;
struct Params { int size; float time; int frame; int steps; };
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
float3 radiance(float heat) {
    float3 red=float3(.41,.012,.0001);
    float3 gold=float3(4.8,.47,.006);
    float3 sun=float3(16.,7.,2.26);
    return mix(mix(red,gold,smoothstep(.12,.55,heat)),sun,smoothstep(.51,1.,heat));
}

float radius(float y) {
    float bell=saturate((y+.067)/.211);
    float edge=.099-.056*smoothstep(-.17,-.066,y);
    return edge+.137*pow(bell,1.11)*(1.22-.22*bell);
}
float band(float x,float center,float width,float bevel=.00065) {
    return 1.-smoothstep(width-bevel,width,abs(x-center));
}
float inner(float y) {
    return radius(y)-.012+.006*smoothstep(-.04,.13,y);
}
float outer(float y) {
    float r=radius(y);
    r+=.018*band(y,-.284,.031,.008)+.012*band(y,-.25,.008);
    r+=.012*band(y,-.156,.006)+.009*band(y,-.067,.007);
    r+=.008*band(y,.132,.011)+.005*band(y,.045,.003);
    if(y<-.31)r=.076+.029*band(y,-.321,.01)+.016*band(y,-.355,.009);
    return r;
}

// Light cards reflected by the brushed metal and a warmer bounce off the fire.
float3 chrome(float a,float y,float heat,float grit) {
    float s=.012+.13*pow(abs(sin(a*1.35-.56)),6.)+.49*pow(abs(cos(a*2.21-.24)),14.);
    s+=1.95*pow(abs(sin(a*1.74-.94)),68.)+.32*pow(abs(cos(a*4.23+.4)),52.);
    float3 c=steel*s+float3(.95,.81,.63)*(.015+.14*pow(abs(cos(a*2.48)),14.));
    c+=amber*heat*(.061+1.12*pow(abs(cos(a*1.36+.66)),12.));
    return c*(.67+.31*grit)*(.85+.26*sin(21.*y));
}
float3 casing(float x,float y,float z,float cut,float t,float power,float flicker,Field f) {
    float r=length(float2(x,z));
    float a=atan2(x,-z);
    float grain=hash(float2(floor(540.*a),floor(3200.*y)));
    float stain=noise(f,float3(6.*a,46.*y,7.5));
    float scuff=noise(f,float3(68.*a,120.*y,6.));
    float lip=band(y,.132,.011);
    float boss=band(y,-.282,.03)+band(y,-.249,.008)+band(y,-.157,.006)
          +band(y,-.067,.007)+band(y,.045,.003)+lip;
    float border=min(min(abs(y+.157),abs(y+.067)),min(abs(y-.132),abs(y+.249)));
    float3 base=chrome(a,y,power*(.27+.8*lip),grain);
    float3 c=base;
    float grooves=fract(y*534.);
    float flute=fract(a*128./tau);
    float tiles=abs(fract(a*30./tau)-.5);
    if(y>-.24) {
        c*=.22+.27*grooves+.22*flute+.13*stain;
        c*=.24+.76*smoothstep(.0,.18,flute);
        c+=base*.6*line(flute-.21,.095);
        c*=.68+.32*scuff;
    }
    if (y>-.059) {
        c*=.54;
        c+=base*.49*line(grooves-.27,.112);
        c*=.52+.48*smoothstep(.01,.09,tiles);
    }
    if (boss>.5 || y<-.245) {
        c=base*(.55+.14*grain+.17*sin(2820.*y));
        if (abs(y+.284)<.027) {
            float slot=fract(a*56./tau);
            c*=.14+.76*slot+.95*line(slot-.89,.039);
        }
        float bolt=length(float2(tiles*.021,border));
        if (bolt < .0036) c=base*(.07+1.32*line(bolt-.003,.0005)+.7*line(bolt-.0018,.0004));
        c+=base*(line(border-.005,.00058)+line(border-.007,.00042));
        c*=.21+.79*smoothstep(.0,.0019,abs(border-.006));
        if(abs(y+.338)<.007 || abs(y+.25)<.004)c*=float3(1.34,.62,.22);
    } else {
        c*=.38+.62*smoothstep(.006,.014,border);
    }
    if (z>0. && y>-.239) {
        float rib=fract(a*96./tau+.03*sin(19.*y));
        c=(steel*(.031+.07*stain)+amber*power*(.26+.51*flicker))
         *(.22+rib*.8+.9*line(rib-.15,.044));
        c*=.25+.75*smoothstep(-.239,-.214,y);
        if(y>-.052)c*=.67+.27*cos(y*1380.);
        c+=amber*(.19+1.22*power)*line(y+.222,.003);
    }
    if(abs(x)/max(.0001,r)<cut+.003 && z<=0. && y>-.24) {
        float wall=(r-inner(y))/max(.001,outer(y)-inner(y));
        c=(steel*.42+float3(.49,.32,.21))*(.11+.13*grain+.14*grooves);
        c+=amber*(.12+power*1.41)*line(wall-.12,.21);
        c*=.17+.83*smoothstep(.07,.16,length(float2(wall-.55,(fract(y*121.)-.5)*1.1)));
        c+=float3(.98,.83,.55)*line(wall-.93,.07);
    }
    return c*(.58+.52*stain);
}

// Curved polished tubes with their own local normals, seams and collars.
void pipe(thread float3 &color,float2 p,float x,float y,float bend,float end,
          float width,float heat,float brass,float side) {
    p.x*=side;
    float2 b=p-float2(x-bend,y+bend);
    float u=length(max(b*float2(1.,-1.),float2(0.)))+min(max(b.x,-b.y),0.)-bend;
    if(p.x<x-bend && p.y>y+bend)return;
    if(p.y>end || p.x<0.)return;
    float coupling=band(p.y,end-width*1.53,width*1.48)+band(p.y,y+bend+width*1.53,width);
    float w=width*(1.+.32*coupling);
    if(abs(u)>w)return;
    float a=asin(clamp(u/w,-1.,1.));
    float3 c=chrome(a+.34*side,p.y,heat,.5)*(.69+.29*sin(p.x*31.+p.y*46.));
    c*=.49+.51*sqrt(saturate(1.-u*u/w/w));
    c*=mix(float3(1.),float3(1.22,.48,.12),brass);
    if(coupling>.3)c*=.53+.36*cos(p.y*432.)+.16*cos(p.y*1180.);
    color=c;
}
void manifold(thread float3 &c,float2 p,float light) {
    for (int i=0;i<2;i++) {
        float side=i?1.:-1.;
        float2 v=p;
        v.x*=side;
        float2 b=v-float2(.141,-.217);
        float r=length(b);
        float a=atan2(b.y,b.x);
        if(r<.049) {
            float3 refl=chrome(a,p.y,light,.7);
            c=refl*(.25+.68*line(r-.046,.0018)+.61*line(r-.027,.0013));
            float screw=length(float2((fract(a*16./tau)-.5)*.015,r-.038));
            if(screw<.0032)c=refl*(.03+line(screw-.0022,.00048));
            if(r<.028)c=chrome(asin(clamp(b.x/.029,-1.,1.)),p.y,light,.6)*(.28+.72*line(r-.017,.009));
        }
        pipe(c,p,.151,-.33,.057,-.205,.012,light,.07,side);
        pipe(c,p,.129,-.38,.054,-.188,.0065,light,.71,side);
        pipe(c,p,.169,-.297,.038,-.203,.0032,light,.92,side);
        pipe(c,p,.078,-.411,.019,-.301,.008,light,.35,side);
        pipe(c,p,.049,-.424,.029,-.292,.012,light,.1,side);
        pipe(c,p,.105,-.345,.043,-.162,.0032,light,.3,side);
        float l=abs(v.x-(.107-.057*smoothstep(-.165,-.063,v.y)));
        if(l<.004 && v.y>-.248 && v.y<-.061)c=chrome(l*334.,p.y,light,.2)*float3(1.,.57,.24);
    }
}

kernel void engine(device uchar4* out [[buffer(0)]], constant Params& u [[buffer(1)]],
                   Field f [[texture(0)]],uint2 id [[thread_position_in_grid]]) {
    float2 uv=(float2(id)+.5)/float(u.size)-.5;
    float t=u.time;
    float cycle=t*tau/12.;
    float onset=smoothstep(2.14,2.56,t);
    float surge=smoothstep(2.22,5.6,t);
    float fade=1.-smoothstep(9.05,11.76,t);
    float pilot=smoothstep(.5,2.28,t)*(1.-onset);
    float flash=line(t-2.33,.135);
    float burn=onset*fade;
    float light=(.46*onset+.54*surge)*fade*(.94+.07*sin(11.*t)+.04*cos(19.*t));
    float shake=flash*.004+light*.00074;
    float2 p=rotate(uv,-.52+.095*cos(cycle))* (1.008-.083*sin(cycle+.22));
    p+=shake*float2(sin(36.*t),cos(42.*t));
    float x=p.x;
    float tilt=.109+.12*sin(cycle);
    float cut=.665+.16*sin(cycle-.7);
    float3 col=0.;
    float trans=1.;
    float jitter=hash(float2(id));
    float dz=.54/float(u.steps);
    float wind=.092*t+.29*surge+.11*max(t-5.,0.);
    float front=-.235+.37*smoothstep(2.16,4.99,t)+.74*smoothstep(4.64,6.93,t)-1.128*smoothstep(10.03,11.63,t);
    float3 bg=float3(.004,.006,.01)+steel*.023*exp(-length(p+float2(.09,.25))*6.);
    float haze=fractal(f,float3(p*9.,t*.081));
    bg+=float3(.082,.104,.11)*haze*haze*exp(-abs(p.y+.16)*3.);

    if(abs(p.x)<.38 && p.y>-.44) {
        for(int i=0;i<u.steps;i++) {
            float z=-.27+(float(i)+jitter)*dz;
            float y=p.y+tilt*z;
            float r=length(float2(x,z));
            float wall=inner(y);
            if (y<.144 && y>-.364 && r<outer(y)
                && (y<-.239 || (r>wall && (z>=0. || abs(x)>cut*r)))) {
                float lo=z-dz,hi=z;
                for(int k=0;k<6;k++) {
                    float m=(lo+hi)*.5;
                    float Y=p.y+tilt*m;
                    float R=length(float2(x,m));
                    if (Y<.144 && Y>-.364 && R<outer(Y)
                       && (Y<-.239 || (R>inner(Y) && (m>=0. || abs(x)>cut*R)))) hi=m;
                    else lo=m;
                }
                bg=casing(x,p.y+tilt*hi,hi,cut,t,light,haze,f);
                break;
            }
            if (y<-.239 || (y<.144 && r>wall) || r>.34)continue;
            float outY=max(0.,y-.144);
            float width=wall+.19*outY;
            if (r>width*1.52)continue;
            float3 q=float3(x,y-wind,z);
            q.y*=1.-.41*smoothstep(-.114,.14,y);
            q.xz=rotate(q.xz,4.*y-.39*t);
            float3 warp=float3(noise(f,q*12.),noise(f,q.zxy*14.+1.9),noise(f,q.yzx*12.+8.))-.5;
            float3 v=q*float3(38.,25.,38.)+warp*1.62;
            float n=fractal(f,v);
            float b=fractal(f,v*.393+warp*1.32+float3(.23*t,1.9,2.6));
            float micro=fractal(f,v*3.82+n*1.6);
            float cloud=.37*n+.43*b+.20*micro;
            float ragged=(cloud-.49)*.147;
            float start=y+.239;
            float jet=abs(fract((x+.03*z)*92.+.33*warp.y)-.5);
            float mist=smoothstep(.43,.67,cloud)*exp(-11.*start)*(.6+.82*line(jet,.11));
            float fog=(.03+pilot+.65*line(t-10.96,.33))*mist*26.;
            float radiusJet=.036+.046*smoothstep(2.22,3.7,t);
            float envelope=min(width*.96,radiusJet+smoothstep(-.06,.14,y)*.075+.15*outY);
            float edge=envelope-r+ragged*(1.25+5.*outY);
            float d=min(front-y+ragged*2.-outY*.64*r/width,edge);
            float blast=smoothstep(-.084,.145,y);
            float fire=burn*burn*smoothstep(-.009,.006,d)*(23.+153.*smoothstep(.35,.68,n));
            float heat=saturate(.087+8.7*d+.285*smoothstep(.36,.69,micro)+.54*(b-.5)+.36*(n-.5)+.047*blast);
            float smoke=burn*smoothstep(-.046,-.013,d)*(1.-smoothstep(-.009,.03,d))*smoothstep(.35,.66,b)*32.;
            heat*=.41+.59*fade;
            float core=fade*blast*exp(-4.6*outY)*(.19+.33*surge)*smoothstep(.01,.49,heat);
            float3 bright=mix(radiance(heat),float3(12.,8.9,6.5),core*pow(heat,.95));
            float3 emission=bright*fire+fog*(steel*.28+amber*light*2.)+smoke*amber*.052;
            emission+=float3(.09,.26,.91)*burn*exp(-abs(edge)*114.)*blast*28.*exp(-7.*outY)*smoothstep(.04,.13,front-y);
            emission+=float3(.045,.27,1.)*mist*((.09+pilot)*58.+flash*388.);
            float extinction=fire+smoke+fog+.0001;
            float absorb=1.-exp(-extinction*dz);
            col+=trans*(absorb/extinction)*emission;
            trans*=1.-absorb;
            if(trans<.002)break;
        }
    }
    col+=bg*trans;
    if(p.y<-.055)manifold(col,p,light*.53);
    col+=float3(.11,.34,1.)*(.043+pilot*.32+flash*2.)*exp(-length(p+float2(0.,.203))*24.);
    col+=amber*light*(.25*exp(-length(p+float2(0.,.181))*11.)+
        .47*smoothstep(4.77,5.6,t)*exp(-abs(p.x)*6.-abs(p.y-.22)*6.));
    // Embers emerge alongside the bright core and curve outwards.
    if(p.y>.12 && t>4.58) {
        for(int i=0;i<14;i++) {
            float2 seed=float2(i,floor((abs(p.x)-p.y*.24+.23)*47.)+sign(p.x)*67.);
            float age=fract(t*(.53+.64*hash(seed+3.))+hash(seed));
            float hy=.119+.56*age;
            float hx=((seed.y-sign(p.x)*67.+.35+.29*hash(seed+8.))/47.-.23+hy*.24)*sign(p.x);
            float slope=.16+.16*hash(seed+13.);
            float off=p.x-hx+(hy-p.y)*slope*sign(hx);
            float spark=exp(-length(float2(off,(p.y-hy)*.158))/.00067);
            col+=float3(5.,1.55,.24)*spark*burn*smoothstep(4.58,5.24,t)*pow(hash(seed+49.),3.)
                *smoothstep(.0,.13,age)*(1.-smoothstep(.175,.252,abs(hx)-hy*.24))*smoothstep(.10,.139,abs(hx)-hy*.24);
        }
    }
    col*=.51;
    col=saturate((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14));
    col=pow(col,float3(.51));
    col+=(hash(float2(id)+float(u.frame))-.5)*.009;
    out[id.y*u.size+id.x]=uchar4(uchar3(saturate(col)*255.),255);
}
