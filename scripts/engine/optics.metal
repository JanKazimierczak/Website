kernel void optics(device uchar4* out [[buffer(0)]],constant Params& u [[buffer(1)]],
                   texture2d<float,access::sample> hdr [[texture(1)]],uint2 id [[thread_position_in_grid]]) {
    constexpr sampler linearFilter(coord::normalized,address::clamp_to_edge,filter::linear,mip_filter::linear);
    float2 uv=(float2(id)+.5)/float2(u.width,u.height);
    float2 offset=uv-.5;
    float strength=dot(offset,offset);
    float2 shift=offset*strength*.0028;
    float3 col=hdr.read(id).rgb;
    col.r=hdr.sample(linearFilter,uv-shift,level(0.)).r;
    col.b=hdr.sample(linearFilter,uv+shift,level(0.)).b;
    float3 bloom=0.;
    for(int i=0;i<4;i++) {
        float levelIndex=log2(float(u.height)/900.)+2.6+1.49*float(i);
        float2 spread=exp2(levelIndex)*.68/float2(u.width,u.height);
        float3 blur=0.;
        for(int j=0;j<5;j++) {
            float angle=tau*float(j)*.2;
            blur+=hdr.sample(linearFilter,uv+spread*float2(cos(angle),sin(angle)),level(levelIndex)).rgb;
        }
        bloom+=.2*blur*(.063-float(i)*.0086);
    }
    col=col*.91+bloom;
    col*=1.-.61*smoothstep(.057,.522,strength);
    // Compress highlights with a soft shoulder while keeping dark metal dark.
    col=saturate((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14));
    col=pow(col,float3(.51));
    col+=.009*(hash(float2(id)+floor(u.time*30.))-.5);
    out[id.y*u.width+id.x]=uchar4(uchar3(saturate(col)*255.),255);
}
