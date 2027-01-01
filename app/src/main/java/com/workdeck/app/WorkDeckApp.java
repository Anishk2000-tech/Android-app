package com.workdeck.app;

import android.app.Activity;
import android.app.Application;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.webkit.CookieManager;

import com.workdeck.app.notify.Notifier;
import com.workdeck.app.service.KeepAliveService;
import com.workdeck.app.web.TabManager;

import java.lang.ref.WeakReference;

public final class WorkDeckApp extends Application {
    private static WeakReference<Activity> sMainActivity = new WeakReference<>(null);

    @Override
    public void onCreate() {
        super.onCreate();
        Notifier.get(this).createChannels();
        EventLog.add(this, "app started");
        forgetServiceWorkersOff();
    }

    /**
     * 1.0.1-1.0.4 turned a site's service workers off as a last repair step (for good, later
     * for a day) - which the new Teams answers with "Your browser version isn't supported".
     * Service workers are never turned off any more; what those versions stored goes.
     */
    private void forgetServiceWorkersOff() {
        try {
            android.content.SharedPreferences sp = Prefs.get(this).raw();
            android.content.SharedPreferences.Editor e = null;
            for (String k : sp.getAll().keySet()) {
                if (k.startsWith("sw_off_") || k.startsWith("sw_kill_")) {
                    if (e == null) e = sp.edit();
                    e.remove(k);
                }
            }
            if (e != null) {
                e.apply();
                EventLog.add(this, "service workers are on again for every site (an earlier version had turned them off)");
            }
        } catch (Throwable ignored) {
        }
    }

    public static void setMainActivity(Activity a) {
        sMainActivity = new WeakReference<>(a);
    }

    /** The main screen, if it exists right now. */
    public static Activity mainActivity() {
        return sMainActivity.get();
    }

    /** Fully exits: closes the UI, stops the service and ends the process (login is kept). */
    public static void quit(Context c) {
        final Context app = c.getApplicationContext();
        Activity a = sMainActivity.get();
        if (a != null) a.finishAndRemoveTask();
        KeepAliveService.stop(app);
        CookieManager.getInstance().flush();
        TabManager.get(app).destroyAll();
        Notifier.get(app).cancelCallAlert();
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() {
                CookieManager.getInstance().flush();
                Process.killProcess(Process.myPid());
            }
        }, 600);
    }
}
