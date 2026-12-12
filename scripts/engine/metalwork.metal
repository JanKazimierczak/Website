// Lathed steel, blackened brass, and layers of recessed, beveled hardware.
float3 innerSurface(Field field, float3 pos, bool cap, float flash, float light, float t) {
    float r=length(pos.xy), a=atan2(pos.y,pos.x);
    float z=2.72-pos.z;
    float m=a/tau;
    float streak = noise(field,float3(pos.xy*38.,z*3.));
    float scrape = noise(field,float3(r*425.,z*630.,a*4.));
    float rough = .62+.22*noise(field,pos*103.)+.12*streak+.24*scrape;
    float facing=cos(a*3.+1.4);
    float spec = .34+.42*pow(abs(sin(a+1.03)),9.)+.88*pow(abs(cos(a*2.-.48)),26.)
                     +1.56*pow(abs(sin(a*3.+.24)),78.)+.18*facing;
    float glint=.4+.3*sin(a*4.+t*2.)+.45*streak;
    float3 key = steel*spec*.67+float3(.41,.32,.245)*pow(abs(sin(a-.45)),13.);
    float3 hot = amber*(.075+light*1.75+flash*1.5) * (.53+glint);
    float3 c;
    if (cap) {
        float disc=abs(fract(r*38.)-.5);
        float q=(r-.13)/.118;
        float row=floor(q);
        float n=max(6.,floor((row+1.5)*tau+.5));
        float2 tile=float2(fract(m*n+row*.5)-.5,fract(q)-.5);
        float h=length(tile);
        float luminance=.78+.43*hash(float2(floor(m*n+row*.5),row));
        float plate=.26+.07*disc+.035*sin(r*1034.)+.09*line(disc,.07);
        float3 refl=key*rough+hot*.55;
        c=refl*plate;
        if (r>.13 && r<.843) {
            float bevel=smoothstep(.33,.39,h);
            float specular=max(.1,.7+tile.y*1.5-tile.x);
            float bore = .025 + .46*line(h-.285,.025) + .31*line(h-.19,.012);
            c=mix(refl*bore*specular,c,bevel)*luminance;
            c+=refl*(1.28*line(h-.375,.019)+.46*line(h-.437,.013))*specular;
            c+=amber*(.09+light*2.+flash)*luminance*(line(h-.16,.033)+.1*line(h,.2));
            c+=float3(.109,.485,1.)*(.045+flash)*line(h-.205,.025);
        } else if (r<.13) {
            c=refl*(metalEdge(r-.116,.009)+2.*line(r-.081,.003));
            if(r<.078)c=hot*.24+float3(.19,.56,1.)*(.55+flash*6.)*line(r-.039,.021);
        } else {
            c=refl*(.13+.06*scrape+line(r-.977,.005)+.75*line(r-.862,.004)+.32*line(r-.879,.003));
            float2 bolt=float2((fract(m*32.)-.5)*.18,r-.922);
            float b=length(bolt);
            if (b<.04) {
                c=refl*(.044+line(b-.033,.002)+.57*line(b-.024,.003));
                if(b<.019)c=refl*.1;
            }
            c*=1.-.82*smoothstep(.974,1.,r);
        }
        c+=amber*(.28+2.2*light+flash)*line(r-.846,.004);
    } else {
        float rail=fract(m*112.);
        float channel=abs(rail-.5);
        float joint=fract(z*1.83);
        float ring=abs(joint-.5);
        float panel=floor(z*1.83);
        float strip=fract(m*16.+.5*panel);
        float variation=hash(float2(floor(m*112.),floor(z*1.83)));
        float value=.105+.21*rail+.095*variation+.12*streak;
        value+=.47*line(rail-.13,.069)+.42*line(rail-.88,.046);
        value*=smoothstep(.015,.118,rail);
        value*=.7+.30*smoothstep(.0,.15,strip);
        value*=.7+.3*smoothstep(.0,.12,1.-strip);
        value+=.2*line(rail-.262,.012);
        float3 refl=(key*.8 + hot*(.4+.45*sin(3.6*z+t*1.7)+.23*variation)) * rough;
        c=value*refl;
        if (ring>.365) {
            float e=ring-.43;
            float flange=.09+.08*scrape+.5*line(e,.009)+.55*line(e+.054,.006)+.8*line(e-.04,.006);
            flange+=.03*sin(532.*z);
            flange*=.3+.7*smoothstep(.0,.018,strip);
            c=(key+hot*.83)*flange;
            float bolt=length(float2((fract(m*40.)-.5)*.16,e*.55));
            if(bolt<.022)c=(key+hot)*(.08+.72*line(bolt-.016,.002));
            c+=amber*(.08+light*.65)*line(ring-.486,.005);
        }
        c*=.21+.79*smoothstep(.72,2.2,z);
        c+=hot*.13*line(channel-.49,.024);
    }
    return c;
}

