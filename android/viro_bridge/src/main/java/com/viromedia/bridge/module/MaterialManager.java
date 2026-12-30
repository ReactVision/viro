//  Copyright © 2016 Viro Media. All rights reserved.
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


import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.util.Log;

import com.facebook.react.bridge.Dynamic;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.module.annotations.ReactModule;
import com.viro.core.VideoTexture;
import com.viro.core.internal.Image;
import com.viro.core.Material;
import com.viro.core.Texture;
import com.viromedia.bridge.component.VRTMaterialVideo;
import com.viromedia.bridge.utility.Helper;
import com.viromedia.bridge.utility.ImageDownloader;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@ReactModule(name = "VRTMaterialManager")
public class MaterialManager extends ReactContextBaseJavaModule {

    // TODO: figure out a good place to load the libraries.
    static {
        System.loadLibrary("viro_renderer");
    }

    // TODO: make the following non-static!
    /*
     The following two static Maps and the clearMaterials function are a result of VIRO-3474, which
     is caused by a React Native bug, if/when they fix it, we need to revert the maps back to instance
     variables.
     */
    // Props read this map on the UI thread while setJSMaterials writes it on the native modules
    // thread, so every access holds this module's lock.
    private static Map<String, MaterialWrapper> sMaterialsMap;
    private static Map<String, Image> sImageMap;
    private static Map<String, WeakReference<MaterialChangeListener>> sMaterialChangeListeners;
    public synchronized void clearMaterials() {
        sMaterialsMap = new HashMap<>();
        sImageMap = new HashMap<>();
        sMaterialChangeListeners = new HashMap<>();
    }

    private final ReactApplicationContext mContext;
    // Bumped when a navigator's renderer goes away. A wrapper built under an older value holds
    // textures from that renderer's GL context, and is rebuilt when it is next looked up.
    private int mRendererGeneration = 0;

    public MaterialManager(ReactApplicationContext reactContext) {
        super(reactContext);
        mContext = reactContext;
        sMaterialsMap = new HashMap<String, MaterialWrapper>();
        sImageMap = new HashMap<String, Image>();
        sMaterialChangeListeners = new HashMap<String, WeakReference<MaterialChangeListener>>();
    }

    // https://stackoverflow.com/a/44879687
    @Override
    public boolean canOverrideExistingModule() {
        return true;
    }

    @Override
    public String getName() {
        return "VRTMaterialManager";
    }

    public synchronized Material getMaterial(String name) {
        MaterialWrapper wrapper = getMaterialWrapper(name);
        return wrapper != null ? wrapper.getNativeMaterial() : null;
    }

    public synchronized MaterialWrapper getMaterialWrapper(String name) {
        MaterialWrapper wrapper = sMaterialsMap.get(name);
        if (wrapper != null && wrapper.mRendererGeneration != mRendererGeneration) {
            wrapper.recreate();
            wrapper.mRendererGeneration = mRendererGeneration;
        }
        return wrapper;
    }

    public synchronized boolean isVideoMaterial(String name) {
        if (sMaterialsMap.containsKey(name)) {
            if (sMaterialsMap.get(name).hasVideoTextures()) {
                return true;
            }
        }
        return false;
    }

    /**
     * Call this when a renderer is destroyed: every material is rebuilt on its next lookup.
     */
    public synchronized void shouldReload() {
        mRendererGeneration++;
    }

    public void setMaterialChangeListener(String name, MaterialChangeListener listener) {
        sMaterialChangeListeners.put(name, new WeakReference<MaterialChangeListener>(listener));
    }

    @ReactMethod
    public void setJSMaterials(ReadableMap newMaterials) {
        loadMaterials(newMaterials);
    }

    @ReactMethod
    public synchronized void deleteMaterials(ReadableArray materials) {
        for (int i = 0; i < materials.size(); i++) {
            String materialName = materials.getString(i);
            if (sMaterialsMap.containsKey(materialName)) {
                // we need to delete the native ref before we remove the material
                sMaterialsMap.get(materialName).getNativeMaterial().dispose();
                sMaterialsMap.remove(materialName);
            }
        }
    }

