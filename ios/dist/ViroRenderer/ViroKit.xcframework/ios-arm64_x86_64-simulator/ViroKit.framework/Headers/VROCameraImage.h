//
//  VROCameraImage.h
//  ViroKit
//
//  Copyright © 2026 ReactVision. All rights reserved.
//

#ifndef VROCameraImage_h
#define VROCameraImage_h

#include <algorithm>
#include <cstdint>
#include <vector>
#include "VROMatrix4f.h"

/*
 A copy of an AR camera image: a luma plane and two smaller chroma planes, each
 tightly packed, in full-range BT.601, which is what ARKit and ARCore give.
 */
struct VROCameraImageYUV {
    int width = 0, height = 0;
    int chromaWidth = 0, chromaHeight = 0;
    std::vector<uint8_t> y, u, v;

    /*
     Copies a w x h plane whose samples are pixelStride bytes apart.
     */
    static void copyPlane(const uint8_t *src, int w, int h, int rowStride, int pixelStride,
                          std::vector<uint8_t> &out) {
        out.resize((size_t) w * h);
        for (int row = 0; row < h; ++row) {
            const uint8_t *s = src + (size_t) row * rowStride;
            uint8_t *d = out.data() + (size_t) row * w;
            if (pixelStride == 1) {
                std::copy(s, s + w, d);
            } else {
                for (int x = 0; x < w; ++x) {
                    d[x] = s[(size_t) x * pixelStride];
                }
            }
        }
    }

    /*
     The image as dw x dh opaque RGBA, averaging the pixels each one covers.
     */
    std::vector<uint8_t> toRGBA(int dw, int dh) const {
        std::vector<uint8_t> out((size_t) dw * dh * 4);
        for (int row = 0; row < dh; ++row) {
            for (int col = 0; col < dw; ++col) {
                int luma = average(y, width, height, col, row, dw, dh);
                int cb = average(u, chromaWidth, chromaHeight, col, row, dw, dh) - 128;
                int cr = average(v, chromaWidth, chromaHeight, col, row, dw, dh) - 128;
                uint8_t *p = out.data() + ((size_t) row * dw + col) * 4;
                p[0] = clamp(luma + (91881 * cr + 32768) / 65536);
                p[1] = clamp(luma - (22554 * cb + 46802 * cr + 32768) / 65536);
                p[2] = clamp(luma + (116130 * cb + 32768) / 65536);
                p[3] = 255;
            }
        }
        return out;
    }

private:
    static uint8_t clamp(int v) {
        return (uint8_t) std::max(0, std::min(255, v));
    }

    // The mean of the samples of a w x h plane that pixel (col, row) of a dw x dh one covers.
    static int average(const std::vector<uint8_t> &plane, int w, int h, int col, int row, int dw, int dh) {
        int x0 = (int) ((int64_t) col * w / dw), x1 = std::max(x0 + 1, (int) ((int64_t) (col + 1) * w / dw));
        int y0 = (int) ((int64_t) row * h / dh), y1 = std::max(y0 + 1, (int) ((int64_t) (row + 1) * h / dh));
        uint32_t sum = 0;
        for (int yy = y0; yy < y1; ++yy) {
            const uint8_t *r = plane.data() + (size_t) yy * w;
            for (int xx = x0; xx < x1; ++xx) {
                sum += r[xx];
            }
        }
        uint32_t n = (uint32_t) ((x1 - x0) * (y1 - y0));
        return (int) ((sum + n / 2) / n);
    }
};

/*
 One AR camera image with where it was taken from; see VROARScene::captureCameraFrame().
 */
struct VROCameraFrame {
    std::vector<uint8_t> rgba;
    int width = 0, height = 0;
    float fx = 0, fy = 0, cx = 0, cy = 0;
    VROMatrix4f worldFromCamera;
    double timestamp = 0;
    int displayRotation = 0; // see VROARFrame::getCameraImageRotation()
};

#endif /* VROCameraImage_h */
