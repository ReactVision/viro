//
//  VROMeshSimplifier.h
//  ViroRenderer
//
//  Copyright © 2026 ReactVision. All rights reserved.
//

#ifndef VROMeshSimplifier_h
#define VROMeshSimplifier_h

#include <memory>
#include "VROARDepthMesh.h"

/**
 * Returns the mesh with fewer triangles, most of all in its flat areas. Every vertex of the input stays
 * within maxError (metres) of the surface returned, and every vertex on an open border within maxError
 * of the new border; between vertices it can be a little more. The vertices returned are vertices of
 * the input, unmoved.
 */
std::shared_ptr<VROARDepthMesh> simplifyMesh(const VROARDepthMesh &mesh, float maxError);

#endif /* VROMeshSimplifier_h */