    @ReactMethod
    public void updateShaderUniform(String materialName, String uniformName, String uniformType, Dynamic value) {
        Material material = getMaterial(materialName);
        if (material == null) {
            Log.w("VRTMaterialManager", "Cannot update shader uniform: material '" + materialName + "' not found");
            return;
        }

        Object uniformValue = null;

        if ("float".equalsIgnoreCase(uniformType)) {
            float floatValue = (float) value.asDouble();
            material.setShaderUniform(uniformName, floatValue);
            uniformValue = floatValue;
        } else if ("vec2".equalsIgnoreCase(uniformType)) {
            ReadableArray arr = value.asArray();
            if (arr != null && arr.size() >= 2) {
                float x = (float) arr.getDouble(0);
                float y = (float) arr.getDouble(1);
                material.setShaderUniform(uniformName, x, y);
                uniformValue = new float[]{x, y};
            }
        } else if ("vec3".equalsIgnoreCase(uniformType)) {
            ReadableArray arr = value.asArray();
            if (arr != null && arr.size() >= 3) {
                float x = (float) arr.getDouble(0);
                float y = (float) arr.getDouble(1);
                float z = (float) arr.getDouble(2);
                material.setShaderUniform(uniformName, x, y, z);
                uniformValue = new float[]{x, y, z};
            }
        } else if ("vec4".equalsIgnoreCase(uniformType)) {
            ReadableArray arr = value.asArray();
            if (arr != null && arr.size() >= 4) {
                float x = (float) arr.getDouble(0);
                float y = (float) arr.getDouble(1);
                float z = (float) arr.getDouble(2);
                float w = (float) arr.getDouble(3);
                material.setShaderUniform(uniformName, x, y, z, w);
                uniformValue = new float[]{x, y, z, w};
            }
        } else if ("mat4".equalsIgnoreCase(uniformType)) {
            ReadableArray arr = value.asArray();
            if (arr != null && arr.size() >= 16) {
                float[] matrix = new float[16];
                for (int i = 0; i < 16; i++) {
                    matrix[i] = (float) arr.getDouble(i);
                }
                material.setShaderUniform(uniformName, matrix);
                uniformValue = matrix;
            }
        } else if ("sampler2D".equalsIgnoreCase(uniformType)) {
            String path = null;
            ReadableType valueType = value.getType();
            if (valueType == ReadableType.String) {
                path = value.asString();
            } else if (valueType == ReadableType.Map) {
                ReadableMap sourceMap = value.asMap();
                if (sourceMap.hasKey("source") && sourceMap.getType("source") == ReadableType.Map) {
                    path = sourceMap.getMap("source").getString("uri");
                } else if (sourceMap.hasKey("uri")) {
                    path = sourceMap.getString("uri");
                }
            }
            if (path != null) {
                Texture texture = loadTextureFromPath(path);
                if (texture != null) {
                    material.setShaderUniform(uniformName, texture);
                    uniformValue = texture;
                }
            }
        }

        if (uniformValue != null) {
            synchronized (this) {
                MaterialWrapper wrapper = sMaterialsMap.get(materialName);
                if (wrapper != null) {
                    wrapper.mUpdatedUniforms.put(uniformName, new Object[]{uniformType, uniformValue});
                }
            }
        }

        // Both steps read and rebuild node material state that the prop setters own, so they
        // run on the UI thread like the props do.
        final Object propagatedValue = uniformValue;
        UiThreadUtil.runOnUiThread(() -> {
            // Propagate uniform updates to:
            // 1. Shader override clones (for shaderOverrides on 3D models)
            // 2. All geometries using this material directly (for materials prop)
            if (propagatedValue != null) {
                com.viromedia.bridge.component.node.VRTNode.updateShaderOverrideUniform(
                    materialName, uniformName, uniformType, propagatedValue);
            }

            // Refresh all nodes using this material directly (materials={["name"]} prop)
            // This re-applies the material with updated uniforms to the geometry
            com.viromedia.bridge.component.node.VRTNode.refreshNodesUsingMaterial(
                materialName, uniformName, uniformType, propagatedValue);
        });
    }

    private void loadMaterials(ReadableMap newMaterials) {
        ReadableMapKeySetIterator iter = newMaterials.keySetIterator();
        while (iter.hasNextKey()) {
            String key = iter.nextKey();
            ReadableMap material = newMaterials.getMap(key);
            MaterialWrapper materialWrapper = createMaterial(key, material);
            synchronized (this) {
                materialWrapper.mRendererGeneration = mRendererGeneration;
                sMaterialsMap.put(key, materialWrapper);
            }
            // A node can mount before this method reaches its material; it takes the material now.
            UiThreadUtil.runOnUiThread(() ->
                    com.viromedia.bridge.component.node.VRTNode.onMaterialRegistered(key));
        }
    }

    private MaterialWrapper createMaterial(String materialName, ReadableMap materialMap) {
        return createMaterial(materialName, materialMap, null);
    }

