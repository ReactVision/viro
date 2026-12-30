//
//  VROARCamera.h
//  ViroKit
//
//  Created by Raj Advani on 6/6/17.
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

#ifndef VROARCamera_h
#define VROARCamera_h

#include <stdio.h>
#include "VROMatrix4f.h"
#include "VROVector3f.h"

class VROViewport;
class VROFieldOfView;

enum class VROARTrackingState {
    Unavailable = 1,
    Limited = 2,
    Normal = 3
};

/*
 Provides reasons for why we are in Limited tracking state.
 */
enum class VROARTrackingStateReason {
    None = 1,
    ExcessiveMotion = 2,
    InsufficientFeatures = 3,
    InsufficientLight = 4,
};

/*
 Contains information about the current camera position and imaging
 characteristics. Updated periodically by the VROARSession.
 */
class VROARCamera {
public:
    
    VROARCamera() {}
    virtual ~VROARCamera() {}
    
    /*
     Get the quality of the tracking. If we are in limited tracking state,
     getLimitedTrackingStateReason() will return the reason for this state.
     */
    virtual VROARTrackingState getTrackingState() const = 0;
    virtual VROARTrackingStateReason getLimitedTrackingStateReason() const = 0;

    /*
     Get the position and rotation of the user in world space. These values
     are derived from the AR camera's extrinsic matrix, acquired via visual and
     inertial algorithms. They can be used to construct the view matrix for the
     renderer.
     */
    virtual VROMatrix4f getRotation() const = 0;
    virtual VROVector3f getPosition() const = 0;

    /*
     The camera's pose in world space (GL camera axes) for the camera image as
     the sensor delivers it, not rotated to the display: what a pose solved
     from that image, such as a VPS server fix, must be paired with. On a
     portrait phone getRotation() is rolled 90 degrees from it. The default is
     getRotation() and getPosition(), for platforms where the two agree.
     */
    virtual VROMatrix4f getImageTransform() const {
        VROMatrix4f t = getRotation();
        VROVector3f p = getPosition();
        t[12] = p.x;
        t[13] = p.y;
        t[14] = p.z;
        return t;
    }
    
    /*
     Get the projection matrix needed to render a 3D scene to match the image
     captured by this AR camera. The returned matrix is a concatenation of the
     AR camera's intrinsic matrix (3D space --> 2D space) and the renderer's
     orthographic projection matrix (2D space --> normalized device space).
     This function should also output the field of view in the provided output
     variable.
     */
    virtual VROMatrix4f getProjection(VROViewport viewport, float near, float far, VROFieldOfView *outFOV) = 0;
    
    /*
     Get the image size (width, height) for the camera. Stored in the
     vector's x and y components.
     */
    virtual VROVector3f getImageSize() = 0;

    /*
     Pinhole intrinsics of the camera image itself, in pixels of that image.
     False when the platform cannot supply them, which is the default.

     Not derivable from getProjection() everywhere: ARKit builds its matrix for
     the viewport it is handed, but ARCore answers for the display geometry set
     on the session and ignores the viewport, so on Android a projection read
     against the camera image describes the screen's aspect instead. Anything
     doing photogrammetry on the camera image wants these numbers, not that
     matrix.
     */
    virtual bool getImageIntrinsics(float *outFx, float *outFy,
                                    float *outCx, float *outCy) { return false; }

    /*
     Size in pixels of the image getImageIntrinsics() describes. Not always
     getImageSize(), which on ARCore is the image turned to the display and
     cropped to the viewport.
     */
    virtual VROVector3f getIntrinsicsImageSize() { return getImageSize(); }

    /*
     How much the picture is enlarged around the center of the screen; see
     VROARSession::setCameraZoom(). getProjection() includes it, the image's
     intrinsics do not.
     */
    void setZoom(float zoom) { _zoom = zoom; }

protected:

    float _zoom = 1;

    /*
     Enlarges what a projection draws around the center of the viewport.
     */
    void applyZoom(VROMatrix4f &projection) const {
        for (int col = 0; col < 4; ++col) {
            projection[col * 4] *= _zoom;
            projection[col * 4 + 1] *= _zoom;
        }
    }

};

#endif /* VROARCamera_h */
