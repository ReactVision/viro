//
//  VROGLTFLoader.h
//  ViroRenderer
//
//  Copyright © 2018 Viro Media. All rights reserved.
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

#ifndef VROGLTFLoader_h
#define VROGLTFLoader_h

#include <vector>
#include <string>
#include <memory>
#include <map>
#include <functional>
#include <set>
#include "VROGeometrySource.h"
#include "VROGeometryElement.h"
#include "VROMaterial.h"
#include "VROModelIOUtil.h"
#include "VROByteBuffer.h"
#include "VROVector3f.h"
#include "VROQuaternion.h"

class VROMorpher;
class VRONode;
class VROVertexBuffer;
class VROTexture;
class VROGeometry;
class VROSkinner;
class VROSkeleton;
class VROTaskQueue;
class VROSkeletalAnimation;
class VROKeyframeAnimation;
class VROKeyframeAnimationFrame;

namespace tinygltf {
    class Model;
    class Scene;
    class Accessor;
    class Mesh;
    class Material;
    class Texture;
    class Parameter;
    class Primitive;
    class Skin;
    class Animation;
    class AnimationSampler;
    class AnimationChannel;
    class Buffer;
    class BufferView;
    class Camera;
}

/*
 Enum representing the format of the data stored within the buffers of a GLTF model.
 Each GLTFType is associated with a value that represents the number of
 GLTFTypeComponent contained within this GTLFType. For example, GLTFType::VEC3 has 3
 GLTFTypeComponent components.
 */
enum class GLTFType {
    Scalar,
    Vec2,
    Vec3,
    Vec4,
    Mat2,
    Mat3,
    Mat4
};

/*
 Enum representing the byte size of a single GLTFTypeComponent contained within a GLTFType.
 */
enum class GLTFTypeComponent {
    Byte,
    UnsignedByte,
    Short,
    UnsignedShort,
    UnsignedInt,
    Float
};

/*
 Handles the loading of a GLTF model that is represented by a given .gltf or .glb file.
 TinyGltf is used to parse raw GTLF data into a tinygltf::Model format, after which we then
 use to construct a tree of VRONodes and VROGeometries representing the 3D model.
 */
class VROGLTFLoader {
public:
    static void loadGLTFFromResource(std::string gltfManifestFilePath,
                                     const std::map<std::string, std::string> overwriteResourceMap,
                                     VROResourceType resourceType,
                                     std::shared_ptr<VRONode> rootNode,
                                     bool isGLTFBinary,
                                     std::shared_ptr<VRODriver> driver,
                                     std::function<void(std::shared_ptr<VRONode> node, bool success)> onFinish = nullptr);

private:
    // Functions for processing basic components required for constructing a 3D Model in Viro.
    static bool processScene(const tinygltf::Model &gModel, std::shared_ptr<VRONode> rootNode, const tinygltf::Scene &gScene,
                             std::shared_ptr<VRODriver> driver);
    static bool processNode(const tinygltf::Model &gModel, std::shared_ptr<VRONode> &sceneNode, int gNodeIndex,
                            std::shared_ptr<VRODriver> driver);
    static bool processCamera(const tinygltf::Model &gModel, std::shared_ptr<VRONode> &node, int cameraIndex);
    static bool processLight(const tinygltf::Model &gModel, std::shared_ptr<VRONode> &node, int lightIndex);
    static bool processMesh(const tinygltf::Model &gModel, std::shared_ptr<VRONode> &node, const tinygltf::Mesh &gMesh,
                            int meshIndex, std::shared_ptr<VRODriver> driver);
    static bool processSkin(const tinygltf::Model &gModel, std::shared_ptr<VRONode> &node, int skinIndex);
    static bool processVertexElement(const tinygltf::Model &gModel, const tinygltf::Primitive &gPrimitive,
                                     std::vector<std::shared_ptr<VROGeometryElement>> &element);
    static bool processVertexAttributes(const tinygltf::Model &gModel, std::map<std::string, int> &gAttributes,
                                        std::vector<std::shared_ptr<VROGeometrySource>> &sources,
                                        size_t geoElementIndex,
                                        std::shared_ptr<VRODriver> driver,
                                        int texcoordSet = 0,
                                        int texcoord1Set = -1);
    static void processTangent(std::vector<std::shared_ptr<VROGeometryElement>> &elements,
                               std::vector<std::shared_ptr<VROGeometrySource>> &sources, size_t geoElementIndex);
    static void regenerateTangent(std::vector<VROVector3f> &posArray,
                                  std::vector<VROVector3f> &normArray,
                                  std::vector<VROVector3f> &texCoordArray,
                                  std::vector<int> &elementIndicesArray,
                                  std::vector<VROVector4f> &generatedTangents);
    static bool processMorphTargets(const tinygltf::Model &gModel,
                                    const tinygltf::Mesh &gMesh,
                                    const tinygltf::Primitive &gPrimitive,
                                    std::shared_ptr<VROMaterial> &material,
                                    std::vector<std::shared_ptr<VROGeometrySource>> &sources,
                                    std::vector<std::shared_ptr<VROGeometryElement>> &elements,
                                    std::map<int, std::shared_ptr<VROMorpher>> &morphers,
                                    std::shared_ptr<VRODriver> driver);
    static std::string getMorphTargetName(const tinygltf::Model &gModel,
                                          const tinygltf::Mesh &gMesh,
                                          const tinygltf::Primitive &gPrimtive, int targetIndex);