    private MaterialWrapper createMaterial(String materialName, ReadableMap materialMap, VideoTexture videoTexture) {
        MaterialWrapper materialWrapper = new MaterialWrapper(materialName, materialMap);

        // These defaults match those in the JNI's Material.java
        Material.LightingModel lightingModel = Material.LightingModel.CONSTANT;
        int diffuseColor = Color.WHITE;
        int chromaKeyFilteringColor = Color.GREEN;
        boolean chromaFilteringEnabled = false;
        float chromaKeyFilteringThreshold = 0.1f;
        float chromaKeyFilteringSmoothing = 0.1f;
        Texture diffuseTexture = null;
        float diffuseIntensity = 1.0f;
        Texture specularTexture = null;
        float shininess = 2.0f;
        float fresnelExponent = 1.0f;
        Texture normalMap = null;
        Texture emissionTexture = null;
        Texture reflectiveTexture = null;
        Integer emissionColor = null;
        Material.CullMode cullMode = Material.CullMode.BACK;
        Material.TransparencyMode transparencyMode= Material.TransparencyMode.A_ONE;
        Material.BlendMode blendMode = Material.BlendMode.ALPHA;
        EnumSet<Material.ColorWriteMask> colorWriteMask = EnumSet.of(Material.ColorWriteMask.ALL);
        float bloomThreshold = -1.0f;
        float transparency = 1.0f;
        boolean writesToDepthBuffer = true;
        boolean readsFromDepthBuffer = true;
        boolean authoredDepthWrite = false;

        ReadableMapKeySetIterator iter = materialMap.keySetIterator();
        while(iter.hasNextKey()) {
            final String materialPropertyName = iter.nextKey();

            boolean isPbrProperty = false;
            for (PBRProperties property : PBRProperties.values()){
                if (property.key.equalsIgnoreCase(materialPropertyName)){
                    isPbrProperty = true;
                    break;
                }
            }
            if (isPbrProperty) {
                continue;
            }

            if (materialPropertyName.endsWith("texture") || materialPropertyName.endsWith("Texture")) {
                if (materialPropertyName.equalsIgnoreCase("reflectiveTexture")) {
                    reflectiveTexture = createTextureCubeMap(materialMap.getMap(materialPropertyName), Texture.Format.RGBA8);
                    continue;
                }

                String path = parseImagePath(materialMap, materialPropertyName);
                String type = parseAssetType(materialMap, materialPropertyName);
                Texture.Format format = parseImageFormat(materialMap, materialPropertyName);
                boolean mipmap = parseImageMipmap(materialMap, materialPropertyName);
                // Only a colour map is stored gamma encoded, and this loop can reach no
                // other one: VRTMaterialManager names the same key on iOS, and the ambient
                // occlusion map takes its own sRGB decision in parsePBRProperties. A
                // specular map read as sRGB here made the same PNG lighter than on iPhone.
                boolean sRGB = materialPropertyName.equalsIgnoreCase("diffuseTexture");

                Uri uri = Helper.parseUri(path, mContext);
                if (path != null) {
                    if (isVideoTexture(path, type)) {
                        // The renderer samples a video (an external OES texture) on the diffuse
                        // and emission slots only; the other slots abort on one.
                        if (materialPropertyName.equalsIgnoreCase("diffuseTexture")) {
                            diffuseTexture = videoTexture;
                        } else if (materialPropertyName.equalsIgnoreCase("emissionTexture")) {
                            emissionTexture = videoTexture;
                        } else {
                            Log.w("VRTMaterialManager", "A video plays on diffuseTexture or emissionTexture only on Android; ignored on " + materialPropertyName);
                            continue;
                        }
                        materialWrapper.addVideoTexturePath(materialPropertyName, uri);
                    } else {
                        if (sImageMap.get(materialPropertyName) != null) {
                            Texture texture = parseTexture(sImageMap.get(materialPropertyName), sRGB, mipmap,
                                    materialPropertyName, materialMap);
                            if (materialPropertyName.equalsIgnoreCase("diffuseTexture")) {
                                diffuseTexture = texture;
                            }
                            else if (materialPropertyName.equalsIgnoreCase("specularTexture")) {
                                specularTexture = texture;
                            }
                            else if (materialPropertyName.equalsIgnoreCase("normalTexture")) {
                                normalMap = texture;
                            }
                            else if (materialPropertyName.equalsIgnoreCase("emissionTexture")) {
                                emissionTexture = texture;
                            }
                            else {
                                throw new IllegalArgumentException("Invalid texture property received: " + materialPropertyName);
                            }
                        } else {
                            ImageDownloader downloader = new ImageDownloader(mContext);
                            downloader.setTextureFormat(format);

                            Bitmap imageBitmap = downloader.getImageSync(uri);
                            if (imageBitmap != null) {
                                Image nativeImage = new Image(imageBitmap, format);
                                Texture texture = parseTexture(nativeImage, sRGB, mipmap,
                                        materialPropertyName, materialMap);
                                if (materialPropertyName.equalsIgnoreCase("diffuseTexture")) {
                                    diffuseTexture = texture;
                                }
                                else if (materialPropertyName.equalsIgnoreCase("specularTexture")) {
                                    specularTexture = texture;
                                }
                                else if (materialPropertyName.equalsIgnoreCase("normalTexture")) {
                                    normalMap = texture;
                                }
                                else if (materialPropertyName.equalsIgnoreCase("emissionTexture")) {
                                    emissionTexture = texture;
                                }
                                else {
                                    throw new IllegalArgumentException("Invalid texture property received: " + materialPropertyName);
                                }
                            }
                        }
                    }
                }
            } else if (materialPropertyName.endsWith("color") || materialPropertyName.endsWith("Color")) {
                int color = materialMap.getInt(materialPropertyName);
                if (materialPropertyName.equalsIgnoreCase("diffuseColor")) {
                    diffuseColor = color;
                }
                else if(materialPropertyName.equalsIgnoreCase("chromaKeyFilteringColor")) {
                    chromaKeyFilteringColor = color;
                    chromaFilteringEnabled = true;
                }
                else if (materialPropertyName.equalsIgnoreCase("emissionColor")) {
                    emissionColor = color;
                }
                else {
                    throw new IllegalArgumentException("Invalid color property for material: " + materialPropertyName);
                }
            } else {
                if ("shininess".equalsIgnoreCase(materialPropertyName)) {
                    shininess = (float)materialMap.getDouble(materialPropertyName);
                } else if ("fresnelExponent".equalsIgnoreCase(materialPropertyName)) {
                    fresnelExponent = (float)materialMap.getDouble(materialPropertyName);
                } else if ("lightingModel".equalsIgnoreCase(materialPropertyName)) {
                    lightingModel = Material.LightingModel.valueFromString(materialMap.getString(materialPropertyName));
                } else if ("blendMode".equalsIgnoreCase(materialPropertyName)) {
                    blendMode = Material.BlendMode.valueFromString(materialMap.getString(materialPropertyName));
                } else if ("transparencyMode".equalsIgnoreCase(materialPropertyName)) {
                    transparencyMode = Material.TransparencyMode.valueFromString(materialMap.getString(materialPropertyName));
                } else if ("alpha".equalsIgnoreCase(materialPropertyName)) {
                    transparency = (float)materialMap.getDouble(materialPropertyName);
                } else if ("writesToDepthBuffer".equalsIgnoreCase(materialPropertyName)) {
                    writesToDepthBuffer = materialMap.getBoolean(materialPropertyName);
                    authoredDepthWrite = true;
                } else if ("readsFromDepthBuffer".equalsIgnoreCase(materialPropertyName)) {
                    readsFromDepthBuffer = materialMap.getBoolean(materialPropertyName);
                } else if ("colorWriteMask".equalsIgnoreCase(materialPropertyName)) {
                    ReadableArray colorWriteArray = materialMap.getArray(materialPropertyName);
                    List<Material.ColorWriteMask> colorWriteList = new ArrayList<Material.ColorWriteMask>();
                    for (int c = 0; c < colorWriteArray.size(); c++) {
                        colorWriteList.add(Material.ColorWriteMask.valueFromString(colorWriteArray.getString(c)));
                    }

                    colorWriteMask = EnumSet.noneOf(Material.ColorWriteMask.class);
                    colorWriteMask.addAll(colorWriteList);
                } else if ("cullMode".equalsIgnoreCase(materialPropertyName)) {
                    cullMode = Material.CullMode.valueFromString(materialMap.getString(materialPropertyName));
                } else if ("diffuseIntensity".equalsIgnoreCase(materialPropertyName)) {
                    diffuseIntensity = (float)materialMap.getDouble(materialPropertyName);
                } else if ("bloomThreshold".equalsIgnoreCase(materialPropertyName)) {
                    bloomThreshold = (float)materialMap.getDouble(materialPropertyName);
                } else if ("chromaKeyFilteringThreshold".equalsIgnoreCase(materialPropertyName)) {
                    chromaKeyFilteringThreshold = (float)materialMap.getDouble(materialPropertyName);
                } else if ("chromaKeyFilteringSmoothing".equalsIgnoreCase(materialPropertyName)) {
                    chromaKeyFilteringSmoothing = (float)materialMap.getDouble(materialPropertyName);
                }
            }
        }

        // A translucent material that still writes depth occludes its own far faces, so
        // setting alpha and nothing else turns depth writing off. Only the alpha key can
        // bring transparency under 1 here, so nothing that worked before changes.
        if (!authoredDepthWrite && transparency < 1.0f) {
            writesToDepthBuffer = false;
        }

        // One video plays per material, as on iOS: the diffuse one, or else the emission one.
        if (materialWrapper.hasVideoTexturePath("diffuseTexture") && materialWrapper.hasVideoTexturePath("emissionTexture")) {
            Log.w("VRTMaterialManager", "One video plays per material; the emissionTexture video of " + materialName + " is ignored");
            materialWrapper.removeVideoTexturePath("emissionTexture");
            emissionTexture = null;
        }
        if (videoTexture != null && materialWrapper.hasVideoTextures()) {
            materialWrapper.setVideoTexture(videoTexture);
        }

        Material nativeMaterial = new Material(lightingModel, diffuseColor, diffuseTexture,
                diffuseIntensity, specularTexture, shininess, fresnelExponent, normalMap,
                cullMode, transparencyMode, blendMode, transparency, bloomThreshold,
                writesToDepthBuffer, readsFromDepthBuffer, colorWriteMask);

                nativeMaterial.setName(materialName);
        if (chromaFilteringEnabled) {
            nativeMaterial.setChromaKeyFilteringEnabled(chromaFilteringEnabled);
            nativeMaterial.setChromaKeyFilteringColor(chromaKeyFilteringColor);
            nativeMaterial.setChromaKeyFilteringRange(chromaKeyFilteringThreshold, chromaKeyFilteringSmoothing);
        }
        if (emissionColor != null) {
            nativeMaterial.setImmutableColor("emissionColor", emissionColor);
        }
        if (emissionTexture != null) {
            nativeMaterial.setImmutableTexture("emissionTexture", emissionTexture);
        }
        if (reflectiveTexture != null) {
            nativeMaterial.setImmutableTexture("reflectiveTexture", reflectiveTexture);
        }

        materialWrapper.setNativeMaterial(nativeMaterial);

        // Parse stuff
        parsePBRProperties(PBRProperties.METALNESS, nativeMaterial, materialMap);
        parsePBRProperties(PBRProperties.ROUGHNESS, nativeMaterial, materialMap);
        parsePBRProperties(PBRProperties.METALNESS_TEXTURE, nativeMaterial, materialMap);
        parsePBRProperties(PBRProperties.ROUGHNESS_TEXTURE, nativeMaterial, materialMap);
        parsePBRProperties(PBRProperties.AMBIENT_OCCLUSION_TEXTURE, nativeMaterial, materialMap);

        // Parse shader modifiers
        parseShaderModifiers(nativeMaterial, materialMap);

        // Parse material/shader uniforms
        parseShaderUniforms(nativeMaterial, materialMap);

        // Parse semantic mask config
        if (materialMap.hasKey("semanticMask")) {
            ReadableMap maskConfig = materialMap.getMap("semanticMask");
            if (maskConfig != null) {
                String modeStr = maskConfig.hasKey("mode") ? maskConfig.getString("mode") : "showOnly";
                int labelMask = maskConfig.hasKey("labelMask") ? maskConfig.getInt("labelMask") : 0;
                // mode 0 = ShowOnly, mode 1 = Hide
                int mode = "hide".equalsIgnoreCase(modeStr) ? 1 : 0;
                nativeMaterial.setSemanticMaskEnabled(true, mode, labelMask);
            }
        }

        // We don't need to hold a Java texture reference after assigning the texture to the material.
        // Make an exception for the videoTexture as we use the nativeref to play,pause, loop the video.
        if (diffuseTexture != null && videoTexture == null) {
            diffuseTexture.dispose();
        }
        if (specularTexture != null) {
            specularTexture.dispose();
        }
        if (normalMap != null) {
            normalMap.dispose();
        }
        if (emissionTexture != null && emissionTexture != videoTexture) {
            emissionTexture.dispose();
        }
        if (reflectiveTexture != null) {
            reflectiveTexture.dispose();
        }
        return materialWrapper;
    }