// Signed distances for the engine housing. The radial details are repeated in
// local space so the light travels across them during the orbit.
float around(float a,float n) {
    return (fract(a*n/tau+.5)-.5)*tau/n;
}
float cylinder(float r,float z,float w,float h) {
    float2 q=float2(r-w,abs(z)-h);
    return min(max(q.x,q.y),0.)+length(max(q,float2(0.)));
}
float ring(float r,float z,float w,float h) {
    return max(abs(r)-w,abs(z)-h);
}
float hull(float3 p) {
    p.z=localZ(p.z);
    float r=length(p.xy),z=p.z,shape=bell(z);
    // Clip the outer castings to the bore before taking the union.
    if (z>=0. && z<5.14 && r<shape) return min(shape-r,z);
    float skin=.084-.05*smoothstep(2.61,4.67,z);
    float body=max(max(shape-r,r-shape-skin),max(-z,z-5.14));
    float top=cylinder(r,z+.25,1.12,.25);
    float h=min(body,top);
    if(z>2.) {
        h=min(h,ring(r-shape-.028,z-5.114,.023,.021)-.005);
        h=min(h,ring(r-.533,z-2.58,.085,.085)-.012);
        h=min(h,ring(r-shape-skin,z-4.375,.024,.017)-.004);
        h=min(h,ring(r-shape-skin,z-3.744,.029,.022)-.004);
        h=min(h,ring(r-shape-skin,z-3.066,.045,.031)-.005);
    }
    if (z<3.36 && r>.40) {
        float a=atan2(p.y,p.x);
        float2 l=float2(r*cos(around(a,6.)),abs(r*sin(around(a,6.))));
        h=min(h,ring(r-1.14,z-.02,.1,.09)-.022);
        h=min(h,ring(r-1.127,z-.674,.048,.04)-.009);
        h=min(h,ring(r-1.12,z-1.26,.089,.064)-.016);
        h=min(h,ring(r-shape-.111,z-1.87,.08,.043)-.009);

        // Conduits, collars and braces at different depths.
        float dx=l.x-(1.31-.61*smoothstep(1.33,2.5,z));
        float lead=length(float2(dx,l.y-.158));
        h=min(h,cylinder(lead,z-.81,.084,1.88));
        h=min(h,cylinder(lead,z-2.48,.109,.123));
        h=min(h,cylinder(lead,z-.11,.117,.188));
        h=min(h,cylinder(lead,z-1.12,.105,.061));
        float small=length(float2(dx+.104,l.y-.295));
        h=min(h,cylinder(small,z-1.23,.034,1.27));
        h=min(h,cylinder(small,z-1.12,.062,.031));
        float3 s=float3(l.x-1.222,l.y,z+.026);
        h=min(h,cylinder(length(s.yz),s.x,.347,.211)-.022);
        h=min(h,cylinder(length(s.yz),s.x-.216,.259,.054)-.015);
        h=min(h,cylinder(length(s.yz),s.x-.271,.171,.072)-.019);
        float tab=length(float2(r-1.15,around(a,42.)*1.15));
        h=min(h,cylinder(tab,z-1.351,.035,.037));
        h=min(h,cylinder(tab,z-.143,.035,.043));
        float strut=length(float2(r-(shape+.111),around(a+.126,18.)*r));
        h=min(h,cylinder(strut,z-1.794,.029,1.35));
    }
    if (z<.3) {
        h=min(h,cylinder(r,z+.60,.98,.248)-.06);
        h=min(h,cylinder(r,z+.99,.715,.231)-.042);
        h=min(h,cylinder(r,z+1.26,.877,.078)-.02);
        h=min(h,cylinder(r,z+1.47,.54,.147)-.03);
        h=min(h,ring(r-.972,z+.73,.132,.064)-.03);
        float2 s=rotate(p.xy,.3);
        float t=abs(abs(s.x)-.65);
        h=min(h,cylinder(length(float2(t,s.y)),z+1.16,.19,.53)-.046);
        h=min(h,cylinder(length(float2(t,s.y)),z+1.47,.244,.079));
        h=min(h,length(float2(length(float2(s.x,z+1.59))-.662,s.y))-.164);
        float a=atan2(p.y,p.x);
        float2 l=float2(r*cos(around(a,6.)),r*sin(around(a,6.)));
        h=min(h,length(float2(length(float2(l.x-.986,z+1.031))-.348,abs(l.y)-.157))-.084);
    }
    if (z<2.36) {
        // Large offset castings and shields break up the circular silhouette.
        float3 q=p-float3(.55,-1.14,.16);
        float flange=length(q.yz);
        h=min(h,cylinder(flange,q.x,.54,.35)-.062);
        h=min(h,cylinder(flange,q.x-.33,.603,.061)-.021);
        h=min(h,cylinder(flange,q.x-.402,.472,.069)-.04);
        h=min(h,cylinder(flange,q.x-.507,.282,.055)-.023);
        h=min(h,cylinder(flange,q.x-.573,.163,.032)-.017);
        h=min(h,cylinder(length(float2(flange-.543,around(atan2(q.z,q.y),22.)*.54)),q.x-.411,.028,.035));
        float2 l=p.xy-float2(.31,1.31);
        h=min(h,cylinder(length(l),z+.32,.312,.67)-.084);
        h=min(h,cylinder(length(l),z-.14,.406,.064)-.02);
        h=min(h,cylinder(length(l),z+.77,.415,.074)-.02);
        h=min(h,cylinder(length(l),z-1.23,.137,.859)-.032);
        h=min(h,cylinder(length(l),z-.66,.231,.114)-.03);
        float s=length(float2(p.x-.73,p.y+.58+.92*(1.-smoothstep(.45,1.87,z))));
        h=min(h,cylinder(s,z-1.01,.104,.92));
        h=min(h,cylinder(s,z-1.02,.144,.077));
        float2 c=p.xy-float2(.80,.57);
        h=min(h,cylinder(length(c),z+1.21,.33,.47)-.04);
        h=min(h,cylinder(length(c),z+1.47,.377,.036));
        h=min(h,cylinder(length(c),z+1.56,.377,.036));
        h=min(h,cylinder(length(c),z+1.77,.193,.132));
    }
    if(z>2.66 && z<5.14) {
        float a=atan2(p.y,p.x);
        float stiffener=length(float2(r-shape-skin,around(a,28.)*r));
        h=min(h,max(stiffener-.0085,abs(z-3.954)-1.077));
        float stripDist=length(float2(r-shape-skin,around(a+.168,4.)*r));
        h=min(h,max(stripDist-.017,abs(z-4.082)-.981));
        h=min(h,ring(r-shape-skin,z-5.005,.009,.008)-.003);
    }
    return h;
}
float3 normalAt(float3 p) {
    float2 e=float2(.002,0.);
    return normalize(float3(hull(p+e.xyy)-hull(p-e.xyy),hull(p+e.yxy)-hull(p-e.yxy),hull(p+e.yyx)-hull(p-e.yyx)));
}
float3 shadeHull(Field f,float3 p,float3 ray,float time,float glow,float flash) {
    float3 world=p;
    p.z=localZ(p.z);
    float z=p.z, r=length(p.xy),a=atan2(p.y,p.x);
    if(z>=-.001 && z<5.14 && r<bell(z)+.008) {
        float3 c=innerSurface(f,p,z<.003,flash,glow,time)*(.77+.23*noise(f,p*112.6));
        c*=.85+.21*noise(f,p*15.)+.22*pow(abs(sin(a+time*.49)),15.);
        if (z<.003) c*=.47+.53*smoothstep(.0,.128,1.-r);
        if(z>1.55)c*=.51+glow*.47;
        return c;
    }
    float3 n=normalAt(world);
    float3 l=reflect(ray,n);
    float rim=pow(1.-saturate(dot(n,-ray)),3.);
    float lens=atan2(l.y,l.x);
    float satin=noise(f,float3(a*3.,z*183.,r*80.));
    float streak=noise(f,float3(a*138.,z*4.,r*39.));
    float stain=noise(f,p*9.);
    float3 silver=float3(.51,.64,.79);
    float3 copper=float3(.88,.47,.19);
    float3 tint=mix(silver,copper,.14+.16*stain);
    float strength=.82;
    float end=abs(z-5.115);
    if(z>2.75 && r<bell(z)+.077 && end>.026) {
        float seam=fract(a*128./tau);
        float strip=fract(a*12./tau);
        strength*=.23+.32*seam+.24*satin+.17*streak;
        strength*=.28+.72*smoothstep(.02,.19,seam);
        strength+=.37*line(seam-.24,.077);
        strength*=.52+.48*smoothstep(.0,.025,strip);
        strength*=.6+.4*smoothstep(.035,.11,min(abs(z-4.375),abs(z-3.744)));
        tint=mix(silver,copper,.04+.137*stain);
        strength*=.67+.24*line(fract(z*46.)-.48,.18)+.15*line(fract(z*13.)-.07,.079);
    } else if(z<2.43) {
        strength*=.71+.24*satin+.29*streak;
        if(r>1.23-.54*smoothstep(1.3,2.5,z) && z>.4) tint=mix(tint,copper,.67);
        if(r>1.238 && abs(z-1.11)<.095)strength*=.37+.7*abs(cos(z*143.));
        if(z>.17 && z<1.22 && r<1.13) {
            float fin=fract(a*72./tau);
            strength*=.25+fin*.58+line(fin-.23,.078);
        }
    }
    float rough=stain*.031+.031*streak;
    float3 spec=float3(.058,.089,.135);
    spec+=float3(1.1,1.17,1.22)*(1.72*line(lens-.98,.36)+3.35*line(lens-.71,.056+rough));
    spec+=float3(1.32,.93,.71)*(.78*line(lens+1.09,.42)+1.99*line(lens+1.57,.084));
    spec+=float3(.6,.83,1.)*(1.37*line(abs(lens)-2.86,.23)+.71*line(l.z+.52,.073));
    spec+=float3(.86,.91,1.)*(.16+.35*stain)*smoothstep(.1,.85,-l.y);
    float occ=0.;
    for (int i=1;i<=3;i++) {
        float h=.048*float(i)*float(i);
        occ+=saturate(1.-hull(world+n*h)/h)*.29;
    }
    if(z>2.8 && r>bell(z)+.126) {
        strength*=.65+.45*line(fract(z*86.)-.5,.19);
        tint=mix(tint,copper,.245);
    }
    if(p.y<-.98 && p.x>.904 && z<.77 || p.y>1.27) {
        float b=length(p.yz-float2(-1.14,.16));
        strength*=.67+.35*line(fract(b*72.)-.5,.206);
        tint=silver;
    }
    if (z>2.65) {
        float crown=.68+.32*cos(a*4.21+.14);
        float reflection=.42*line(a-.7,.32)+.26*line(a+.84,.41);
        spec+=float3(.93,1.01,1.3)*(reflection+.06+.18*rim);
        strength*=1.12+.25*crown;
    }
    float bounce=glow*(.038+.54*smoothstep(2.89,5.19,z));
    float3 c=tint*spec*strength*(.65+.31*satin+.26*stain)*(.54+.67*rim);
    c+=bounce*(float3(.215,.375,1.)*(.062+rim*1.31+pow(saturate(l.z),4.))
           +amber*(.19+.44*pow(abs(cos(lens)),8.)));
    c+=amber*glow*line(z-5.13,.006)*1.75;
    if(z>5.10 && n.z>.95) {
        c*=.49+.27*satin+.14*stain;
        c+=amber*glow*.78*line(r-2.06,.019);
    }
    return c*(1.-occ);
}

float trace(float3 eye,float3 ray) {
    float2 span=bounds(eye,ray,2.26,-2.51,5.19+flareLength);
    float d=span.x;
    for(int i=0;i<155 && d<span.y;i++) {
        float3 p=eye+d*ray;
        float sd=hull(p);
        if(sd<.00085)return d;
        d+=sd*.68;
    }
    return 1e3;
}