    static void injectGLTF(std::shared_ptr<VRONode> gltfNode, std::shared_ptr<VRONode> rootNode,
                           std::shared_ptr<VRODriver> driver, std::function<void(std::shared_ptr<VRONode> node, bool success)> onFinish);
    
    static std::shared_ptr<VROGeometrySource> buildGeometrySource(VROGeometrySourceSemantic attributeType,
                                                                  GLTFType gType,
                                                                  GLTFTypeComponent gTypeComponent,
                                                                  const tinygltf::Accessor &gAttributeAccesor,
                                                                  const tinygltf::BufferView &gIndiceBufferView,
                                                                  std::shared_ptr<VROVertexBuffer> vbo);
    static std::shared_ptr<VROGeometrySource> buildBoneWeightSource(GLTFType gType,
                                                                    GLTFTypeComponent gTypeComponent,
                                                                    const tinygltf::Accessor &gAttributeAccesor,
                                                                    const tinygltf::BufferView &gIndiceBufferView,
                                                                    const tinygltf::Buffer &gbuffer);

    // Processing of GTLF Materials and Textures into VROMaterials and VROTextures
    static std::shared_ptr<VROMaterial> getMaterial(const tinygltf::Model &gModel, const tinygltf::Material &gMat);
    static std::shared_ptr<VROTexture> getTexture(const  tinygltf::Model &gModel, std::map<std::string, tinygltf::Parameter> gPropMap,
                                                  std::string targetedTextureName, bool srgb);
    static std::shared_ptr<VROTexture> getTexture(const tinygltf::Model &gModel, const tinygltf::Texture &texture, bool srgb);
    static void processPBR(const tinygltf::Model &gModel, std::shared_ptr<VROMaterial> &texture, const tinygltf::Material &gMat);

    // Conversion of GLTF Semantics to VRO Semantics
    static bool getPrimitiveType(int mode, VROGeometryPrimitiveType &type);
    static bool getComponentType(const tinygltf::Accessor &accessor, GLTFTypeComponent &typeComponent);
    static bool getComponent(const tinygltf::Accessor &accessor, GLTFType &type);
    static VROGeometrySourceSemantic getGeometryAttribute(std::string attributeName);
    static VROFilterMode getFilterMode(int mode);
    static VROFilterMode getMipFilterMode(int mode);
    static VROWrapMode getWrappingMode(int mode);

