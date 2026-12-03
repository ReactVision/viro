//
//  VROSoundGVR.h
//  ViroRenderer
//
//  Created by Andy Chu on 1/26/17.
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

#ifndef VROSoundGVR_h
#define VROSoundGVR_h

#include <functional>
#include <memory>
#include <map>
#include "VROSound.h"
#include "VROSoundData.h"
#include "VROSoundDataDelegate.h"
#include "VROModelIOUtil.h"

namespace gvr {
    class AudioApi;
}

class VROSoundGVR : public VROSound, public VROSoundDataDelegate, public std::enable_shared_from_this<VROSoundGVR> {
    
public:

    /*
     Note: we should use the static factory create methods rather than the constructors, because
     they automatically call the init function (vs having to call it manually ourselves)
     */
    static std::shared_ptr<VROSoundGVR> create(std::string resource, VROResourceType resourceType,
                                               std::shared_ptr<gvr::AudioApi> gvrAudio,
                                               VROSoundType type);
    /*
     Play a clip once and forget it: no VROSoundGVR, no delegate, nothing to dispose.
     For cues an application fires often (hits, pops, footsteps), where an object and
     a file load per cue cost more than the cue.

     The data should be loaded already; a clip that is not ready is skipped with a
     warning. The clip is decoded into the audio engine the first time it is played
     and kept there, so later plays start from memory. Up to kMaxOneShotVoices plays
     of one clip sound at once; one more ends the oldest.

     Spatial plays at the given world position with the given rolloff; Normal plays
     head-locked and ignores both. Returns at once: the work is done on a background
     thread, so this is safe on the application's main thread. Returns false, and
     plays nothing, when the data is not loaded yet.
     */
    static bool playOneShot(std::shared_ptr<VROSoundData> data,
                            std::shared_ptr<gvr::AudioApi> gvrAudio,
                            VROSoundType type,
                            VROVector3f position,
                            float volume,
                            VROSoundRolloffModel rolloffModel,
                            float minDistance,
                            float maxDistance);
    static const int kMaxOneShotVoices = 8;
    /*
     True when one-shots have decoded this file into the given engine. A sound
     object playing the same file leaves it loaded when it is destroyed.
     */
    static bool isOneShotClip(std::shared_ptr<gvr::AudioApi> gvrAudio, const std::string &path);

    static std::shared_ptr<VROSoundGVR> create(std::shared_ptr<VROSoundData> data,
                                               std::shared_ptr<gvr::AudioApi> gvrAudio,
                                               VROSoundType type);

    VROSoundGVR(std::string resource, VROResourceType resourceType, std::shared_ptr<gvr::AudioApi> gvrAudio,
                VROSoundType type);
    VROSoundGVR(std::shared_ptr<VROSoundData> data, std::shared_ptr<gvr::AudioApi> gvrAudio,
                VROSoundType type);
    
    virtual ~VROSoundGVR();
    
    virtual void play();
    virtual void pause();
    virtual void setVolume(float volume);
    virtual void setMuted(bool muted);
    virtual void setLoop(bool loop);
    virtual void seekToTime(float seconds);
    virtual void setDelegate(std::shared_ptr<VROSoundDelegateInternal> delegate);
    
    // Used by SoundField
    virtual void setRotation(VROQuaternion rotation);
    
    // Used by SpatialSound
    virtual void setPosition(VROVector3f position);
    virtual VROVector3f getPosition();
    virtual void setTransformedPosition(VROVector3f transformedPosition);
    virtual void setDistanceRolloffModel(VROSoundRolloffModel model, float minDistance, float maxDistance);

    #pragma mark VROSoundDataDelegate Implementation

    void dataIsReady();
    void dataError(std::string error);

private:
    
    /*
     Private methods
     */
    void setup();
    void setProperties();

    /*
     Private fields
     */
    bool _ready = false;
    bool _paused = false;
    std::shared_ptr<VROSoundData> _data;
    std::weak_ptr<gvr::AudioApi> _gvrAudio;
    
    int32_t _audioId = -1; // (type is gvr::AudioSourceId)
    int _gvrRolloffType; // type is gvr_audio_distance_rolloff_type
};

#endif /* VROSoundGVR_h */
