//
//  VRTMaterialManager.m
//  React
//
//  Created by Vik Advani on 1/20/16.
//  Copyright © 2016 Viro Media.. All rights reserved.
//
//  Permission is hereby granted, free of charge, to any person obtaining
//  a copy of this software and associated documentation files (the
//  "Software"), to deal in the Software without restriction, including
//  without limitation the rights to use, copy, modify, merge, publish,
//  distribute, sublicense, and/or sell copies of the Software, and to
//  permit persons to whom the Software is furnished to do so, subject to
//  the following conditions:
//
//  The above copyright notice and this permission notice shall be included
//  in all copies or substantial portions of the Software.
//
//  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
//  EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
//  MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
//  IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
//  CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
//  TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
//  SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//

#import <React/RCTConvert.h>
#import "VRTMaterialManager.h"
#import "VRTImage.h"
#import "VRTUIImageWrapper.h"
#import <React/RCTUtils.h>
#import <React/RCTImageSource.h>
#import <ViroKit/VROShaderModifier.h>
#import <ViroKit/VROSemantics.h>
#import <ViroKit/VROTextureUtil.h>
// Video textures are not available on visionOS. VROVideoTextureiOS relies on three
// AVFoundation APIs Apple removed on xros — AVAsset tracksWithMediaType:, the synchronous
// AVPlayerItem seekToTime:, and a __weak delegate that the ARC-off renderer target cannot
// hold — so VROVideoTextureiOS.cpp is not in the visionOS build at all. Guarded here rather
// than excluding this whole file, because material management is otherwise fully supported.
#if !TARGET_OS_VISION
#import <ViroKit/VROVideoTextureiOS.h>
#endif
#import <ViroKit/VROImageiOS.h>
#import "VRTNode.h"

@implementation RCTBridge (VRTMaterialManager)

- (VRTMaterialManager *)materialManager {
    return [self moduleForClass:[VRTMaterialManager class]];
}

@end

#pragma mark WeakMaterialChangeListenerContainer
@interface WeakMaterialChangeListenerContainer : NSObject

@property (nonatomic, weak) id listener;

- (id)initWithListener: (id)listener;

@end

@implementation WeakMaterialChangeListenerContainer

@synthesize listener = _listener;

- (instancetype)initWithListener: (id)listener;
{
    if ((self = [super init])) {
        _listener = listener;
    }
    return self;
}

@end

#pragma mark MaterialWrapper
@interface MaterialWrapper : NSObject {
    
}

- (instancetype)initWithMaterial:(std::shared_ptr<VROMaterial>) material;
- (std::shared_ptr<VROMaterial>)getMaterial;

@end

@implementation MaterialWrapper {
    std::shared_ptr<VROMaterial> _material;
    NSMutableDictionary *_videoTextures;
    std::shared_ptr<VROTexture> _videoTexture;
    NSString *_videoTextureProp;
}

- (instancetype)initWithMaterial:(std::shared_ptr<VROMaterial>) material {
    self = [self init];
    _material = material;
    _videoTextures = [[NSMutableDictionary alloc] init];
    return self;
}

- (void)setVideoTexturePathForMaterialProp:(NSString *)materialPropertyName path:(NSString *)path {
    [_videoTextures setObject:path forKey:materialPropertyName];
}

-(NSDictionary *)getVideoTextures {
    return _videoTextures;
}

// One video plays per material: the diffuse one, or else the first on another slot.
- (void)setVideoTexture:(std::shared_ptr<VROTexture>)texture prop:(NSString *)prop {
    if (_videoTexture && [@"diffuseTexture" caseInsensitiveCompare:prop] != NSOrderedSame) {
        return;
    }
    _videoTexture = texture;
    _videoTextureProp = prop;
}

- (std::shared_ptr<VROTexture>)videoTexture {
    return _videoTexture;
}

- (NSString *)videoTextureProp {
    return _videoTextureProp;
}

- (std::shared_ptr<VROMaterial>)getMaterial {
    return _material;
}

@end

@implementation VRTMaterialManager {
    
    // Dictionary of images, so we only load images once
    NSMutableDictionary *_imageDictionary;
    NSMutableDictionary *_materialDictionary;
    NSMutableDictionary *_materialChangeListeners;
    
    // This is flipped to true when an EGL context is loaded for the first time;
    // this happens when reloadMaterials is first called. Until we have an EGL
    // context, we do not load materials, we just store them in self.materials.
    BOOL _eglContextLoaded;
}

@synthesize bridge = _bridge;

+ (std::shared_ptr<VROVideoTexture>)createVideoTexture:(NSString *)path
                                         renderContext:(VRORenderContext *)context
                                                driver:(std::shared_ptr<VRODriver>)driver {
    NSURL *videoURL = [NSURL URLWithString:path];
    std::string url = std::string([[videoURL description] UTF8String]);
    
#if TARGET_OS_VISION
    RCTLogWarn(@"[Viro] video textures are not supported on visionOS (%s)", url.c_str());
    return nullptr;
#else
    std::shared_ptr<VROVideoTexture> videoTexture = std::make_shared<VROVideoTextureiOS>();
    videoTexture->loadVideo(url, context->getFrameSynchronizer(), driver);
    videoTexture->prewarm();
    return videoTexture;
#endif
}

