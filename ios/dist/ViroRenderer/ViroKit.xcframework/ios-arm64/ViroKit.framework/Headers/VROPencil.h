//
//  VROPencil.h
//  ViroRenderer
//
//  Copyright © 2017 Viro Media. All rights reserved.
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

#ifndef VROPencil_h
#define VROPencil_h

#include <map>
#include <memory>
#include <vector>
#include "VROSortKey.h"
#include "VROVector3f.h"

class VRONode;
class VRORenderContext;
class VRODriver;
class VROVector4f;
class VROMaterial;
class VROPolyline;
struct VROPolylineSegments;

/*
 Stored in VRORenderContext, VROPencil is used to draw a list of VROPolylines
 in a separate render pass, after having rendered the scene, mainly for drawing
 debug information.
 */
class VROPencil {
public:
    VROPencil() {
        _brushThickness = 0.05f;
    }
    virtual ~VROPencil();

    /*
     Adds a line to be drawn starting and ending at the provided world coordinates.
     */
    void draw(VROVector3f from, VROVector3f to);

    /*
     Adds a set of lines that does not change. Like a single line it has to be added every
     frame, but it stays on the GPU for as long as it is, which is what makes thousands of
     lines affordable.
     */
    void draw(std::shared_ptr<const VROPolylineSegments> lines);

    /*
     Renders the geometry of all lines added with VROPencil.draw(), called in VRORenderer.renderEye(),
     after the scene and reticle has been rendered.
     */
    void render(const VRORenderContext &context, std::shared_ptr<VRODriver> &driver);

    /*
     Clears all added lines in preparation for the next render pass.
     */
    void clear();

    /*
     Sets the thickness of the polyline for this VROPencil during a debug draw.
     */
    void setBrushThickness(float thickness) {
        _brushThickness = thickness;
    }

    /*
     Sets the color (0 to 1 per channel) of everything drawn this frame. clear() puts it back to
     red, so what draws after without setting one keeps its own look.
     */
    void setBrushColor(VROVector3f color) {
        _brushColor = color;
    }

    /*
     When enabled, lines are depth-tested against the scene (occluded by closer surfaces).
     Default false to preserve the original overlay behavior.
     */
    void setDepthTestEnabled(bool enabled) {
        _depthTestEnabled = enabled;
    }

private:
    std::vector<VROVector3f> _points;
    std::vector<std::pair<int, int>> _segments;
    std::vector<std::shared_ptr<const VROPolylineSegments>> _lineSets;
    std::map<std::shared_ptr<const VROPolylineSegments>, std::shared_ptr<VROPolyline>> _lineSetPolylines;
    std::shared_ptr<VROMaterial> _material;
    float _brushThickness;
    VROVector3f _brushColor = { 1, 0, 0 };
    VROVector3f _materialColor = { 1, 0, 0 };
    bool _depthTestEnabled = false;
};

#endif
