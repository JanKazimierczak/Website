// Project short, curved trails with a soft halo at the head of each ember.
float3 sparks(float2 p,float time,float power) {
    float radius=length(p);
    float angle=atan2(p.y,p.x)/tau;
    float3 c=0.;
    for(int i=0;i<8;i++) {
        float n=42.+float(i)*4.;
        float slot=(angle+float(i)*.082)*n;
        float2 key=float2(floor(slot),i);
        float speed=.28+.54*hash(key+15.5);
        float age=fract(time*speed+hash(key));
        float d=.04+.61*age*age;
        float offset=.5+.33*sin(4.*age+hash(key+5.4)*tau);
        float x=(fract(slot)-offset)*tau*max(.03,radius)/n;
        float y=radius-d;
        float size=.00028+.00087*pow(hash(key+8.4),4.)+.00049*age;
        float dist=length(float2(x,y/(1.+age*age*16.*speed)));
        float bright=pow(hash(key+61.),2.5)*smoothstep(0.,.32,age)*(1.-smoothstep(.77,1.,age));
        c+=bright*(float3(9.,3.3,.43)*line(dist,size)+float3(1.46,.31,.022)*line(length(float2(x,y)),size*5.6));
    }
    return c*power;
}
float3 radiance(float heat) {
    float3 red=float3(.41,.012,.0001);
    float3 gold=float3(4.8,.47,.006);
    float3 sun=float3(16.,7.,2.26);
    return mix(mix(red,gold,smoothstep(.12,.55,heat)),sun,smoothstep(.51,1.,heat));
}

struct Light { float3 color; float transmission; };
void integrate(thread Light& light,float3 energy,float extinction,float ds) {
    float opacity=1.-exp(-extinction*ds);
    light.color+=light.transmission*(opacity/extinction)*energy;
    light.transmission*=1.-opacity;
}

float frontAt(float t) {
    return .04+1.35*smoothstep(2.78,5.65,t)+3.36*smoothstep(5.,7.27,t)+
        43.5*smoothstep(6.7,12.11,t);
}

void interior(Field f,float3 p,float t,float front,float step,thread Light& lit) {
    float z=p.z, r=length(p.xy);
    if(z>front+.82 && z>1.7)return;
    float b=bell(z);
    if(r>b+.003)return;
    float u=r/b;
    float pilot=smoothstep(.04,2.9,t);
    float ignition=smoothstep(2.75,3.06,t);
    float release=smoothstep(5.15,7.45,t);
    float drift=.29*t+.48*pilot+release*2.73;
    float3 q=float3(rotate(p.xy/b,.38*z-.23*t+.42*r),z-drift);
    float3 warp=float3(noise(f,q*2.87),noise(f,q.zxy*2.46+1.1),noise(f,q.yzx*2.18+13.))-.5;
    float3 v=q*float3(7.2,7.2,5.56)+warp*3.04;
    float cloud=fractal(f,v);
    float roll=fractal(f,v*.414+warp*1.4+float3(2.1,3.8,t*.157));
    float fine=fractal(f,v*2.762+warp*2.37+cloud*2.58);
    float billow=.406*cloud+.415*roll+.179*fine;
    float ragged=(billow-.492)*2.44;
    float jetAngle=atan2(p.y,p.x)/tau;
    float shear=warp.x*.111*smoothstep(.0,.44,z);
    float jets=abs(fract((jetAngle+.07*z+.057*z*warp.z)*24.)-.5);
    float jets2=abs(fract((jetAngle-.094*z+.071*z*warp.y)*36.)-.5);
    float a=abs(r-(.786-.83*z+shear));
    float b2=abs(r-(.49-.495*z-shear));
    float column=line(a,.021+z*.066)*line(jets,.053+.296*z);
    float innerColumn=line(b2,.016+z*.069)*line(jets2,.049+.215*z);
    float tendril=column+innerColumn;
    float fill=.14+.86*smoothstep(.0,2.48,t);
    float mist=smoothstep(.424,.639,billow);
    float fog=fill*mist*(.28+.84*line(a,.092)+.49*line(b2,.08)+4.45*tendril);
    fog*=2.83*exp(-2.75*z)*(1.-smoothstep(2.78,3.68,t)*.98);
    float age=length(float2(u*1.31,z));
    float burst=exp(-abs(t-2.917)*10.);
    float core=exp(-age*3.56);
    float zone=min(front-age+.956*ragged,.105+.72*smoothstep(2.8,5.91,t)-u+ragged+.17*release);
    zone+=release*.325;
    float shell=smoothstep(-.069,.026,zone);
    float fire=shell*ignition*(4.5+34.*smoothstep(.33,.68,cloud));
    float heat=saturate(.106+1.58*zone+.35*smoothstep(.43,.64,cloud)+.66*(fine-.5)
        +.59*(roll-.5)-.11*z+.242*(1.-smoothstep(.01,.38,u))+.53*release);
    float soot=6.8*ignition*smoothstep(-.319,-.12,zone)*(1.-smoothstep(-.104,.14,zone))*mist;
    float3 scattering=steel*(.032+.132*roll+.171*pilot)+amber*(.086+ignition*line(zone,.17)*2.36);
    float3 emission=radiance(heat)*fire+scattering*fog+soot*amber*.035;
    float vent=smoothstep(3.22,5.27,z);
    emission*=1.-vent*.458;
    float start=1.-smoothstep(2.94,3.82,t);
    float band=mix(.09,.82,smoothstep(.0,2.52,t));
    float streams=start*(.41+.59*mist)*smoothstep(-.18,.13,band-z+warp.z*.134);
    float thread1=line(a,.016+.022*z)*line(jets,.081+.24*z);
    float thread2=line(b2,.017+.027*z)*line(jets2,.067+.189*z);
    emission+=streams*(float3(.11,.51,1.87)*thread1*18.7+float3(1.74,.51,.061)*thread2*12.1);
    emission+=float3(.092,.36,1.)*core*(pilot*.61+burst*42.);
    emission+=float3(.09,.38,1.41)*mist*column*(.59+pilot*1.85)*exp(-2.6*z)*13.;
    emission+=float3(1.26,.41,.09)*mist*innerColumn*(.48+pilot*.87)*exp(-2.96*z)*21.;
    emission+=amber*ignition*line(zone,.164)*.21;
    integrate(lit,emission,fire+fog+soot+.001,step);
}