RCT_EXPORT_MODULE()

// Invoked each time a new JS file with materials is loaded. Add the
// materials found to our self.materials array, and load the materials
// for the renderer. We add to self.materials so that we can reload all
// materials at once if we move to a new EGL context
RCT_EXPORT_METHOD(setJSMaterials:(NSDictionary *)materials) {
    if (!_materials) {
        _materials = [[NSMutableDictionary alloc] init];
    }
    [_materials addEntriesFromDictionary:materials];
    [self loadMaterials:materials];
}

RCT_EXPORT_METHOD(deleteMaterials:(NSArray *)materials) {
    if (_materialDictionary && materials) {
        for (NSString *material in materials) {
            // Remove material wrapper (RAII will handle cleanup)
            [_materialDictionary removeObjectForKey:material];
            [_materials removeObjectForKey:material];
        }
        // Also remove change listeners for deleted materials
        for (NSString *material in materials) {
            [_materialChangeListeners removeObjectForKey:material];
        }
    }
}

RCT_EXPORT_METHOD(updateShaderUniform:(NSString *)materialName
                  uniformName:(NSString *)uniformName
                  uniformType:(NSString *)uniformType
                  value:(id)value) {
    std::shared_ptr<VROMaterial> vroMaterial = [self getMaterialByName:materialName];
    if (!vroMaterial) {
        RCTLogError(@"Material '%@' not found for uniform update", materialName);
        return;
    }

    [self setUniformForMaterial:vroMaterial name:uniformName type:uniformType value:value];

    // Propagate uniform updates to nodes using this material as a shader override
    [VRTNode updateShaderOverridesForMaterial:materialName];

    // NOTE: Do NOT call updateSubstrate() - it deletes and recreates the shader binding!
    // The uniforms will be bound automatically during rendering via bindMaterialUniforms()
}

// Release the GL-side material objects and images to free memory. _materials holds the
// JS-registered definitions on a bridge-wide singleton and must survive so that
// reloadMaterials can rebuild them when a navigator is mounted again.
- (void)clearAllMaterials {
    [_materialDictionary removeAllObjects];
    [_imageDictionary removeAllObjects];
    [_materialChangeListeners removeAllObjects];
}

- (dispatch_queue_t)methodQueue {
    return dispatch_get_main_queue();
}

- (instancetype)init {
    self = [super init];
    if (self) {
        _materials = [[NSMutableDictionary alloc] init];
        _imageDictionary = [[NSMutableDictionary alloc] init];
        _materialDictionary = [[NSMutableDictionary alloc] init];
        _materialChangeListeners = [[NSMutableDictionary alloc] init];
        _eglContextLoaded = NO;
    }
    return self;
}

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

// Reload all materials; typically used when EGL context switches
- (void)reloadMaterials {
    _eglContextLoaded = YES;
    [_materialDictionary removeAllObjects];
    [self loadMaterials:self.materials];
}

- (void)loadMaterials:(NSDictionary *)materials {
    for (id key in materials) {
        NSDictionary *dictionary = [materials objectForKey:key];
        MaterialWrapper *materialWrapper = [self createMaterial:dictionary name:key];
        [_materialDictionary setObject:materialWrapper forKey:key];
    }
}

- (std::shared_ptr<VROTexture>)createTexture2D:(id)json sRGB:(BOOL)sRGB {
    UIImage *image = [self retrieveImage:json];
    if (!image) {
        return nullptr;
    }
    VROTextureInternalFormat format = [self parseImageFormat:json];
    VROMipmapMode mipmap = [self parseImageMipmapMode:json];
    
    return std::make_shared<VROTexture>(sRGB, mipmap,
                                        std::make_shared<VROImageiOS>(image, format));
}

- (std::shared_ptr<VROTexture>)createTextureCubeMap:(NSDictionary *)cubeMapDict {
    if (![cubeMapDict isKindOfClass:[NSDictionary class]]) {
        RCTLogError(@"Error creating cube map: ensure the nx, px, ny, py, nz, and pz params are passed in the body of the cube map texture");
        return nullptr;
    }
    
    VROTextureInternalFormat format = [self parseImageFormat:cubeMapDict];
    NSMutableDictionary *cubeMapImages = [[NSMutableDictionary alloc] init];
    
    CGFloat cubeSize = -1;
    for(id key in cubeMapDict) {
        UIImage *image = [self retrieveImage:cubeMapDict[key]];
        if (!image) {
            return nullptr;
        }
        [cubeMapImages setObject:image forKey:key];
        
        if (cubeSize < 0) {
            cubeSize = image.size.width;
        }
        
        if (image.size.width != cubeSize || image.size.height != cubeSize) {
            RCTLogError(@"Error loading cube map. Cube map must be square and uniformly sized");
        }
    }
    
    if((cubeMapImages[@"px"] == nil) ||
       (cubeMapImages[@"nx"] == nil) ||
       (cubeMapImages[@"ny"] == nil) ||
       (cubeMapImages[@"py"] == nil) ||
       (cubeMapImages[@"pz"] == nil) ||
       (cubeMapImages[@"nz"] == nil)) {
        
        RCTLogError(@"Some cube map images are null: please check and fix");
        return nullptr;
    }
    
    // create cube texture with following images in this order
    std::vector<std::shared_ptr<VROImage>> cubeImages =  {
        std::make_shared<VROImageiOS>(cubeMapImages[@"px"], format),
        std::make_shared<VROImageiOS>(cubeMapImages[@"nx"], format),
        std::make_shared<VROImageiOS>(cubeMapImages[@"py"], format),
        std::make_shared<VROImageiOS>(cubeMapImages[@"ny"], format),
        std::make_shared<VROImageiOS>(cubeMapImages[@"pz"], format),
        std::make_shared<VROImageiOS>(cubeMapImages[@"nz"], format)
    };
    
    return std::make_shared<VROTexture>(true, cubeImages);
}

