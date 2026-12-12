// Run from the repository root. Render linear HDR, build an optical scatter
// pyramid, then expose and convert to RGBA for the encoder.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <random>

struct Params { int width, height; float time; int steps; };

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 7) {
            fprintf(stderr, "Usage: render width height startSeconds frameCount fps raySteps\n");
            return 1;
        }
        int width = atoi(argv[1]), height = atoi(argv[2]), frames = atoi(argv[4]), steps = atoi(argv[6]);
        float start = atof(argv[3]), fps = atof(argv[5]);
        if (width < 1 || height < 1 || frames < 1 || steps < 1 || fps <= 0) return 1;
        id<MTLDevice> gpu = MTLCreateSystemDefaultDevice();
        if (!gpu) {fprintf(stderr, "No Metal device\n"); return 2;}
        NSError *error = nil;
        NSMutableString *source = [NSMutableString string];
        for (NSString *name in @[@"common", @"metalwork", @"flow", @"chamber", @"optics"]) {
            NSString *path = [NSString stringWithFormat:@"scripts/engine/%@.metal", name];
            NSString *part = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&error];
            if (!part) {NSLog(@"%@",error);return 3;}
            [source appendFormat:@"\n#line 1 \"%@\"\n%@\n",path,part];
        }
        id<MTLLibrary> lib = [gpu newLibraryWithSource:source options:nil error:&error];
        if (!lib) { NSLog(@"%@",error); return 3; }
        id<MTLComputePipelineState> main = [gpu newComputePipelineStateWithFunction:[lib newFunctionWithName:@"engine"] error:&error];
        id<MTLComputePipelineState> post = [gpu newComputePipelineStateWithFunction:[lib newFunctionWithName:@"optics"] error:&error];
        if (!main || !post) {NSLog(@"%@", error); return 4;}
        id<MTLCommandQueue> queue = [gpu newCommandQueue];
        MTLTextureDescriptor *spec = [MTLTextureDescriptor new];
        spec.textureType = MTLTextureType3D;
        spec.pixelFormat = MTLPixelFormatR8Unorm;
        spec.storageMode = MTLStorageModeShared;
        spec.width = spec.height = spec.depth = 128;
        id<MTLTexture> tex = [gpu newTextureWithDescriptor:spec];
        std::vector<uint8_t> noise(128*128*128);
        std::mt19937 gen(42);
        for (auto &v:noise) v = gen() >> 24;
        [tex replaceRegion:MTLRegionMake3D(0,0,0,128,128,128) mipmapLevel:0 slice:0 withBytes:noise.data() bytesPerRow:128 bytesPerImage:128*128];
        MTLTextureDescriptor *surface = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA16Float width:width height:height mipmapped:YES];
        surface.storageMode = MTLStorageModePrivate;
        surface.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
        id<MTLTexture> hdr = [gpu newTextureWithDescriptor:surface];
        int bytes = 4*width*height;
        id<MTLBuffer> target = [gpu newBufferWithLength:bytes options:MTLResourceStorageModeShared];
        double begin = CFAbsoluteTimeGetCurrent();
        for (int frame=0; frame<frames; ++frame) @autoreleasepool {
            Params params = {width,height,start+frame/fps,steps};
            id<MTLCommandBuffer> command = [queue commandBuffer];
            for (int pass=0;pass<2;pass++) {
                id<MTLComputeCommandEncoder> encoder = [command computeCommandEncoder];
                [encoder setComputePipelineState:pass?post:main];
                [encoder setBuffer:target offset:0 atIndex:0];
                [encoder setBytes:&params length:sizeof(params) atIndex:1];
                [encoder setTexture:tex atIndex:0];
                [encoder setTexture:hdr atIndex:1];
                [encoder dispatchThreads:MTLSizeMake(width,height,1) threadsPerThreadgroup:MTLSizeMake(16,16,1)];
                [encoder endEncoding];
                if(!pass) {
                    id<MTLBlitCommandEncoder> blit = [command blitCommandEncoder];
                    [blit generateMipmapsForTexture:hdr];
                    [blit endEncoding];
                }
            }
            [command commit];
            [command waitUntilCompleted];
            if (command.error) {NSLog(@"%@",command.error);return 5;}
            if(fwrite(target.contents,1,bytes,stdout)!=bytes) return 6;
            if(frame%30==0||frame==frames-1) fprintf(stderr,"%d/%d frames in %.2fs\n",frame+1,frames,CFAbsoluteTimeGetCurrent()-begin);
        }
    }
}