// Radiant, rippling shells overlap in depth, with the bright compression
// patterns visible through the transparent blue edge of the exhaust.
void exterior(Field f,float3 p,float t,float front,float ds,thread Light& lit) {
    float s=p.z-5.14;
    float r=length(p.xy);
    // Keep the plume luminous through the wide shot. The trailing filaments
    // disappear over a much longer distance than the first bright knots.
    float fade=1.-smoothstep(21.,42.,s);
    // The blue-white envelope spreads and frays, with a fine blue edge at
    // the lip. Farther downstream it picks up pink and gold scattered light.
    float radius=2.012+.052*s+.125*(1.-exp(-1.89*s))-.023*max(0.,s-14.);
    if (r>radius+1.9+.12*s || s>front-4.28) return;
    float motion=(t-6.5)*3.81+smoothstep(7.74,10.3,t)*5.7;
    float3 q=float3(p.xy,s-motion);
    float3 warp=float3(noise(f,q*.961),noise(f,q.zxy*.85+2.7),noise(f,q.yzx*1.19+6.1))-.5;
    float3 v=q*float3(3.84,3.84,1.37)+warp*1.86;
    float flow=fractal(f,v);
    float wisp=fractal(f,v*3.47+flow*2.78);
    float roll=fractal(f,v*.39+warp*1.61);
    float ragged=.41*(flow-.5)+.42*(roll-.5)+.17*(wisp-.5);
    float tail=front-p.z+ragged*4.14-.77*r;
    if(tail<-.32)return;
    float stable=smoothstep(7.81,9.38,t);
    float alpha=smoothstep(-.114,.158,tail)*fade*(1.-smoothstep(3.55,5.14,r));
    float filaments=fractal(f,float3(p.xy*16.+1.39*warp.xy,q.z*1.12));
    float silk=fractal(f,warp*3.27+v*2.59+wisp*1.67);
    float boil=(silk-.51)*.42+(wisp-.5)*.265+(filaments-.5)*.17+(roll-.49)*.438;

    // The brilliant cone is sharp on the upstream face, then falls off
    // gradually behind it. The outline dissolves as each successive knot
    // gets lost in larger eddies instead of forming a fixed wire lattice.
    float arc=s*.124+.00118*s*s;
    float stage=smoothstep(9.24,11.81,t);
    float cycle=arc-(.429+.154*stage-.246*smoothstep(12.42,14.97,t))+.009*sin(4.18*t-s*.72)+.011*(roll-.5);
    float phase=fract(cycle+.205)-.205;
    float order=max(0.,floor(cycle+.205));
    float age=smoothstep(.0,14.4,s);
    float fuzz=(.039+.56*age)*ragged+boil*(.019+.133*age);
    float dist=length(p.xy+warp.xy*age*.233)/radius;
    float curve=dist+.014*sin(2.5*s+1.9*t)+fuzz;
    float rim=1.-curve+.045*sin(cycle*tau-.97)+ragged*(.21+.45*age);
    float jitter=ragged*(.26+.66*age)+boil*(.19+.73*age);
    float shell=1.-smoothstep(-.01,.026+.091*age,curve-.98-jitter*.64);
    float gap=phase-.61*dist-.058*sq(dist)+.33*fuzz;
    float sharp=.0016+age*.012;
    float peak=smoothstep(-sharp,sharp,gap)*exp(-max(0.,gap)*10.8-9.85*sq(dist));
    float ridge=line(gap,sharp*1.5)*exp(-10.1*sq(dist));
    float lightCone=(peak*3.25+ridge*1.52)*exp(-order*.34);
    float compression=line(rim+.14*jitter,.024+.067*age)*exp(-.155*s);
    float shock=line(fract(cycle+.53*dist+.5)-.5,.042+age*.069)*.18;
    float hot=smoothstep(.0,.69,age);
    float steam=smoothstep(.39,.79,boil+.51);
    float streak=smoothstep(.27,.75,filaments);
    float haze=exp(-abs(rim+jitter*.65)/(.039+.23*age))*(.36+.69*steam);
    float shimmer=max(.08,.14+.41*streak+.47*flow+2.46*ragged+1.41*boil);
    float3 edge=mix(float3(.065,.38,1.35),float3(.49,.25,.73),hot);
    float3 body=mix(float3(.029,.065,.172),float3(.309,.146,.317),hot);
    float3 plume=edge*(compression*.73+haze*.31)*shimmer;
    plume+=body*shell*(.29+.31*hot+.36*steam)*shimmer;
    plume+=float3(.62,.54,.77)*shell*shock;
    plume+=float3(.58,.617,1.46)*lightCone*max(.31,1.+boil*1.09+ragged*.83);
    plume+=float3(.395,.147,.195)*haze*steam*smoothstep(1.,11.,s);
    plume+=float3(.13,.24,.42)*saturate(shimmer)*steam*line(rim+.4*jitter,.19)*exp(-.16*s);
    plume+=float3(.218,.133,.054)*steam*hot*line(rim,.42)*smoothstep(9.,17.,s);
    plume+=float3(.255,.39,.87)*exp(-s*3.4)*shell;

    // The initial luminous tongue overtakes the camera before the stream clears.
    float warm=(1.-stable)*smoothstep(-.045,.055,rim+.83*ragged)*alpha;
    float fire=(9.5+20.*flow)*warm;
    float heat=saturate(.12+.42*flow+rim*1.16+.87*(wisp-.5)+.6*(roll-.5));
    float3 energy=plume*alpha*stable+radiance(heat)*fire;
    integrate(lit,energy,fire+shell*stable*.063*alpha+.003,ds);
}

Light gases(Field f,float3 eye,float3 ray,float stop,float time,int steps,float jitter) {
    float front=frontAt(time);
    float2 span=bounds(eye,ray,time<6.7?2.16:5.23,0.,sceneZ(min(front+1.94,47.14)));
    float end=min(span.y,stop);
    Light lit={float3(0.),1.};
    if(end<=span.x)return lit;
    float ds=(end-span.x)/float(steps);
    for (int i=0;i<steps;i++) {
        float3 p=eye+ray*(span.x+ds*(float(i)+jitter));
        p.z=localZ(p.z);
        if(p.z<5.14) interior(f,p,time,front,ds,lit);
        else exterior(f,p,time,front,ds,lit);
        if(lit.transmission<.002)break;
    }
    return lit;
}