    // Sparse accessor support
    static bool applySparseAccessorData(const tinygltf::Model &gModel,
                                        const tinygltf::Accessor &accessor,
                                        std::vector<unsigned char> &outputData);

    // Materializes an accessor into a dense, tightly-packed buffer of exactly accessor.count
    // elements. Needed whenever the accessor isn't one contiguous memory window: sparse
    // accessors only encode the elements that differ from a base, and per spec that base is
    // OPTIONAL — accessor.bufferView can legitimately be -1 when the accessor is sparse-only
    // (base implicitly all-zero), which a plain byteOffset/byteLength window can't represent.
    static bool materializeAccessorData(const tinygltf::Model &gModel,
                                        const tinygltf::Accessor &accessor,
                                        GLTFType gType,
                                        GLTFTypeComponent gTypeComponent,
                                        std::vector<unsigned char> &outputData);

    // Processing of Animation Data
    static bool processAnimations(const tinygltf::Model &gModel);

    // KHR_animation_pointer: rewrite pointers at a node's transform or weights into
    // ordinary channels (before the model is shared), read the remaining ones, and
    // once the nodes and materials exist, attach one animation per glTF animation.
    static void normalizeAnimationPointers(tinygltf::Model &gModel);
    static bool isPointerChannel(const tinygltf::AnimationChannel &channel);
    static void processPointerChannels(const tinygltf::Model &gModel);
    static void attachPointerAnimations(const tinygltf::Model &gModel, std::shared_ptr<VRONode> host);
    static bool processKeyFrameAnimations(const tinygltf::Model &gModel,
                                         std::map<int, std::map<int, std::vector<int>>> &gltfAnimatedNodes);
    // Resample all of a skin's animation channels onto a single common time-grid and merge each
    // joint's per-property channels into one index-aligned VROKeyframeAnimation. Replaces the old
    // drop-mismatched-channels flatten (VIRO-5741) so mixed STEP/LINEAR, multi-time-grid glTF
    // animations (e.g. Blender exports) play fully instead of freezing.
    static void resampleSkeletalChannelsToCommonGrid(
            std::map<int, std::pair<int, std::vector<int>>> &skeletalAnimToNodeSkinPair,
            int skinIndex);
    static std::shared_ptr<VROKeyframeAnimation> convertChannelToKeyFrameAnimation(
                                                  const tinygltf::Model &gModel,
                                                  const tinygltf::Animation &anim,
                                                  int targetedChannel);
    static bool processRawChannelData(const tinygltf::Model &gModel,
                                      std::string channelProperty,
                                      int channelTarget,
                                      const tinygltf::AnimationSampler &gChannelSampler,
                                      std::vector<std::unique_ptr<VROKeyframeAnimationFrame>> &framesOut,
                                      float animDuration = 1.0f);
    // skeletalAnimToSkinToNodeMap: animIndex → vector of (skinIndex, animatedJointNodeIndices)
    static bool processSkeletalAnimation(const tinygltf::Model &gModel,
                                         std::map<int, std::vector<std::pair<int, std::vector<int>>>> &skeletalAnimToSkinToNodeMap);
    static bool processSkeletalTransformsForFrame(const tinygltf::Model &gModel,
                                                  int skin,
                                                  int animation,
                                                  int subAnimPropertyIndex,
                                                  int keyFrameIndex,
                                                  int currentJointIndex,
                                                  std::map<int, VROMatrix4f> &transforms);
    static bool processSkinner(const tinygltf::Model &gModel);
    static bool processSkinnerInverseBindData(const tinygltf::Model &gModel,
                                              const tinygltf::Skin &skin,
                                              std::vector<VROMatrix4f> &invBindTransformsOut);
    static std::map<int, std::shared_ptr<VROImage>> decodeImages(const tinygltf::Model &gModel);
    static void clearCachedData();
    static void injectBindPoseAnimations();

