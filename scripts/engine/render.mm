// Offline renderer for the portfolio hero. Writes uncompressed RGBA frames to stdout.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <random>

struct Params { int size; float time; int frame; int steps; };

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 6) {
            fprintf(stderr, "Usage: render side startSeconds frameCount fps raySteps\n");
            return 1;
        }
        int side = atoi(argv[1]), frames = atoi(argv[3]), steps = atoi(argv[5]);
        float start = atof(argv[2]), fps = atof(argv[4]);
        id<MTLDevice> gpu = MTLCreateSystemDefaultDevice();
        if (!gpu) {fprintf(stderr, "No Metal device\n"); return 2;}
        NSError *error = nil;
        NSString *source = [NSString stringWithContentsOfFile:@"scripts/engine/chamber.metal" encoding:NSUTF8StringEncoding error:&error];
        id<MTLLibrary> lib = [gpu newLibraryWithSource:source options:nil error:&error];
        if (!lib) { NSLog(@"%@",error); return 3; }
        id<MTLComputePipelineState> pipeline = [gpu newComputePipelineStateWithFunction:[lib newFunctionWithName:@"engine"] error:&error];
        if (!pipeline) {NSLog(@"%@", error); return 4;}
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
        int bytes = 4*side*side;
        id<MTLBuffer> target = [gpu newBufferWithLength:bytes options:MTLResourceStorageModeShared];
        double begin = CFAbsoluteTimeGetCurrent();
        for (int frame=0; frame<frames; ++frame) @autoreleasepool {
            Params params = {side, start + frame/fps, frame, steps};
            id<MTLCommandBuffer> command = [queue commandBuffer];
            id<MTLComputeCommandEncoder> encoder = [command computeCommandEncoder];
            [encoder setComputePipelineState:pipeline];
            [encoder setBuffer:target offset:0 atIndex:0];
            [encoder setBytes:&params length:sizeof(params) atIndex:1];
            [encoder setTexture:tex atIndex:0];
            [encoder dispatchThreads:MTLSizeMake(side,side,1) threadsPerThreadgroup:MTLSizeMake(16,16,1)];
            [encoder endEncoding];
            [command commit];
            [command waitUntilCompleted];
            if (command.error) {NSLog(@"%@",command.error);return 5;}
            if(fwrite(target.contents,1,bytes,stdout)!=bytes) return 6;
            if(frame%30==0||frame==frames-1) fprintf(stderr,"%d/%d frames in %.2fs\n",frame+1,frames,CFAbsoluteTimeGetCurrent()-begin);
        }
    }
}