    private void parsePBRProperties(PBRProperties property, Material material, ReadableMap materialMap) {
        String key = property.key;
        if (!materialMap.hasKey(key)) {
            return;
        }

        if (key.endsWith("Texture") || key.endsWith("texture")){
            String path = parseImagePath(materialMap, key);
            if (path == null) {
                throw new IllegalArgumentException("Error: Unable to parse environment light map resource uri!");
            }

            Uri uri = Helper.parseUri(path, mContext);
            ImageDownloader downloader = new ImageDownloader(mContext);
            downloader.setTextureFormat(Texture.Format.RGB9_E5);

            Bitmap imageBitmap = downloader.getImageSync(uri);
            if (imageBitmap != null) {
                Image nativeImage = new Image(imageBitmap, Texture.Format.RGBA8);
                boolean sRGB = property == PBRProperties.AMBIENT_OCCLUSION_TEXTURE;
                Texture texture = parseTexture(nativeImage, sRGB, false,
                        key, materialMap);

                property.setMapForMaterial(material, texture);
            } else {
                throw new IllegalArgumentException("Error: Unable to get environment light map resource!");
            }
        } else {
            float value = (float)materialMap.getDouble(key);
            property.setPropertyForMaterial(material, value);
        }
    }

    /**
     * Applies the shaderModifiers and materialUniforms of a definition, in the same shapes
     * createMaterials takes, to one material. Used by the per-node props of the same names.
     */
    public void applyShaderProps(Material material, ReadableMap definition) {
        if (material == null || definition == null) {
            return;
        }
        parseShaderModifiers(material, definition);
        parseShaderUniforms(material, definition);
    }

