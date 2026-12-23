//
//  ViroSceneMesh.swift
//  ViroReact
//
//  Copyright © 2026 ReactVision. All rights reserved.
//
//  The room as ARKit reconstructs it, for co-location between platforms.
//
//  A Vision Pro cannot localise against a VPS map by image: visionOS gives apps
//  no camera frames without an enterprise entitlement. It can still join a
//  location by geometry: it sends the room's mesh to the VPS server, which
//  registers it against the location's own mesh and answers where this
//  session's world sits in the map (POST /vps/locations/{id}/register-geometry).
//  This class is the mesh half: it reads SceneReconstructionProvider's mesh
//  anchors and writes them out as RVWM v1, the format virocore's world-mesh
//  snapshot uses on phones, in this session's world (metres, Y up).
//
//  Scene reconstruction is started on demand, from JS, and only then: it costs
//  power and is needed only while joining. It runs on the renderer's own
//  ARKitSession, since a second session is refused while one is live, in a
//  run() call of its own so a failure here can never stop world tracking.
//  Its authorisation is world sensing, which world tracking already holds.
//

import ARKit
import Foundation
import ViroReact

@available(visionOS 2.0, *)
@objc(ViroSceneMesh)
public final class ViroSceneMesh: NSObject {

    @objc public static var isSupported: Bool {
        SceneReconstructionProvider.isSupported
    }

    private let lock = NSLock()
    private var anchors: [UUID: MeshAnchor] = [:]
    private var provider: SceneReconstructionProvider?
    private var updatesTask: Task<Void, Never>?
    private weak var session: ARKitSession?

    /// Publishes the start and snapshot handlers. Call once the renderer's
    /// session is running; nothing is started until JS asks.
    public func attach(session: ARKitSession) {
        self.session = session
        let bridge = VROSceneMeshBridge.shared
        bridge.supported = ViroSceneMesh.isSupported
        bridge.startHandler = { [weak self] done in
            guard let self else { done("The immersive space has closed"); return }
            Task { done(await self.start()) }
        }
        bridge.snapshotHandler = { [weak self] in self?.snapshotRVWM() }
    }

    /// Starts reconstruction; nil on success (or when already running), else why not.
    private func start() async -> String? {
        guard ViroSceneMesh.isSupported else { return "This device does not reconstruct scenes" }
        guard let session else { return "No ARKit session is running" }
        if provider != nil { return nil }
        let p = SceneReconstructionProvider(modes: [])
        do {
            try await session.run([p])
        } catch {
            NSLog("[Viro] scene reconstruction failed to start: %@", error.localizedDescription)
            return "Scene reconstruction could not start: \(error.localizedDescription)"
        }
        provider = p
        VROSceneMeshBridge.shared.running = true
        updatesTask = Task { [weak self] in
            for await update in p.anchorUpdates {
                guard let self else { return }
                self.apply(update)
            }
        }
        return nil
    }

    public func stop() {
        updatesTask?.cancel()
        updatesTask = nil
        provider = nil
        lock.lock()
        anchors.removeAll()
        lock.unlock()
        VROSceneMeshBridge.shared.reset()
    }

    private func apply(_ update: AnchorUpdate<MeshAnchor>) {
        lock.lock()
        switch update.event {
        case .added, .updated:
            anchors[update.anchor.id] = update.anchor
        case .removed:
            anchors.removeValue(forKey: update.anchor.id)
        @unknown default:
            break
        }
        let count = anchors.count
        let triangles = anchors.values.reduce(0) { $0 + $1.geometry.faces.count }
        lock.unlock()
        let bridge = VROSceneMeshBridge.shared
        bridge.anchorCount = count
        bridge.triangleCount = triangles
    }

    /// Every mesh anchor in this session's world, as RVWM v1; nil when there are none.
    ///
    /// RVWM: "RVWM", u8 version 1, u32 vertex count, u32 triangle count, the
    /// positions (f32 x3), a confidence per vertex (f32, all 1 here) and the
    /// indices (i32 x3), little-endian. visionOS and every Apple device are
    /// little-endian, so the values are written as they are in memory.
    public func snapshotRVWM() -> Data? {
        lock.lock()
        let held = Array(anchors.values)
        lock.unlock()

        var positions: [Float] = []
        var indices: [Int32] = []
        for anchor in held {
            let g = anchor.geometry
            let source = g.vertices
            let faces = g.faces
            guard source.format == .float3, faces.primitive == .triangle,
                  faces.bytesPerIndex == 4 || faces.bytesPerIndex == 2 else { continue }
            let base = Int32(positions.count / 3)
            let m = anchor.originFromAnchorTransform
            let vptr = source.buffer.contents().advanced(by: source.offset)
            for i in 0..<source.count {
                let v = vptr.advanced(by: i * source.stride).assumingMemoryBound(to: Float.self)
                let w = m * SIMD4<Float>(v[0], v[1], v[2], 1)
                positions.append(contentsOf: [w.x, w.y, w.z])
            }
            let iptr = faces.buffer.contents()
            let n = faces.count * 3
            for i in 0..<n {
                let index: Int32 = faces.bytesPerIndex == 4
                    ? Int32(iptr.advanced(by: i * 4).assumingMemoryBound(to: UInt32.self).pointee)
                    : Int32(iptr.advanced(by: i * 2).assumingMemoryBound(to: UInt16.self).pointee)
                indices.append(base + index)
            }
        }
        let nv = positions.count / 3
        let nf = indices.count / 3
        guard nv > 0, nf > 0 else { return nil }

        var out = Data(capacity: 13 + nv * 16 + nf * 12)
        out.append(contentsOf: Array("RVWM".utf8))
        out.append(1)
        withUnsafeBytes(of: UInt32(nv).littleEndian) { out.append(contentsOf: $0) }
        withUnsafeBytes(of: UInt32(nf).littleEndian) { out.append(contentsOf: $0) }
        positions.withUnsafeBytes { out.append(contentsOf: $0) }
        let confidences = [Float](repeating: 1, count: nv)
        confidences.withUnsafeBytes { out.append(contentsOf: $0) }
        indices.withUnsafeBytes { out.append(contentsOf: $0) }
        return out
    }
}