- (void)loadProperties:(NSDictionary *)properties forTexture:(std::shared_ptr<VROTexture>)texture {
    NSString *wrapS = [properties objectForKey:@"wrapS"];
    if (wrapS != nil) {
        texture->setWrapS([self convertWrapMode:wrapS]);
    }
    
    NSString *wrapT = [properties objectForKey:@"wrapT"];
    if (wrapT != nil) {
        texture->setWrapT([self convertWrapMode:wrapT]);
    }
    
    NSString *minFilter = [properties objectForKey:@"minificationFilter"];
    if (minFilter != nil) {
        texture->setMinificationFilter([self convertFilterMode:minFilter]);
    }
    
    NSString *magFilter = [properties objectForKey:@"magnificationFilter"];
    if (magFilter != nil) {
        texture->setMagnificationFilter([self convertFilterMode:magFilter]);
    }
    
    NSString *mipFilter = [properties objectForKey:@"mipFilter"];
    if (mipFilter != nil) {
        texture->setMipFilter([self convertFilterMode:mipFilter]);
    }
}

- (UIImage *)retrieveImage:(id)json {
    NSString *path = [self parseImagePath:json];
    
    UIImage *image = path ? _imageDictionary[path] : nil;
    if (!image) {
        image = [self downloadImageSync:json];
        if (!image) {
            id source = [json isKindOfClass:[NSDictionary class]] ? json[@"source"] : nil;
            image = [RCTConvert VRTUIImageWrapper:source].image;
        }
        if (!image) {
            RCTLogWarn(@"[Viro] unable to load the image for a material texture: %@", json);
            return nil;
        }
        if (path) {
            [_imageDictionary setObject:image forKey:path];
        }
    }
    
    return image;
}