    /**
     * Sets a registered material's materialUniforms, then the values updateShaderUniform gave it
     * since, on a copy of it. Uniform values reach a material on the renderer thread, so a copy
     * made before they land would have none.
     */
    public synchronized void applyRegisteredUniforms(Material copy, String name) {
        MaterialWrapper wrapper = name != null ? sMaterialsMap.get(name) : null;
        ReadableMap source = wrapper != null ? wrapper.getMaterialSource() : null;
        if (copy == null || wrapper == null) {
            return;
        }
        if (source != null) {
            parseShaderUniforms(copy, source);
        }
        for (Map.Entry<String, Object[]> uniform : wrapper.mUpdatedUniforms.entrySet()) {
            setShaderUniform(copy, uniform.getKey(), (String) uniform.getValue()[0], uniform.getValue()[1]);
        }
    }

    public static void setShaderUniform(Material material, String uniformName, String uniformType, Object value) {
        if ("float".equalsIgnoreCase(uniformType)) {
            material.setShaderUniform(uniformName, (Float) value);
        } else if ("vec2".equalsIgnoreCase(uniformType)) {
            float[] vec = (float[]) value;
            material.setShaderUniform(uniformName, vec[0], vec[1]);
        } else if ("vec3".equalsIgnoreCase(uniformType)) {
            float[] vec = (float[]) value;
            material.setShaderUniform(uniformName, vec[0], vec[1], vec[2]);
        } else if ("vec4".equalsIgnoreCase(uniformType)) {
            float[] vec = (float[]) value;
            material.setShaderUniform(uniformName, vec[0], vec[1], vec[2], vec[3]);
        } else if ("mat4".equalsIgnoreCase(uniformType)) {
            material.setShaderUniform(uniformName, (float[]) value);
        } else if ("sampler2D".equalsIgnoreCase(uniformType)) {
            material.setShaderUniform(uniformName, (Texture) value);
        }
    }

    private void parseShaderModifiers(Material material, ReadableMap materialMap) {
        if (!materialMap.hasKey("shaderModifiers")) {
            Log.d("VRTMaterialManager", "No shaderModifiers key in material map");
            return;
        }

        ReadableMap modifiers = materialMap.getMap("shaderModifiers");
        if (modifiers == null) {
            Log.d("VRTMaterialManager", "shaderModifiers map is null");
            return;
        }

        Log.d("VRTMaterialManager", "Parsing shader modifiers for material");

        ReadableMapKeySetIterator iter = modifiers.keySetIterator();
        while (iter.hasNextKey()) {
            String entryPointName = iter.nextKey();
            ReadableType type = modifiers.getType(entryPointName);

            Log.d("VRTMaterialManager", "Processing entry point: " + entryPointName + ", type: " + type);

            String modifierCode = null;
            String[] varyings = null;
            boolean requiresSceneDepth = false;
            boolean requiresCameraTexture = false;

            // Handle both string and dictionary formats
            if (type == ReadableType.String) {
                modifierCode = modifiers.getString(entryPointName);
                Log.d("VRTMaterialManager", "String format, code length: " + (modifierCode != null ? modifierCode.length() : 0));
            } else if (type == ReadableType.Map) {
                ReadableMap modifierDict = modifiers.getMap(entryPointName);
                String uniforms = modifierDict.hasKey("uniforms") ? modifierDict.getString("uniforms") : null;
                String body = modifierDict.hasKey("body") ? modifierDict.getString("body") : null;

                if (uniforms != null && uniforms.length() > 0) {
                    modifierCode = uniforms + "\n" + (body != null ? body : "");
                } else {
                    modifierCode = body;
                }

                if (modifierCode == null) {
                    Log.e("VRTMaterialManager", "Shader modifier dictionary must contain 'body' or 'uniforms' key");
                    continue;
                }
                Log.d("VRTMaterialManager", "Map format, code length: " + modifierCode.length());

                // Extract varyings if present
                if (modifierDict.hasKey("varyings") && modifierDict.getType("varyings") == ReadableType.Array) {
                    ReadableArray varyingsArr = modifierDict.getArray("varyings");
                    varyings = new String[varyingsArr.size()];
                    for (int i = 0; i < varyingsArr.size(); i++) {
                        varyings[i] = varyingsArr.getString(i);
                    }
                }

                // Extract requiresSceneDepth flag
                if (modifierDict.hasKey("requiresSceneDepth")) {
                    requiresSceneDepth = modifierDict.getBoolean("requiresSceneDepth");
                }
                // Extract requiresCameraTexture flag
                if (modifierDict.hasKey("requiresCameraTexture")) {
                    requiresCameraTexture = modifierDict.getBoolean("requiresCameraTexture");
                }
            } else {
                Log.e("VRTMaterialManager", "Shader modifier must be string or dictionary with 'body' key");
                continue;
            }

            if (modifierCode != null && modifierCode.length() > 0) {
                Log.d("VRTMaterialManager", "Calling material.addShaderModifier for entry point: " + entryPointName);
                material.addShaderModifier(entryPointName, modifierCode, varyings, requiresSceneDepth, requiresCameraTexture);
                Log.d("VRTMaterialManager", "Successfully added shader modifier");
            }
        }
    }