    /*
     As multiple mesh attributes may point to the same texture or data arrays when loading a
     GTLF model, we cache them here during loadGLTFFromResource(), and clear them out after.
     */
    static std::map<std::string, std::shared_ptr<VROVertexBuffer>> _dataCache;
    static std::map<std::string, std::shared_ptr<VROTexture>> _textureCache;

    /*
     The model's pictures by image index, decoded by decodeImages(). A picture that would not
     decode is null.
     */
    static std::map<int, std::shared_ptr<VROImage>> _imageCache;

    /*
     Cached maps of skinner indexes to skeletal data, including both joints and affected node
     indexes. Note that in gLTF, a node can only have one skeletal root joint. These caches
     are cleared out after the parsing of a single gLTF model.
     */
    static std::map<int, std::shared_ptr<VROSkeleton>> _skinIndexToSkeleton;
    static std::map<int, std::map<int,int>> _skinIndexToJointNodeIndex;
    static std::map<int, std::map<int,std::vector<int>>> _skinIndexToJointChildJoints;
    static std::map<int, std::shared_ptr<VROSkinner>> _skinMap;
    static std::map<int, int> _skinIndexToSkeletonRootJoint;

    /*
     Per-mesh bone attribute sources cached during processMesh so that processNode can wire them
     into the VROSkinner once both mesh geometry and skin data are available.
     Keyed by glTF mesh index.
     */
    static std::map<int, std::shared_ptr<VROGeometrySource>> _meshBoneIndices;
    static std::map<int, std::shared_ptr<VROGeometrySource>> _meshBoneWeights;

    /*
     Maps each glTF node index to its parent node index. Needed to walk up the scene graph
     for multi-skin models where a skin's root joint has non-joint ancestors (e.g. a visor
     skin whose root is the Neck joint, whose ancestors Hips/Spine are only in the body skin).
     Populated in processSkinner(), cleared in clearCachedData().
     */
    static std::map<int, int> _nodeParentMap;

    /*
     Maps each skin index to the set of node indices that are ancestors of that skin's mesh
     node (the glTF node that has gNode.skin == skinIndex). These ancestors are already applied
     by Viro's renderer as the mesh node's modelMatrix, so the ancestor walk in
     processSkeletalTransformsForFrame must stop before including them to avoid double-applying
     transforms (e.g. Character's scale=0.01 being applied twice → model becomes invisible).
     Populated in processSkinner(), cleared in clearCachedData().
     */
    static std::map<int, std::set<int>> _skinMeshAncestors;

    /*
     Cached maps of nodeIndexes to it's corresponding animations. These caches are cleared
     out after the parsing of a single gLTF model. Note that _nodeKeyFrameAnims is of the form:
     <nodeIndex , <animationIndex, VROKeyframeAnimation>>> _nodeKeyframeAnims.
     */
    static std::map<int, std::map<int, std::vector<std::shared_ptr<VROKeyframeAnimation>>>> _nodeKeyFrameAnims;
    static std::map<int, std::vector<std::shared_ptr<VROSkeletalAnimation>>> _skinSkeletalAnims;

    /*
     Per-node VRONode references and bind-pose TRS, populated during processNode for any node
     that has keyframe animations. Used by injectBindPoseAnimations() to create single-frame
     bind-pose reset animations for animation names a node doesn't participate in.
     Without these, switching animations leaves non-driven nodes at the previous animation's
     final pose, causing visible mesh disassembly.
     */
    static std::map<int, std::shared_ptr<VRONode>> _nodeGLTFMap;
    static std::map<int, VROVector3f>   _nodeBindPos;
    static std::map<int, VROVector3f>   _nodeBindScale;
    static std::map<int, VROQuaternion> _nodeBindRot;

    /*
     Returns the local transform of the node index retried from the gltf model.
     */
    static VROMatrix4f getTransformOfNode(const tinygltf::Model &gModel, int nodeIndex);
};

#endif /* VROGLTFLoader_h */