- (MaterialWrapper *)createMaterial:(NSDictionary *)material name:(NSString *)materialName {
    std::shared_ptr<VROMaterial> vroMaterial = std::make_shared<VROMaterial>();
    vroMaterial->setName([materialName cStringUsingEncoding:NSASCIIStringEncoding]);
    MaterialWrapper *materialWrapper = [[MaterialWrapper alloc] initWithMaterial:vroMaterial];
    BOOL authoredDepthWrite = NO;

    for (id key in material) {
        NSString *materialPropertyName = (NSString *)key;
        if ([materialPropertyName hasSuffix:@"texture"] || [materialPropertyName hasSuffix:@"Texture"]) {
            if ([materialPropertyName caseInsensitiveCompare:@"reflectiveTexture"] == NSOrderedSame) {
                std::shared_ptr<VROTexture> texture = [self createTextureCubeMap:material[key]];
                if (!texture) {
                    continue;
                }
                [self loadProperties:material forTexture:texture];
                [self setTextureForMaterial:vroMaterial texture:texture name:materialPropertyName];
                continue;
            } 
            
            NSString *path = [self parseImagePath:material[key]];
            if (path != nil) {
                if ([self isVideoTexture:path]) {
#if TARGET_OS_VISION
                    RCTLogWarn(@"[Viro] video texture on material property '%@' ignored: not supported on visionOS", materialPropertyName);
#else
                     std::shared_ptr<VROVideoTextureiOS> texture = std::make_shared<VROVideoTextureiOS>(VROStereoMode::None);
                    [materialWrapper setVideoTexturePathForMaterialProp:materialPropertyName path:path];
                    [materialWrapper setVideoTexture:texture prop:materialPropertyName];
                    [self setTextureForMaterial:vroMaterial texture:texture name:materialPropertyName];
                    [self loadProperties:material forTexture:texture];
#endif
                } else {
                    BOOL sRGB = [materialPropertyName caseInsensitiveCompare:@"diffuseTexture"] == NSOrderedSame
                    || [materialPropertyName caseInsensitiveCompare:@"ambientOcclusionTexture"] == NSOrderedSame;
                    
                    std::shared_ptr<VROTexture> texture = [self createTexture2D:material[key] sRGB:sRGB];
                    if (!texture) {
                        continue;
                    }
                    [self loadProperties:material forTexture:texture];
                    [self setTextureForMaterial:vroMaterial texture:texture name:materialPropertyName];
                }
            }
        }
        else if ([materialPropertyName hasSuffix:@"color"] || [materialPropertyName hasSuffix:@"Color"]){
            //We can set either an image texture or texture color not both.
            NSNumber *number = material[key];
            NSUInteger argb = [number unsignedIntegerValue];
            [self setColorForMaterial:vroMaterial color:argb name:(NSString *)materialPropertyName];
        }
        else {
            if ([@"shininess" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *number = material[key];
                vroMaterial->setShininess([number floatValue]);
            } else if ([@"alpha" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *number = material[key];
                vroMaterial->setTransparency([number floatValue]);
            } else if ([@"fresnelExponent" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *number =  material[key];
                vroMaterial->setFresnelExponent([number floatValue]);
            } else if ([@"lightingModel" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                VROLightingModel lightingModel = [self convertLightingModel:material[key]];
                vroMaterial->setLightingModel(lightingModel);
            } else if ([@"blendMode" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                VROBlendMode blendMode = [self convertBlendMode:material[key]];
                vroMaterial->setBlendMode(blendMode);
            } else if ([@"transparencyMode" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                VROTransparencyMode transparencyMode = [self convertTransparencyMode:material[key]];
                vroMaterial->setTransparencyMode(transparencyMode);
            } else if ([@"writesToDepthBuffer" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *booleanVal = material[key];
                vroMaterial->setWritesToDepthBuffer([booleanVal boolValue]);
                authoredDepthWrite = YES;
            } else if ([@"readsFromDepthBuffer" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *booleanVal = material[key];
                vroMaterial->setReadsFromDepthBuffer([booleanVal boolValue]);
            } else if ([@"colorWriteMask" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSArray *writeMask = material[key];
                vroMaterial->setColorWriteMask([self convertColorMask:writeMask]);
            } else if ([@"diffuseIntensity" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSNumber *floatVal = material[key];
                vroMaterial->getDiffuse().setIntensity([floatVal floatValue]);
            } else if ([@"cullMode" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                VROCullMode cullMode = [self convertCullMode:material[key]];
                vroMaterial->setCullMode(cullMode);
            } else if ([@"bloomThreshold" caseInsensitiveCompare:materialPropertyName]  == NSOrderedSame){
                NSNumber *number =  material[key];
                vroMaterial->setBloomThreshold([number floatValue]);
            } else if ([@"semanticMask" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSDictionary *maskConfig = material[key];
                if ([maskConfig isKindOfClass:[NSDictionary class]]) {
                    NSString *modeStr = maskConfig[@"mode"];
                    VROSemanticMaskMode maskMode = VROSemanticMaskMode::ShowOnly;
                    if ([@"hide" isEqualToString:modeStr]) {
                        maskMode = VROSemanticMaskMode::Hide;
                    } else if ([@"debug" isEqualToString:modeStr]) {
                        maskMode = VROSemanticMaskMode::Debug;
                    }
                    uint16_t labelMask = (uint16_t)[maskConfig[@"labelMask"] unsignedShortValue];
                    vroMaterial->setSemanticMaskMode(maskMode);
                    vroMaterial->setSemanticLabelMask(labelMask);
                    vroMaterial->setSemanticMaskEnabled(true);
                }
            } else if ([@"metalness" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame){
                vroMaterial->getMetalness().setColor({ [material[key] floatValue], 1.0, 1.0, 1.0 });
            } else if ([@"roughness" caseInsensitiveCompare:materialPropertyName]  == NSOrderedSame){
                vroMaterial->getRoughness().setColor({ [material[key] floatValue], 1.0, 1.0, 1.0 });
            } else if ([@"shaderModifiers" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                NSDictionary *modifiers = material[key];
                for (id entryPointKey in modifiers) {
                    NSString *entryPointName = (NSString *)entryPointKey;
                    id modifierValue = modifiers[entryPointKey];
                    
                    // Handle both string and dictionary formats
                    NSString *modifierCode;
                    NSArray *varyingsArray = nil;
                    BOOL requiresSceneDepth = NO;
                    BOOL requiresCameraTexture = NO;
                    if ([modifierValue isKindOfClass:[NSString class]]) {
                        modifierCode = (NSString *)modifierValue;
                    } else if ([modifierValue isKindOfClass:[NSDictionary class]]) {
                        NSDictionary *modifierDict = (NSDictionary *)modifierValue;
                        NSString *uniforms = modifierDict[@"uniforms"];
                        NSString *body = modifierDict[@"body"];
                        if (uniforms && uniforms.length > 0) {
                            modifierCode = [NSString stringWithFormat:@"%@\n%@", uniforms, body ? body : @""];
                        } else {
                            modifierCode = body;
                        }

                        if (!modifierCode) {
                            RCTLogError(@"Shader modifier dictionary must contain 'body' or 'uniforms' key");
                            continue;
                        }

                        // Extract varyings if present
                        if (modifierDict[@"varyings"] && [modifierDict[@"varyings"] isKindOfClass:[NSArray class]]) {
                            varyingsArray = (NSArray *)modifierDict[@"varyings"];
                        }

                        // Extract requiresSceneDepth flag
                        if (modifierDict[@"requiresSceneDepth"]) {
                            requiresSceneDepth = [modifierDict[@"requiresSceneDepth"] boolValue];
                        }
                        // Extract requiresCameraTexture flag
                        if (modifierDict[@"requiresCameraTexture"]) {
                            requiresCameraTexture = [modifierDict[@"requiresCameraTexture"] boolValue];
                        }
                    } else {
                        RCTLogError(@"Shader modifier must be string or dictionary with 'body' key");
                        continue;
                    }

                    VROShaderEntryPoint entryPoint = [self convertEntryPoint:entryPointName];
                    NSArray *lines = [modifierCode componentsSeparatedByString:@"\n"];
                    std::vector<std::string> linesVec;
                    for (NSString *line in lines) {
                        linesVec.push_back(std::string([line UTF8String]));
                    }

                    auto modifier = std::make_shared<VROShaderModifier>(entryPoint, linesVec);

                    // Set varyings if present
                    if (varyingsArray && varyingsArray.count > 0) {
                        std::vector<std::string> varyings;
                        for (NSString *varying in varyingsArray) {
                            varyings.push_back(std::string([varying UTF8String]));
                        }
                        modifier->setVaryings(varyings);
                    }

                    // Set requiresSceneDepth if flagged
                    if (requiresSceneDepth) {
                        modifier->setRequiresSceneDepth(true);
                    }
                    // Set requiresCameraTexture if flagged
                    if (requiresCameraTexture) {
                        modifier->setRequiresCameraTexture(true);
                    }

                    vroMaterial->addShaderModifier(modifier);
                }
            } else if ([@"materialUniforms" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame ||
                       [@"shaderUniforms" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
                id uniformsData = material[key];
                
                if ([uniformsData isKindOfClass:[NSArray class]]) {
                    NSArray *uniforms = (NSArray *)uniformsData;
                    for (id uniform in uniforms) {
                        if (![uniform isKindOfClass:[NSDictionary class]]) {
                            continue;
                        }
                        [self setUniformForMaterial:vroMaterial name:uniform[@"name"] type:uniform[@"type"] value:uniform[@"value"]];
                    }
                } else if ([uniformsData isKindOfClass:[NSDictionary class]]) {
                    // Each entry is {type, value}, or Android's shorthand: a number, or an
                    // array of 2, 3, 4 or 16 numbers.
                    NSDictionary *uniforms = (NSDictionary *)uniformsData;
                    for (NSString *name in uniforms) {
                        id entry = uniforms[name];
                        if ([entry isKindOfClass:[NSDictionary class]]) {
                            [self setUniformForMaterial:vroMaterial name:name type:entry[@"type"] value:entry[@"value"]];
                        } else {
                            [self setUniformForMaterial:vroMaterial name:name type:[self uniformTypeForShorthand:entry] value:entry];
                        }
                    }
                }
            }
        }
    }

    // A translucent material that still writes depth occludes its own far faces, so
    // setting alpha and nothing else turns depth writing off. Only the alpha key can
    // bring transparency under 1 here, so nothing that worked before changes.
    if (!authoredDepthWrite && vroMaterial->getTransparency() < 1) {
        vroMaterial->setWritesToDepthBuffer(false);
    }
    return materialWrapper;
}

- (NSString *)uniformTypeForShorthand:(id)value {
    if ([value isKindOfClass:[NSNumber class]]) {
        return @"float";
    }
    if ([value isKindOfClass:[NSArray class]]) {
        switch ([(NSArray *)value count]) {
            case 2: return @"vec2";
            case 3: return @"vec3";
            case 4: return @"vec4";
            case 16: return @"mat4";
        }
    }
    return nil;
}

// Type names are matched ignoring case, and a vecN takes the first N numbers of a longer
// array, as on Android.
- (void)setUniformForMaterial:(std::shared_ptr<VROMaterial>)vroMaterial
                         name:(NSString *)name
                         type:(NSString *)type
                        value:(id)value {
    if (![name isKindOfClass:[NSString class]] || ![type isKindOfClass:[NSString class]]) {
        RCTLogWarn(@"[Viro] shader uniform '%@' skipped: it needs a name, and a type or a number or array value", name);
        return;
    }
    NSArray *arr = [value isKindOfClass:[NSArray class]] ? (NSArray *)value : nil;
    if ([type caseInsensitiveCompare:@"float"] == NSOrderedSame) {
        if ([value isKindOfClass:[NSNumber class]]) {
            vroMaterial->setShaderUniform(std::string([name UTF8String]), [value floatValue]);
        }
    } else if ([type caseInsensitiveCompare:@"vec2"] == NSOrderedSame) {
        if (arr.count >= 2) {
            vroMaterial->setShaderUniform(std::string([name UTF8String]), VROVector2f([arr[0] floatValue], [arr[1] floatValue]));
        }
    } else if ([type caseInsensitiveCompare:@"vec3"] == NSOrderedSame) {
        if (arr.count >= 3) {
            vroMaterial->setShaderUniform(std::string([name UTF8String]), VROVector3f([arr[0] floatValue], [arr[1] floatValue], [arr[2] floatValue]));
        }
    } else if ([type caseInsensitiveCompare:@"vec4"] == NSOrderedSame) {
        if (arr.count >= 4) {
            vroMaterial->setShaderUniform(std::string([name UTF8String]), VROVector4f([arr[0] floatValue], [arr[1] floatValue], [arr[2] floatValue], [arr[3] floatValue]));
        }
    } else if ([type caseInsensitiveCompare:@"mat4"] == NSOrderedSame) {
        // 16 numbers in the order Android hands to VROMatrix4f(const float *).
        NSArray *arr = (NSArray *)value;
        if (![arr isKindOfClass:[NSArray class]] || arr.count != 16) {
            RCTLogWarn(@"[Viro] mat4 uniform '%@' needs 16 numbers", name);
            return;
        }
        float elements[16];
        for (int i = 0; i < 16; i++) {
            elements[i] = [arr[i] floatValue];
        }
        vroMaterial->setShaderUniform(std::string([name UTF8String]), VROMatrix4f(elements));
    } else if ([type caseInsensitiveCompare:@"sampler2D"] == NSOrderedSame) {
        std::shared_ptr<VROTexture> texture = [self createTexture2D:value sRGB:YES];
        if (texture) {
            vroMaterial->setShaderUniform(std::string([name UTF8String]), texture);
        }
    }
}

- (void) setPbrPropertyForMaterial:(VROMaterialVisual &)materialVisual
                       property:(id)property {
    if ([property isKindOfClass:[NSNumber class]]){
        materialVisual.setColor({ [property floatValue], 1.0, 1.0, 1.0 });
    } else {
        std::shared_ptr<VROTexture> texture = [self createTexture2D:property sRGB:false];
        materialVisual.setTexture(texture);
    }
}

- (void) setColorForMaterial:(std::shared_ptr<VROMaterial>)material
                      color:(NSUInteger)color
                       name:(NSString *)materialPropertyName {
    
    //parse the int into seperate color components.
    CGFloat a = ((color >> 24) & 0xFF) / 255.0;
    CGFloat r = ((color >> 16) & 0xFF) / 255.0;
    CGFloat g = ((color >> 8) & 0xFF) / 255.0;
    CGFloat b = (color & 0xFF) / 255.0;
    
    VROVector4f vecColor(r, g, b, a);
    if ([@"diffuseColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getDiffuse().setColor(vecColor);
    } else if([@"chromaKeyFilteringColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        VROVector3f vecColorRGB(r, g, b);
        material->setChromaKeyFilteringColor(vecColorRGB);
        material->setChromaKeyFilteringEnabled(true);
    } else if ([@"specularColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getSpecular().setColor(vecColor);
    } else if ([@"normalColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getNormal().setColor(vecColor);
    } else if ([@"reflectiveColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getReflective().setColor(vecColor);
    } else if ([@"emissionColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getEmission().setColor(vecColor);
    } else if ([@"multiplyColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getMultiply().setColor(vecColor);
    } else if ([@"ambientOcclusionColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getAmbientOcclusion().setColor(vecColor);
    } else if ([@"selfIlluminationColor" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getSelfIllumination().setColor(vecColor);
    }
}

- (void)setTextureForMaterial:(std::shared_ptr<VROMaterial>)material texture:(std::shared_ptr<VROTexture>)texture name:(NSString *)materialPropertyName {
    if([@"diffuseTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getDiffuse().setTexture(texture);
    } else if([@"specularTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getSpecular().setTexture(texture);
    } else if([@"normalTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getNormal().setTexture(texture);
    } else if([@"reflectiveTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getReflective().setTexture(texture);
    } else if([@"emissionTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getEmission().setTexture(texture);
    } else if([@"multiplyTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getMultiply().setTexture(texture);
    } else if([@"ambientOcclusionTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getAmbientOcclusion().setTexture(texture);
    } else if([@"selfIlluminationTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame) {
        material->getSelfIllumination().setTexture(texture);
    } else if ([@"metalnessTexture" caseInsensitiveCompare:materialPropertyName] == NSOrderedSame){
        material->getMetalness().setTexture(texture);
    } else if ([@"roughnessTexture" caseInsensitiveCompare:materialPropertyName]  == NSOrderedSame){
        material->getRoughness().setTexture(texture);
    } else if ([@"ambientOcclusionTexture" caseInsensitiveCompare:materialPropertyName]  == NSOrderedSame){
        material->getAmbientOcclusion().setTexture(texture);
    }
}

//Convert string to propert VROLightingModel enum,
- (VROLightingModel)convertLightingModel:(NSString *)name {
    
    if ([@"Phong" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROLightingModel::Phong;
    } else if ([@"Blinn" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROLightingModel::Blinn;
    } else if ([@"Lambert" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROLightingModel::Lambert;
    } else if ([@"Constant" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROLightingModel::Constant;
    } else if ([@"PBR" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROLightingModel::PhysicallyBased;
    }
    //return default if nothing else matches
    return VROLightingModel::Blinn;
}

- (VROShaderEntryPoint)convertEntryPoint:(NSString *)name {
    if ([@"geometry" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROShaderEntryPoint::Geometry;
    } else if ([@"vertex" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROShaderEntryPoint::Vertex;
    } else if ([@"surface" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROShaderEntryPoint::Surface;
    } else if ([@"fragment" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROShaderEntryPoint::Fragment;
    } else if ([@"lightingModel" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROShaderEntryPoint::LightingModel;
    }
    return VROShaderEntryPoint::Fragment;
}

- (VROFilterMode)convertFilterMode:(NSString *)name {
    if ([@"Nearest" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROFilterMode::Nearest;
    }
    else if([@"Linear" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROFilterMode::Linear;
    }
    else {
        return VROFilterMode::Linear; // Default
    }
}

- (VROWrapMode)convertWrapMode:(NSString *)name {
    if ([@"Clamp" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROWrapMode::Clamp;
    }
    else if([@"Repeat" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROWrapMode::Repeat;
    }
    else if([@"Mirror" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROWrapMode::Mirror;
    }
    else {
        return VROWrapMode::Clamp; // Default
    }
}

- (VROColorMask)convertColorMask:(NSArray *)maskArray {
    VROColorMask mask = VROColorMaskNone;
    for (NSString *maskString : maskArray) {
        if ([maskString caseInsensitiveCompare:@"Red"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskRed);
        } else if ([maskString caseInsensitiveCompare:@"Green"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskGreen);
        } else if ([maskString caseInsensitiveCompare:@"Blue"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskBlue);
        } else if ([maskString caseInsensitiveCompare:@"Alpha"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskAlpha);
        } else if ([maskString caseInsensitiveCompare:@"All"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskAll);
        } else if ([maskString caseInsensitiveCompare:@"None"] == NSOrderedSame) {
            mask = (VROColorMask) (mask | VROColorMaskNone);
        }
    }
    return mask;
}

- (BOOL)isVideoTexture:(NSString *)path {
    if ([path containsString:@".mp4"]) {
        return true;
    }
    return false;
}

- (NSString *)parseImagePath:(id)json {
    NSString *path;
    if ([json isKindOfClass:[NSString class]]) {
        path = json;
    }
    
    // The image dictionary is either the top-level element of diffuse-texture,
    // or it's under the 'source' key.
    else if ([json isKindOfClass:[NSDictionary class]]) {
        NSDictionary *dictionary = (NSDictionary *)json;
        if ([dictionary objectForKey:@"source"]) {
            dictionary = [dictionary objectForKey:@"source"];
        }
        if (![dictionary isKindOfClass:[NSDictionary class]]) {
            RCTLogConvertError(json, @"an image");
            return nil;
        }
        
        path = [RCTConvert NSString:dictionary[@"uri"]];
        if (!path) {
            return nil;
        }
    }
    else {
        RCTLogConvertError(json, @"an image");
        return nil;
    }
    return path;
}

- (VROTextureInternalFormat)parseImageFormat:(id)json {
    VROTextureInternalFormat format = VROTextureInternalFormat::RGBA8;
    if ([json isKindOfClass:[NSDictionary class]]) {
        NSDictionary *dictionary = (NSDictionary *)json;
        
        NSObject *formatValue = [dictionary objectForKey:@"format"];
        if (formatValue) {
            format = [RCTConvert VROTextureInternalFormat:[json objectForKey:@"format"]];
        }
    }
    return format;
}

- (VROMipmapMode)parseImageMipmapMode:(id)json {
    VROMipmapMode mipmapMode = VROMipmapMode::Runtime;
    if ([json isKindOfClass:[NSDictionary class]]) {
        NSDictionary *dictionary = (NSDictionary *)json;
        
        NSObject *boolValue = [dictionary objectForKey:@"mipmap"];
        if (boolValue) {
            if (![RCTConvert BOOL:boolValue]) {
                mipmapMode = VROMipmapMode::None;
            }
        }
    }
    return mipmapMode;
}

- (VROBlendMode)convertBlendMode:(NSString *)name {
    if ([@"None" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::None;
    } else if([@"Alpha" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::Alpha;
    } else if([@"Add" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::Add;
    } else if([@"Subtract" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::Subtract;
    } else if([@"Multiply" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::Multiply;
    } else if([@"Screen" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROBlendMode::Screen;
    }
    return VROBlendMode::None;
}

- (VROTransparencyMode)convertTransparencyMode:(NSString *)name {
    if ([@"AOne" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROTransparencyMode::AOne;
    } else if([@"RGBZero" caseInsensitiveCompare:name] == NSOrderedSame) {
        return VROTransparencyMode::RGBZero;
    }  //return default if nothing else matches
    return VROTransparencyMode::AOne;
}

- (VROCullMode)convertCullMode:(NSString *)name {
    if ([name caseInsensitiveCompare:@"Front"] == NSOrderedSame) {
        return VROCullMode::Front;
    }
    else if ([name caseInsensitiveCompare:@"None"] == NSOrderedSame) {
        return VROCullMode::None;
    }
    else {
        // Default if nothing else matches
        return VROCullMode::Back;
    }
}

// clearAllMaterials drops every built material when a navigator goes away, because its textures
// belong to that navigator's GL context. A lookup after that rebuilds from the JS definition.
- (MaterialWrapper *)wrapperForName:(NSString *)name {
    MaterialWrapper *materialWrapper = name ? _materialDictionary[name] : nil;
    if (materialWrapper == nil && name != nil) {
        NSDictionary *definition = _materials[name];
        if (definition != nil) {
            materialWrapper = [self createMaterial:definition name:name];
            [_materialDictionary setObject:materialWrapper forKey:name];
        }
    }
    return materialWrapper;
}

- (std::shared_ptr<VROMaterial>)getMaterialByName:(NSString *)name {
    MaterialWrapper *materialWrapper = [self wrapperForName:name];
    if(materialWrapper != nil){
        return [materialWrapper getMaterial];
    }
    return nil;
}

- (void)loadVideoTextureForMaterial:(NSString *)materialName driver:(std::shared_ptr<VRODriver>)driver context:(VRORenderContext *)context
{
    MaterialWrapper *materialWrapper = [self wrapperForName:materialName];
    NSDictionary *videoTextureDict = [materialWrapper getVideoTextures];
    if ([videoTextureDict count] == 0) {
        RCTLogWarn(@"No video textures found for material: %@", materialName);
        return;
    }
    
    std::shared_ptr<VROVideoTexture> videoTexture = std::dynamic_pointer_cast<VROVideoTexture>([materialWrapper videoTexture]);
    if (!videoTexture) {
        return;
    }
        RCTImageSource *imageSource = [RCTConvert RCTImageSource:videoTextureDict[[materialWrapper videoTextureProp]]];
        NSURL *videoURL = imageSource.request.URL;
        std::string url = std::string([[videoURL description] UTF8String]);
        videoTexture->loadVideo(url, context->getFrameSynchronizer(), driver);
        // update video texture listeners.
        WeakMaterialChangeListenerContainer *weakMaterialChangeListener = _materialChangeListeners[materialName];
    if (weakMaterialChangeListener != nil && weakMaterialChangeListener.listener != nil) {
       id<VRTMaterialChangedDelegate> delegate =   (id<VRTMaterialChangedDelegate>)weakMaterialChangeListener.listener;
        [delegate videoMaterialDidChange:materialName];
    }
}

- (std::shared_ptr<VROTexture>)videoTextureForMaterialName:(NSString *)name {
    MaterialWrapper *materialWrapper = [self wrapperForName:name];
    return materialWrapper ? [materialWrapper videoTexture] : nullptr;
}

- (NSDictionary *)getVideoTexturesForMaterialName:(NSString *)name {
    MaterialWrapper *materialWrapper = [self wrapperForName:name];
    if (materialWrapper != nil && ([[materialWrapper getVideoTextures] count] > 0) ){
        return [materialWrapper getVideoTextures];
    }
    return nil;
}


- (BOOL)isVideoMaterial:(NSString *)materialName {
    MaterialWrapper *materialWrapper = [self wrapperForName:materialName];
    if(materialWrapper != nil && ([[materialWrapper getVideoTextures] count] > 0) ){
        return YES;
    }
    return NO;
}

- (void)addMaterialChangedListener:(NSString *)name listener:(id<VRTMaterialChangedDelegate>)listener {
    WeakMaterialChangeListenerContainer *weakListener = [[WeakMaterialChangeListenerContainer alloc] initWithListener:listener];
    [_materialChangeListeners setObject:weakListener forKey:name];
}

- (void)removeMaterialChangedListener:(NSString *)name listener:(id<VRTMaterialChangedDelegate>)listener {
    // Remove the listener for the given material name
    // This prevents memory leaks by ensuring deallocated objects are not called back
    WeakMaterialChangeListenerContainer *weakListener = [_materialChangeListeners objectForKey:name];
    if (weakListener != nil && weakListener.listener == listener) {
        [_materialChangeListeners removeObjectForKey:name];
    }
}

// DEPRECATED: this is only in place for Beta. This needs to be
//             replaced with asynchronous image loading.
//             Tracked by VIRO-912
- (UIImage *)downloadImageSync:(id)json {
    VRTUIImageWrapper *uiImageWrapper = [RCTConvert VRTUIImageWrapper:json];
    if(uiImageWrapper != nil){
        return uiImageWrapper.image;
    }
    return nil;
}

#pragma mark - Memory Management

// Called when React Native bridge is invalidated
- (void)invalidate {
    [self clearAllMaterials];
}

// Dealloc to ensure cleanup if module is deallocated
- (void)dealloc {
    // Clear all caches to release GPU memory
    // RAII will handle cleanup of materials and textures
    [_materialDictionary removeAllObjects];
    _materialDictionary = nil;

    [_imageDictionary removeAllObjects];
    _imageDictionary = nil;

    [_materialChangeListeners removeAllObjects];
    _materialChangeListeners = nil;

    [_materials removeAllObjects];
    _materials = nil;
}

@end