    private void parseShaderUniforms(Material material, ReadableMap materialMap) {
        // Check for both "materialUniforms" and "shaderUniforms" keys
        String[] uniformKeys = {"materialUniforms", "shaderUniforms"};

        for (String uniformKey : uniformKeys) {
            if (!materialMap.hasKey(uniformKey)) {
                continue;
            }

            ReadableType type = materialMap.getType(uniformKey);

            // Support array format: [{name, type, value}, ...]
            if (type == ReadableType.Array) {
                ReadableArray uniforms = materialMap.getArray(uniformKey);
                for (int i = 0; i < uniforms.size(); i++) {
                    if (uniforms.getType(i) != ReadableType.Map) {
                        continue;
                    }

                    ReadableMap uniform = uniforms.getMap(i);
                    if (!uniform.hasKey("name") || !uniform.hasKey("type")) {
                        continue;
                    }

                    String name = uniform.getString("name");
                    String uniformType = uniform.getString("type");
                    setShaderUniform(material, name, uniformType, uniform);
                }
            }
            // Support dictionary format: {uniformName: {type, value}}
            else if (type == ReadableType.Map) {
                ReadableMap uniforms = materialMap.getMap(uniformKey);
                ReadableMapKeySetIterator iter = uniforms.keySetIterator();

                while (iter.hasNextKey()) {
                    String name = iter.nextKey();
                    ReadableType valueType = uniforms.getType(name);
                    // Shorthand, as iOS takes it on a node: {name: number | [x, y] | [x, y, z] | [x, y, z, w]}
                    if (valueType == ReadableType.Number) {
                        material.setShaderUniform(name, (float) uniforms.getDouble(name));
                        continue;
                    }
                    if (valueType == ReadableType.Array) {
                        ReadableArray v = uniforms.getArray(name);
                        if (v.size() == 2) {
                            material.setShaderUniform(name, (float) v.getDouble(0), (float) v.getDouble(1));
                        } else if (v.size() == 3) {
                            material.setShaderUniform(name, (float) v.getDouble(0), (float) v.getDouble(1),
                                    (float) v.getDouble(2));
                        } else if (v.size() == 4) {
                            material.setShaderUniform(name, (float) v.getDouble(0), (float) v.getDouble(1),
                                    (float) v.getDouble(2), (float) v.getDouble(3));
                        } else if (v.size() == 16) {
                            float[] m = new float[16];
                            for (int i = 0; i < 16; i++) m[i] = (float) v.getDouble(i);
                            material.setShaderUniform(name, m);
                        }
                        continue;
                    }
                    if (valueType != ReadableType.Map) {
                        continue;
                    }

                    ReadableMap uniform = uniforms.getMap(name);
                    if (!uniform.hasKey("type")) {
                        continue;
                    }

                    String uniformType = uniform.getString("type");
                    setShaderUniform(material, name, uniformType, uniform);
                }
            }
        }
    }

    private void setShaderUniform(Material material, String name, String type, ReadableMap uniformData) {
        if (!uniformData.hasKey("value")) {
            return;
        }

        Log.d("VRTMaterialManager", "Setting shader uniform: " + name + " of type: " + type);

        if ("float".equalsIgnoreCase(type)) {
            float value = (float) uniformData.getDouble("value");
            material.setShaderUniform(name, value);
            Log.d("VRTMaterialManager", "Set float uniform: " + name + " = " + value);
        } else if ("vec2".equalsIgnoreCase(type)) {
            ReadableArray arr = uniformData.getArray("value");
            if (arr != null && arr.size() >= 2) {
                material.setShaderUniform(name, (float) arr.getDouble(0), (float) arr.getDouble(1));
            }
        } else if ("vec3".equalsIgnoreCase(type)) {
            ReadableArray arr = uniformData.getArray("value");
            if (arr != null && arr.size() >= 3) {
                float x = (float) arr.getDouble(0);
                float y = (float) arr.getDouble(1);
                float z = (float) arr.getDouble(2);
                material.setShaderUniform(name, x, y, z);
                Log.d("VRTMaterialManager", "Set vec3 uniform: " + name);
            }
        } else if ("vec4".equalsIgnoreCase(type)) {
            ReadableArray arr = uniformData.getArray("value");
            if (arr != null && arr.size() >= 4) {
                float x = (float) arr.getDouble(0);
                float y = (float) arr.getDouble(1);
                float z = (float) arr.getDouble(2);
                float w = (float) arr.getDouble(3);
                material.setShaderUniform(name, x, y, z, w);
                Log.d("VRTMaterialManager", "Set vec4 uniform: " + name);
            }
        } else if ("mat4".equalsIgnoreCase(type)) {
            ReadableArray arr = uniformData.getArray("value");
            if (arr != null && arr.size() >= 16) {
                float[] matrix = new float[16];
                for (int i = 0; i < 16; i++) {
                    matrix[i] = (float) arr.getDouble(i);
                }
                material.setShaderUniform(name, matrix);
                Log.d("VRTMaterialManager", "Set mat4 uniform: " + name);
            }
        } else if ("sampler2D".equalsIgnoreCase(type)) {
            String path = parseImagePath(uniformData, "value");
            if (path != null) {
                Texture texture = loadTextureFromPath(path);
                if (texture != null) {
                    material.setShaderUniform(name, texture);
                    Log.d("VRTMaterialManager", "Set sampler2D uniform: " + name);
                }
            }
        }
    }

