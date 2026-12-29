//
//  VROTSDFVolume.h
//  ViroRenderer
//
//  Copyright © 2026 ReactVision. All rights reserved.
//

#ifndef VROTSDFVolume_h
#define VROTSDFVolume_h

#include <algorithm>
#include <cstdint>
#include <memory>
#include <map>
#include <tuple>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include "VROVector3f.h"

struct VROARDepthMap;

/*
 A sparse truncated signed distance field, for fusing depth frames into a surface that persists
 across them.

 ARKit's scene reconstruction does this on LiDAR devices and hands back ARMeshAnchors, which is why
 the world mesh accumulates there and nowhere else. ARCore has no equivalent — it gives a depth
 image per frame and nothing more — so on Android, and on iPhones without LiDAR, the fusion has to
 live here. Without it the mesh, and the VPS Lite snapshot taken from it, is whatever the camera
 last pointed at.

 Storage is a hash of 8³ blocks, so only the space near observed surfaces costs anything: a voxel
 is 8 bytes, a block 4 KB. Blocks past the budget are evicted least-recently-seen first.

 Averaging is the point, not just persistence. A single ARCore depth frame is noisy; a voxel that
 several frames agree on converges on the real surface, which matters most for monocular depth.
 */
class VROTSDFVolume {
public:
    /*
     voxelSize        edge of a voxel, in meters.
     truncation       how far from a surface a voxel still records a distance. Below about three
                      voxels the surface tears between frames; much above it, thin structure fills
                      in. Three voxels is the usual choice.
     maxBlocks        eviction threshold. 4 KB each, so 16384 blocks is 64 MB of voxels.
     */
    VROTSDFVolume(float voxelSize, float truncation, size_t maxBlocks);

    /*
     Fuses one frame. `points` are surface samples in world space and `cameraPosition` is where they
     were seen from, which is what gives each update its sign: a voxel between the camera and a
     sample is in front of the surface, one past it is behind.

     `confidences` weights each sample and may be empty, in which case every sample counts as 1.
     Call only while tracking is normal — integrating across a relocalisation smears the volume.
     */
    void integrate(const std::vector<VROVector3f> &points,
                   const std::vector<float> &confidences,
                   const VROVector3f &cameraPosition);

    /*
     Fuses one whole depth image, and clears what it sees through: a voxel in front of the measured
     surface is moved towards empty, so a person who walked past, or a depth estimate that later
     frames contradict, does not stay in the room.

     Every voxel near the surface looks up its own pixel, so the cost follows the surface seen, not
     the size of the image. The map needs intrinsics; without them nothing is fused.
     */
    void integrate(const VROARDepthMap &map, float maxDepth);

    /*
     Extracts the zero crossing as a triangle mesh in world space.

     Surface nets rather than marching cubes: one vertex per cell that straddles the surface, placed
     at the average of its edge crossings, then quads across each sign-changing edge. It needs no
     256-entry case table, which is a table that cannot be checked by reading it — one wrong row
     leaves holes that only show on a device.
     */
    void extractSurface(std::vector<VROVector3f> *outVertices,
                        std::vector<float> *outConfidences,
                        std::vector<int> *outIndices) const;

    /* Drops every block. For starting a new scan without carrying the old room into it. */
    void reset();

    bool isEmpty() const { return _blocks.empty(); }
    size_t getBlockCount() const { return _blocks.size(); }
    size_t getApproximateBytes() const { return _blocks.size() * getBytesPerBlock(); }

    /*
     What one block actually costs in memory: its voxels, its eviction timestamp, and the hash node
     and bucket slot that hold it. A caller turning a memory budget into a block count has to use
     this rather than multiplying out the voxels, or the budget is spent before it is reached —
     Block is padded past the voxel array and the map node is not free. Defined where Block is.
     */
    static size_t getBytesPerBlock();

    /* True when integrate() has changed anything since the last call to this. Lets a caller re-mesh
       only when there is something new to mesh. */
    bool consumeDirty() { bool d = _dirty; _dirty = false; return d; }

    /* Cells whose surface was recomputed by the last extractSurface(). Diagnostics: a walk that
       keeps re-meshing the whole room is a dirty-tracking bug, not a slow mesher. */
    size_t getLastRemeshedCellCount() const { return _lastRemeshedCells; }

    static constexpr int kBlockSize = 8;

private:
    struct Voxel {
        float sdf = 0.0f;
        float weight = 0.0f;
    };

    static constexpr int kBlockCells = kBlockSize * kBlockSize * kBlockSize;

    /*
     One surface vertex, cached per cell.

     Placing a vertex costs eight voxel lookups and up to twelve edge interpolations, and a walk
     changes a handful of blocks per frame while leaving the rest of the room alone. Re-deriving
     every cell each time was the bulk of a 41 ms extraction on a 4x5 m room; cells outside the
     blocks that moved are reused as they stand.
     */
    struct CellVertex {
        VROVector3f position;
        float confidence = 0.0f;
        int16_t cell = 0;                                   // voxelIndex() of the cell's minimum corner
        bool cornerInside = false;                          // of that corner
        bool crossesAxis[3] = { false, false, false };      // on the edges leaving that corner
    };

    /*
     The vertices of the cells whose minimum corner is in one block. Kept with the block rather than
     in one map of cells: joining them into triangles looks up millions of neighbours, nearly all of
     them in the same block.
     */
    struct Surface {
        std::vector<CellVertex> vertices;
        int16_t slots[kBlockCells];                         // a cell's place in vertices, or -1
        int firstVertex = 0;                                // set by each extraction

        Surface() { std::fill(slots, slots + kBlockCells, (int16_t) -1); }
        void set(const CellVertex &vertex);
        void remove(int cell);
    };

    struct Block {
        Voxel voxels[kBlockCells];
        uint64_t lastTouched = 0;
        std::unique_ptr<Surface> surface;                   // null until a cell has a vertex
    };

    /* Block coordinates packed into a key. 21 bits per axis is ±1 million blocks, far past any
       room, and keeps the hash a single integer. */
    static uint64_t blockKey(int bx, int by, int bz);
    static void unpackKey(uint64_t key, int *bx, int *by, int *bz);

    static int voxelIndex(int lx, int ly, int lz) { return (lz * kBlockSize + ly) * kBlockSize + lx; }

    /* The block to write into, created if need be and marked as changed this frame. */
    Block *touchBlock(uint64_t key);

    /* The camera of a depth image, with what a block needs to be projected into it. */
    struct DepthView;

    /* Fuses the image into one block. Returns whether any voxel changed. */
    bool integrateBlock(const DepthView &view, int bx, int by, int bz, Block *block);

    /* Drops the least recently touched blocks until the count is within budget. */
    void evictIfNeeded();

    /* Recomputes the cells that the given block can reach. */
    void remeshBlock(int bx, int by, int bz);

    std::unordered_set<uint64_t> _dirtyBlocks;
    mutable size_t _lastRemeshedCells = 0;

    float _voxelSize;
    float _truncation;
    size_t _maxBlocks;
    uint64_t _frameCounter = 0;
    bool _dirty = false;

    std::unordered_map<uint64_t, std::unique_ptr<Block>> _blocks;
};

#endif /* VROTSDFVolume_h */
