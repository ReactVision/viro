package com.viromedia.bridge.module;

import android.app.Activity;
import android.app.Application;
import android.content.Context;
import android.os.Bundle;

import com.facebook.react.ReactActivity;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.WeakHashMap;

/**
 * The VRActivities of this process, tracked through the application's activity
 * lifecycle callbacks, and the panel activity the wearer last saw.
 *
 * VRLauncherModule used to find VRActivities by reflecting into
 * ActivityThread.mActivities, a hidden API. When that lookup came back empty, for
 * whatever reason, exitVRScene() returned without finishing anything or saying so.
 * The lifecycle callbacks are public API and report every activity of the app.
 *
 * Installed when VRLauncherModule is created, which is before JavaScript can ask for
 * the first VRActivity. An activity that already existed at that point (a reload) is
 * not here: callers fall back for that case.
 */
final class VRActivityRegistry {
    private static final String VR_ACTIVITY_NAME = "VRActivity";

    private static final Set<Activity> sVRActivities =
        Collections.synchronizedSet(Collections.newSetFromMap(new WeakHashMap<Activity, Boolean>()));
    private static volatile WeakReference<Activity> sPanelActivity = new WeakReference<>(null);
    private static volatile Class<? extends Activity> sPanelActivityClass = null;
    private static boolean sInstalled = false;

    private VRActivityRegistry() {}

    static boolean isVRActivity(Activity activity) {
        return activity != null && VR_ACTIVITY_NAME.equals(activity.getClass().getSimpleName());
    }

    /** Start tracking. Safe to call more than once. */
    static synchronized void install(Context context) {
        if (sInstalled || context == null) return;
        Context app = context.getApplicationContext();
        if (!(app instanceof Application)) return;
        sInstalled = true;
        ((Application) app).registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityCreated(Activity a, Bundle b) { track(a); }
            @Override public void onActivityStarted(Activity a) { track(a); }
            @Override public void onActivityResumed(Activity a) { track(a); }
            @Override public void onActivityPaused(Activity a) {}
            @Override public void onActivityStopped(Activity a) {}
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) {}
            @Override public void onActivityDestroyed(Activity a) { sVRActivities.remove(a); }
        });
    }

    /** Note an activity seen some other way, such as the React context's current one. */
    static void track(Activity activity) {
        if (activity == null) return;
        if (isVRActivity(activity)) {
            sVRActivities.add(activity);
        } else if (activity instanceof ReactActivity) {
            // Only the app's own React screens count as the panel: a library's activity
            // (a payment sheet, a login page, a development menu) is not one to return to.
            sPanelActivity = new WeakReference<>(activity);
            sPanelActivityClass = activity.getClass();
        }
    }

    /** VRActivities that are neither finishing nor destroyed. */
    static List<Activity> liveVRActivities() {
        return vrActivities(false);
    }

    /** VRActivities not yet destroyed: the live ones, and the finishing ones if asked. */
    static List<Activity> vrActivities(boolean includeFinishing) {
        List<Activity> found = new ArrayList<>();
        synchronized (sVRActivities) {
            for (Activity activity : sVRActivities) {
                if (activity == null || activity.isDestroyed()) continue;
                if (activity.isFinishing() && !includeFinishing) continue;
                found.add(activity);
            }
        }
        return found;
    }

    /**
     * The class of the app's own React activity that was last in front, other than
     * VRActivity: the panel. Null when none has been seen.
     */
    static Class<? extends Activity> panelActivityClass() {
        return sPanelActivityClass;
    }
}