    private Texture loadTextureFromPath(String path) {
        Uri uri = Helper.parseUri(path, mContext);
        ImageDownloader downloader = new ImageDownloader(mContext);
        Bitmap imageBitmap = downloader.getImageSync(uri);
        if (imageBitmap == null) {
            Log.w("VRTMaterialManager", "loadTextureFromPath: failed to load image at: " + path);
            return null;
        }
        Image nativeImage = new Image(imageBitmap, Texture.Format.RGBA8);
        return new Texture(nativeImage, true, false);
    }

    private Texture parseTexture(Image image, boolean sRGB, boolean mipmap,
                                 String name, ReadableMap materialMap) {
        Texture nativeTexture = new Texture(image, sRGB, mipmap);
        parseTexture(nativeTexture, name, materialMap);
        return nativeTexture;
    }

    private void parseTexture(Texture nativeTexture, String materialPropertyName, ReadableMap materialMap) {
        if (materialMap.hasKey("wrapS")) {
            nativeTexture.setWrapS(Texture.WrapMode.valueFromString(materialMap.getString("wrapS")));
        }
        if (materialMap.hasKey("wrapT")) {
            nativeTexture.setWrapT(Texture.WrapMode.valueFromString(materialMap.getString("wrapT")));
        }
        if (materialMap.hasKey("minificationFilter")) {
            nativeTexture.setMinificationFilter(Texture.FilterMode.valueFromString(materialMap.getString("minificationFilter")));
        }
        if (materialMap.hasKey("magnificationFilter")) {
            nativeTexture.setMagnificationFilter(Texture.FilterMode.valueFromString(materialMap.getString("magnificationFilter")));
        }
        if (materialMap.hasKey("mipFilter")) {
            nativeTexture.setMipFilter(Texture.FilterMode.valueFromString(materialMap.getString("mipFilter")));
        }
    }

    private Texture createTextureCubeMap(ReadableMap textureMap, Texture.Format format) {
        ReadableMapKeySetIterator iter = textureMap.keySetIterator();

        if (!iter.hasNextKey()) {
            throw new IllegalArgumentException("Error creating cube map: ensure the nx, px, ny, py, nz, and pz params are passed in the body of the cube map texture");
        }

        final Map<String, Image> cubeMapImages = new HashMap<String, Image>();
        long cubeSize = -1;

        // create an image for each texture
        while (iter.hasNextKey()) {
            final String key = iter.nextKey();
            if (sImageMap.get(key) != null) {
                cubeMapImages.put(key, sImageMap.get(key));
            } else {
                ImageDownloader downloader = new ImageDownloader(mContext);
                downloader.setTextureFormat(format);
                Image nativeImage = new Image(downloader.getImageSync(textureMap.getMap(key)), format);
                cubeMapImages.put(key, nativeImage);
            }

            Image nativeImageToValidate = cubeMapImages.get(key);
            // check that the width == height and all sides are the same size
            if (cubeSize < 0) {
                cubeSize = nativeImageToValidate.getWidth();
            }

            if (nativeImageToValidate.getWidth() != cubeSize
                    || nativeImageToValidate.getHeight() != cubeSize) {
                throw new IllegalArgumentException("Error loading cube map. Cube map must be square and uniformly sized");
            }
        }

        // check that we have all 6 sides
        if (cubeMapImages.get("px") == null ||
                cubeMapImages.get("nx") == null ||
                cubeMapImages.get("py") == null ||
                cubeMapImages.get("ny") == null ||
                cubeMapImages.get("pz") == null ||
                cubeMapImages.get("nz") == null ) {
            throw new IllegalArgumentException("Some cube map images are null. Please check and fix");
        }
        // create and return a Texture w/ all 6 sides.
        return new Texture(cubeMapImages.get("px"), cubeMapImages.get("nx"),
                              cubeMapImages.get("py"), cubeMapImages.get("ny"),
                              cubeMapImages.get("pz"), cubeMapImages.get("nz"));
    }

    private String parseAssetType(ReadableMap map, String key) {
        if ((map.getType(key) == ReadableType.Map) && map.getMap(key).hasKey("type")) {
            String type = map.getMap(key).getString("type");
            if (type != null && !type.equalsIgnoreCase("unknown")) {
                return type;
            }
        }
        return null;
    }

    private String parseImagePath(ReadableMap map, String key) {
        if (map.getType(key) == ReadableType.String) {
            return map.getString(key);
        } else if (map.getType(key) == ReadableType.Map) {
            if (map.getMap(key).hasKey("source") && map.getMap(key).getType("source") == ReadableType.Map) {
                return map.getMap(key).getMap("source").getString("uri");
            }
            else {
                return map.getMap(key).getString("uri");
            }
        }
        // We don't know how to parse anything else... so just return.
        return null;
    }

