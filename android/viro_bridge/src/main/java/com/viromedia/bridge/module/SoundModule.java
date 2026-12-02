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

package com.viromedia.bridge.module;

import android.net.Uri;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.module.annotations.ReactModule;
import com.viro.core.SoundData;
import com.viromedia.bridge.utility.Helper;
import com.viro.core.Vector;
import com.viro.core.ViroContext;
import com.viromedia.bridge.utility.ViroLog;

import java.lang.ref.WeakReference;
import java.util.HashMap;

@ReactModule(name = "VRTSoundModule")
public class SoundModule extends ReactContextBaseJavaModule {

    private static final String TAG = ViroLog.getTag(SoundModule.class);

    private final HashMap<String, SoundData> mSoundDataMap = new HashMap<>();

    public SoundModule(ReactApplicationContext context) {
        super(context);
    }

    @Override
    public String getName() {
        return "VRTSoundModule";
    }

    // https://stackoverflow.com/a/44879687
    @Override
    public boolean canOverrideExistingModule() {
        return true;
    }

    /**
     * This function takes a map of keys to sounds and creates SoundData objects
     * to prefetch the data before storing them in a local map. A path is a URL, or
     * the resource name a bundled sound has in a release build.
     *
     * @param soundMap a map of String keys to String url's.
     */
    @ReactMethod
    public void preloadSounds(final ReadableMap soundMap, final Promise onSoundPreloadedCallback) {
        ReadableMapKeySetIterator iter = soundMap.keySetIterator();
        while(iter.hasNextKey()) {
            final String key = iter.nextKey();
            ReadableType keyType = soundMap.getType(key);
            String path;
            if (keyType == ReadableType.String){
                path = soundMap.getString(key);
            } else if (keyType == ReadableType.Map && soundMap.getMap(key).hasKey("uri")){
                path = soundMap.getMap(key).getString("uri");
            } else {
                throw new IllegalArgumentException("Invalid preloaded sound path received.");
            }

            // If a promise is provided, create SoundDataInitCallback to notify
            // the javascript layer of when the data has completed preloading.
            SoundData.SoundDataInitializeCallback callback = null;
            if (onSoundPreloadedCallback != null) {
                callback = new SoundData.SoundDataInitializeCallback() {
                    @Override
                    public void onDataIsReady() {
                        WritableMap returnMap = Arguments.createMap();
                        returnMap.putString("key", key);
                        returnMap.putBoolean("result",true);
                        returnMap.putString("msg","");
                        onSoundPreloadedCallback.resolve(returnMap);
                    }

                    @Override
                    public void onDataError(String errorMsg) {
                        WritableMap returnMap = Arguments.createMap();
                        returnMap.putString("key", key);
                        returnMap.putBoolean("result",false);
                        returnMap.putString("msg", errorMsg);
                        onSoundPreloadedCallback.resolve(returnMap);
                    }
                };
            }
            mSoundDataMap.put(key, new SoundData(resolvePath(path), callback));
        }
    }

    /**
     * In a release build a bundled sound is a resource name with no scheme, such as
     * "assets_audio_start". The renderer takes whatever it is given as a URL, except
     * that it reads "res:/<id>" from the app's resources, so the name is resolved to
     * that form here, as VRTBaseSound does for a ViroSound's own source. Handed over
     * as it came, the name was downloaded as a URL and every preload failed.
     */
    private String resolvePath(String path) {
        Uri uri = Helper.parseUri(path, getReactApplicationContext());
        if (uri == null || Uri.EMPTY.equals(uri)) {
            // Not a resource of this app: leave it for the renderer to report.
            return path;
        }
        return uri.toString();
    }

    @ReactMethod
    public void unloadSounds(ReadableArray soundArray) {
        for (int i = 0; i < soundArray.size(); i++) {
            String keyToRemove = soundArray.getString(i);
            SoundData dataToRemove = mSoundDataMap.get(keyToRemove);
            if (dataToRemove != null) {
                dataToRemove.destroy();
                mSoundDataMap.remove(keyToRemove);
            }
        }
    }

    /**
     * The ViroContext whose audio plays one-shots: that of the scene mounted most
     * recently. Held weakly, so a renderer that is gone is not kept alive.
     */
    private static volatile WeakReference<ViroContext> sActiveViroContext = new WeakReference<>(null);

    /** Called by a scene when it is given its ViroContext. */
    public static void setActiveViroContext(ViroContext context) {
        if (context != null) {
            sActiveViroContext = new WeakReference<>(context);
        }
    }

    /**
     * Plays a preloaded clip once, with no component and nothing to dispose. Resolves
     * true when the clip was handed to the audio engine, false with a logged reason
     * when it could not be: the name was not preloaded, or no scene is mounted.
     *
     * Runs on the native modules thread and returns at once: the renderer does the
     * rest on a background thread. Nothing here touches the main thread.
     *
     * @param name     A key given to preloadSounds.
     * @param position World position [x, y, z], or null to play it head-locked.
     * @param options  volume (0 to 1, default 1) and, for a positioned clip,
     *                 rolloffModel ("none", "linear" or "logarithmic"; default "none"),
     *                 minDistance (default 0) and maxDistance (default 10).
     */
    @ReactMethod
    public void playOneShot(String name, ReadableArray position, ReadableMap options, Promise promise) {
        try {
            SoundData data = name == null ? null : mSoundDataMap.get(name);
            if (data == null) {
                ViroLog.warn(TAG, "playOneShot: no sound named [" + name + "] has been preloaded");
                promise.resolve(false);
                return;
            }
            ViroContext context = sActiveViroContext.get();
            if (context == null) {
                ViroLog.warn(TAG, "playOneShot: no scene is mounted to play [" + name + "] through");
                promise.resolve(false);
                return;
            }
            Vector where = null;
            if (position != null && position.size() >= 3) {
                where = new Vector((float) position.getDouble(0), (float) position.getDouble(1),
                        (float) position.getDouble(2));
            }
            float volume = number(options, "volume", 1f);
            float minDistance = number(options, "minDistance", 0f);
            float maxDistance = number(options, "maxDistance", 10f);
            int rolloff = SoundData.ROLLOFF_NONE;
            if (options != null && options.hasKey("rolloffModel")
                    && options.getType("rolloffModel") == ReadableType.String) {
                String model = options.getString("rolloffModel");
                if ("linear".equalsIgnoreCase(model)) {
                    rolloff = SoundData.ROLLOFF_LINEAR;
                } else if ("logarithmic".equalsIgnoreCase(model)) {
                    rolloff = SoundData.ROLLOFF_LOGARITHMIC;
                }
            }
            promise.resolve(data.playOneShot(context, where, volume, rolloff, minDistance, maxDistance));
        } catch (RuntimeException e) {
            ViroLog.warn(TAG, "playOneShot failed for [" + name + "]: " + e.getMessage());
            promise.resolve(false);
        }
    }

    private static float number(ReadableMap map, String key, float fallback) {
        if (map != null && map.hasKey(key) && map.getType(key) == ReadableType.Number) {
            return (float) map.getDouble(key);
        }
        return fallback;
    }

    public SoundData getSoundData(String name) {
        return mSoundDataMap.get(name);
    }
}
