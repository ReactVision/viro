//
//  VROARCaptureConditions.h
//  ViroRenderer
//
//  Copyright © 2026 ReactVision. All rights reserved.
//

#ifndef VROARCaptureConditions_h
#define VROARCaptureConditions_h

#include <cmath>
#include "VROMatrix4f.h"

/*
 How good the camera's conditions are for a scan, read every frame: how long the
 sensor exposes, the light, whether tracking is normal, and how much motion blur
 the current turning speed gives at that exposure. Apps use it to warn the user
 ("too dark", "move slower") while recording; ViroScan reads the same values from
 session.jsonl.

 Values below zero are unknown on this device or platform.
 */
struct VROARCaptureConditions {
    bool valid = false;               // False until a frame has been seen
    double exposureSeconds = -1;      // Sensor exposure of the last frame
    double iso = -1;                  // Sensor sensitivity (ISO), where the platform gives it
    double lightIntensity = -1;       // Ambient light estimate; see lightInLumens
    bool lightInLumens = false;       // True: ARKit's ambientIntensity (~1000 well lit).
                                      // False: ARCore's pixel intensity (0..1, ~0.5 well lit).
    bool trackingNormal = true;
    double angularSpeedDegPerSec = 0; // Camera turning speed, smoothed over ~0.3 s
    double predictedBlurPx = -1;      // Motion blur from turning, in pixels of a 1440 px wide photo
    bool dark = false;                // Exposure or light says the scene is dark
};

/*
 Builds VROARCaptureConditions from per-frame values. Shared by the iOS and ARCore
 sessions so both apply the same thresholds.
 */
class VROARCaptureMonitor {
public:
    /*
     Photos ViroScan exports are this wide; blur is reported at this width so one
     threshold fits every camera resolution.
     */
    static constexpr double kReferenceWidth = 1440.0;

    /*
     Exposure at or above this is treated as dark: phones expose up to the frame
     duration (1/30 s at 30 fps) only when the light is low. Heuristic, to be tuned
     with recordings at measured light levels.
     */
    static constexpr double kDarkExposureSeconds = 1.0 / 45.0;
    static constexpr double kDarkLumens = 300.0;
    static constexpr double kDarkPixelIntensity = 0.2;

    /*
     Feed one frame. rotation is the camera's world rotation, fx the focal length in
     pixels for an image imageWidth pixels wide. Any value below zero is unknown.
     */
    void update(double timestampSeconds, const VROMatrix4f &rotation, double fx, double imageWidth,
                double exposureSeconds, double iso, double lightIntensity, bool lightInLumens,
                bool trackingNormal) {
        if (_hasLast && timestampSeconds > _lastTimestamp) {
            double dt = timestampSeconds - _lastTimestamp;
            // Angle between the two rotations, from the trace of R_last^T R
            double trace = 0;
            for (int i = 0; i < 3; i++) {
                for (int j = 0; j < 3; j++) {
                    trace += _lastRotation[i * 4 + j] * rotation[i * 4 + j];
                }
            }
            double c = std::fmax(-1.0, std::fmin(1.0, (trace - 1.0) / 2.0));
            double speed = std::acos(c) * 180.0 / M_PI / dt;
            // Exponential smoothing with a ~0.3 s time constant
            double a = 1.0 - std::exp(-dt / 0.3);
            _speed += a * (speed - _speed);
        }
        _lastRotation = rotation;
        _lastTimestamp = timestampSeconds;
        _hasLast = true;

        VROARCaptureConditions c;
        c.valid = true;
        c.exposureSeconds = exposureSeconds;
        c.iso = iso;
        c.lightIntensity = lightIntensity;
        c.lightInLumens = lightInLumens;
        c.trackingNormal = trackingNormal;
        c.angularSpeedDegPerSec = _speed;
        if (exposureSeconds > 0 && fx > 0 && imageWidth > 0) {
            c.predictedBlurPx = fx * (kReferenceWidth / imageWidth) * (_speed * M_PI / 180.0) * exposureSeconds;
        }
        bool darkByExposure = exposureSeconds >= kDarkExposureSeconds;
        bool darkByLight = lightIntensity >= 0 &&
            (lightInLumens ? lightIntensity < kDarkLumens : lightIntensity < kDarkPixelIntensity);
        c.dark = darkByExposure || darkByLight;
        _conditions = c;
    }

    const VROARCaptureConditions &getConditions() const {
        return _conditions;
    }

private:
    VROMatrix4f _lastRotation;
    double _lastTimestamp = 0;
    bool _hasLast = false;
    double _speed = 0;
    VROARCaptureConditions _conditions;
};

#endif /* VROARCaptureConditions_h */