    private Texture.Format parseImageFormat(ReadableMap map, String key) {
        Texture.Format format = Texture.Format.RGBA8;
        if (map.getType(key) == ReadableType.Map) {
            if (map.getMap(key).hasKey("format")) {
                format = Texture.Format.forString(map.getMap(key).getString("format"));
            }
        }
        return format;
    }

    private boolean parseImageMipmap(ReadableMap map, String key) {
        boolean mipmap = true;
        if (map.getType(key) == ReadableType.Map) {
            if (map.getMap(key).hasKey("mipmap")) {
                mipmap = map.getMap(key).getBoolean("mipmap");
            }
        }
        return mipmap;
    }

    // ".mp4" with the dot, as iOS checks: a bare "mp4" also matched hosts and folders such as
    // mp4cdn.example.com or /mp4assets/wood.jpg and loaded those images as video.
    private boolean isVideoTexture(String path, String type) {
        if (path.contains(".mp4")) {
            return true;
        }

        return type != null && type.contains("mp4");
    }

    /**
     * Enum properties represented within a PBR material.
     */
    enum PBRProperties {
        METALNESS("metalness"),
        METALNESS_TEXTURE("metalnessTexture"),
        ROUGHNESS("roughness"),
        ROUGHNESS_TEXTURE("roughnessTexture"),
        AMBIENT_OCCLUSION_TEXTURE("ambientOcclusionTexture");
        final String key;

        PBRProperties(String strKey){
            key = strKey;
        }

        protected void setPropertyForMaterial(Material material, float value){
            if (this == METALNESS){
                material.setMetalness(value);
            } else if (this == ROUGHNESS){
                material.setRoughness(value);
            }
        }

        protected void setMapForMaterial(Material material, Texture map){
            if (this == METALNESS_TEXTURE){
                material.setMetalnessMap(map);
            } else if (this == ROUGHNESS_TEXTURE){
                material.setRoughnessMap(map);
            } else if (this == AMBIENT_OCCLUSION_TEXTURE){
                material.setAmbientOcclusionMap(map);
            }
        }
    }

    public interface MaterialChangeListener {
        // invoked when the diffuse video texture changed of the given material.
        public void onVideoTextureChanged(String materialName);
    }

    /**
     * MaterialWrapper Class
     */
    public class MaterialWrapper {
        private int mRendererGeneration;
        private String mMaterialName;
        private Material mNativeMaterial;
        // the source map that specified this material.
        private final ReadableMap mMaterialSource;
        private Map<String, Uri> mVideoTextures;
        private VideoTexture mVideoTexture;
        // The last value updateShaderUniform set for each uniform: name -> {type, value}.
        private final Map<String, Object[]> mUpdatedUniforms = new HashMap<>();

        public MaterialWrapper(String materialName, ReadableMap source) {
            mVideoTextures = new HashMap<String, Uri>();
            mMaterialSource = source;
            mMaterialName = materialName;
        }

        public void setNativeMaterial(Material material) { mNativeMaterial = material; }
        public Material getNativeMaterial() {
            return mNativeMaterial;
        }

        // The dictionary this material was registered from. A Material cannot say which
        // of its own properties were authored, so a merge onto another material needs
        // this to know which ones to carry across.
        public ReadableMap getMaterialSource() {
            return mMaterialSource;
        }

        public void addVideoTexturePath(String name, Uri videoUri) {
            mVideoTextures.put(name, videoUri);
        }

        public boolean hasVideoTexturePath(String name) {
            return mVideoTextures.containsKey(name);
        }

        public void removeVideoTexturePath(String name) {
            mVideoTextures.remove(name);
        }

        public void setVideoTexture(VideoTexture videoTexture) {
            mVideoTexture = videoTexture;
        }

        // The video on this material's diffuse or emission slot, once a node has created it.
        public VideoTexture getVideoTexture() {
            return mVideoTexture;
        }

        public boolean hasVideoTextures() {
            if(!mVideoTextures.isEmpty()) {
                return true;
            }
            return false;
        }

        /**
         * Get the URI for the video texture, on the diffuse or the emission slot. Return null if
         * this material is not a video material.
         * @return URI of video texture if this a video material. Null otherwise.
         */
        public Uri getVideoTextureURI(){
            Uri diffuse = mVideoTextures.get("diffuseTexture");
            return diffuse != null ? diffuse : mVideoTextures.get("emissionTexture");
        }

        public void recreate(VideoTexture videoTexture) {
            if (mMaterialSource != null) {
                MaterialWrapper other = createMaterial(mMaterialName, mMaterialSource, videoTexture);
                mNativeMaterial.dispose();
                mNativeMaterial = other.mNativeMaterial;
                mVideoTextures = other.mVideoTextures;
                mVideoTexture = other.mVideoTexture;
                if (sMaterialChangeListeners.get(mMaterialName) != null &&
                        sMaterialChangeListeners.get(mMaterialName).get() != null) {
                    MaterialChangeListener listener = sMaterialChangeListeners.get(mMaterialName).get();
                    listener.onVideoTextureChanged(mMaterialName);
                }
            }
        }

        public void recreate() {
            if (mMaterialSource != null) {
                MaterialWrapper other = createMaterial(mMaterialName, mMaterialSource);
                mNativeMaterial.dispose();
                mNativeMaterial = other.mNativeMaterial;
                mVideoTextures = other.mVideoTextures;
                mVideoTexture = other.mVideoTexture;
            }
        }
    }
}
