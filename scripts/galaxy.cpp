// Build the galaxy's three density channels. No photographs are needed.
// c++ -std=c++17 -O3 scripts/galaxy.cpp -o tmp/field && tmp/field > tmp/field.ppm
// cwebp -q 88 -resize 2048 2048 -sharp_yuv -m 5 tmp/field.ppm -o assets/orbit/field.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <random>
#include <thread>
#include <vector>
using namespace std;

constexpr int sizePx = 2560;
float lattice[1024*1024];
unsigned char image[sizePx*sizePx*3];
float blend(float a,float b,float t){return a+(b-a)*t;}
float smooth(float x){return x*x*(3-2*x);}
float sample(int x,int y){return lattice[(x&1023)+(y&1023)*1024];}
float noise(float x,float y){
    const int i=floor(x),j=floor(y);
    const float u=smooth(x-i),v=smooth(y-j);
    return blend(blend(sample(i,j),sample(i+1,j),u),blend(sample(i,j+1),sample(i+1,j+1),u),v);
}
float clouds(float x,float y,int n=7,float scale=.62f){
    float sum=0,amplitude=.66f;
    for(int i=0;i<n;i++){
        sum+=amplitude*noise(x,y);
        float a=x;
        x=1.655f*a+1.28f*y+51.3f;
        y=-1.28f*a+1.655f*y+20.8f;
        amplitude*=scale;
    }
    return sum;
}
float peak(float v){return expf(-v*v);}
unsigned char channel(float x){return (unsigned char)(clamp(x,0.f,1.f)*255+.5f);}

void field(int begin,int step){
    for(int j=begin;j<sizePx;j+=step) for(int i=0;i<sizePx;i++){
        float x=(2.f*i-sizePx)/sizePx, y=(sizePx-2.f*j)/sizePx;
        const float s=clouds(x*4+13,y*4,6), t=clouds(x*4,y*4+21,6);
        const float a=clouds(x*28,y*28+95,6), b=clouds(x*28+77,y*28,6);
        float u=x+.021f*s+.006f*a, v=y+.021f*t+.006f*b;
        const float r=hypot(u,v);
        const float wind=4.95f*log(1+5.7f*r);
        const float theta=atan2(v,u)+wind;
        const float m=r*cos(theta), n=r*sin(theta);
        const float curl=clouds(m*13,n*12,6);
        const float lane=clouds(35*m+1.1f*b,35*n+1.1f*a,6);
        const float detail=clouds(113*u,113*v,5,.71f);
        const float cloud=clouds(29*u+.7f*b,29*v+.8f*a,7,.69f);
        const float turn=theta+.12f*s+.075f*curl+.09f*sin(theta*3+2*r);
        const float main=peak(2.78f*sin(turn));
        const float secondary=peak(4.3f*sin(2*theta+.68f*s+.6f+3*r));
        const float outer=peak(3.4f*sin(3*theta-.43f*t-8*r));
        const float ridge=main+.43f*secondary+.3f*outer;
        const float texture=.51f*cloud+.45f*curl+.41f*lane+.38f*detail+.15f*b;
        const float glow=(.155f+.90f*ridge)*exp(.95f*texture);
        const float veins=peak(6.5f*sin(turn-.27f+.12f*lane));
        const float matter=.085f+.36f*ridge+.67f*veins+.28f*outer;
        const float depth=matter*exp(1.28f*lane-.53f*cloud+.82f*detail+.45f*t);
        const float clusters=(.36f+.69f*main)*exp(1.55f*cloud+.64f*detail+.8f*s+.63f*lane);
        const int id=(i+j*sizePx)*3;
        image[id]=channel(sqrt(glow)*.49f);
        image[id+1]=channel(sqrt(depth)*.52f);
        image[id+2]=channel(sqrt(clusters)*.36f);
    }
}
int main(){
    mt19937 rng(42);
    for(float& v:lattice)v=float(rng())/2147483648.f-1;
    vector<thread> threads;
    for(int i=0;i<8;i++)threads.emplace_back(field,i,8);
    for(auto& worker:threads)worker.join();
    printf("P6\n%d %d\n255\n",sizePx,sizePx);
    fwrite(image,1,sizeof(image),stdout);
}
