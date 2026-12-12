// One perspective camera moves from the chamber to the far side of the jet.
// Match the last view to the portfolio layout.
kernel void engine(constant Params& u [[buffer(1)]],Field f [[texture(0)]],
                   texture2d<half,access::write> out [[texture(1)]],uint2 id [[thread_position_in_grid]]) {
    float t=u.time;
    float aspect=float(u.width)/float(u.height);
    bool portrait=aspect<1.;
    float2 uv=(float2(id)+.5-float2(u.width,u.height)*.5)/float(u.height);
    float flash=line(t-2.91,.143);
    float pilot=smoothstep(.24,2.74,t);
    float light=smoothstep(2.74,3.34,t)*(.28+.72*smoothstep(3.34,5.86,t));
    float vibration=.0016*(flash*2.+light*(.41+1.44*line(t-5.45,.48)+1.3*line(t-7.87,.34)));
    float flight=smoothstep(4.25,8.57,t);
    float orbit=smoothstep(6.44,10.08,t);
    float glide=smoothstep(9.37,12.46,t);
    float retreat=smoothstep(11.58,14.99,t);
    float pan=smoothstep(12.9,14.98,t);
    float tilt=.186*cos(.88*t)+.25*smoothstep(1.36,5.7,t);
    float bank=portrait?.24:1.354;
    tilt=mix(tilt,bank,orbit);
    tilt=mix(tilt,portrait?.216:.477,retreat);
    float angle=.32*cos(.873*t)+.035;
    angle=mix(angle,.052,smoothstep(2.17,4.84,t));
    angle=mix(angle,1.428,orbit);
    angle+=.149*glide-.274*retreat;
    float centerZ=flight*3.91+orbit*3.31+glide*6.94-10.26*retreat;
    centerZ+=flareLength*(smoothstep(5.29,7.53,t)-.51*retreat);
    float distance=1.96-.27*sin(t*.67)+flight*2.41;
    distance=mix(distance,portrait?10.6:9.42,orbit);
    distance+=5.52*glide;
    distance=mix(distance,16.29,retreat);
    // After tracking the lip, open up the view along the full length of
    // the exhaust. Ease back into the original close-up for the handoff.
    float wide=smoothstep(10.05,12.13,t)*(1.-smoothstep(12.56,14.82,t));
    distance+=wide*(portrait?14.8:8.25);
    centerZ+=wide*(portrait?-.48:1.83);
    float framing=mix(1.28,1.03,flight);
    framing=mix(framing,portrait?1.346:.967,orbit);
    framing=mix(framing,portrait?1.078:.88,retreat);
    uv.x-=(!portrait)?.235*aspect*pan:0.;
    uv+=vibration*(1.-retreat)*float2(sin(53.*t)+.33*sin(80.*t),cos(41.*t));
    float2 xy=rotate(uv,-tilt)*framing*(1.+.023*dot(uv,uv));
    float3 back=float3(sin(angle),0.,cos(angle));
    float3 eye=float3(0.,0.,centerZ)+distance*back;
    float3 ray=normalize(-back+float3(0.,xy.x,0.)+xy.y*float3(-back.z,0.,back.x));
    float jitter=hash(float2(id)+floor(t*60.));
    float dist=trace(eye,ray);
    float3 bg=float3(.003,.0043,.006);
    if(dist<999.) {
        bg=shadeHull(f,eye+dist*ray,ray,t,light,flash);
    } else {
        float3 q=eye+ray*distance;
        q.z=localZ(q.z);
        float drift=t;
        float haze=fractal(f,float3(q.yz*.28,drift*.102));
        float mist=fractal(f,float3(q.yz*.73+haze*1.64,drift*.18));
        float scatter=.28*exp(-abs(q.y)*.49-abs(q.z-6.4)*.28);
        bg+=float3(.17,.24,.4)*(.37*haze+.29*mist)*(.098+scatter);
        bg+=float3(.37,.34,.27)*exp(-abs(q.y-1.)*.53-abs(q.z+1.)*.34)*pow(mist,3.);
        bg+=float3(.98,.39,.16)*scatter*pow(haze,2.)*.59;
    }
    Light vol=gases(f,eye,ray,dist,t,u.steps,jitter);
    float3 c=bg*vol.transmission+vol.color;
    float old=1.-smoothstep(5.3,7.12,t);
    if(old>0.) {
        c+=sparks(uv,t,old*(.08*pilot+light*.78+flash)*(.54+.46*vol.transmission));
        c+=float3(.11,.48,1.)*(pilot*.34+flash*5.)*lens(uv,19.)*old;
        c+=float3(.21,.38,1.)*(pilot*.056+flash*.43)*line(uv.y,.0041)*exp(-abs(uv.x)*4.)*old;
    }
    float iris=.49-.31*smoothstep(3.54,6.76,t)+.271*smoothstep(7.31,9.61,t);
    out.write(half4(half3(clamp(c*iris,0.,18.)),1.),id);
}
