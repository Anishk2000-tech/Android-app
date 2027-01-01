package com.workdeck.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;

/**
 * Can the app reach the internet right now?
 *
 * In the background a phone often has no usable network: Doze or battery saver cut it
 * for apps, Data Saver blocks background data, Wi-Fi hands over to mobile data. A page
 * loaded then fails - and through a site's service worker it fails with the generic
 * net::ERR_FAILED, not with "no internet". Such a failure says nothing about the site, so
 * the app must not "repair" the site for it.
 */
public final class Net {
    private Net() {}

    /** When the network last (re)connected or changed (SystemClock.elapsedRealtime; 0: not seen). */
    private static volatile long sChangedAt;
    /** The network as last seen here: its state for this app and which network it is. */
    private static volatile String sLastSeen;

    /** The network connected, changed, got working internet, or the app got back onto it. */
    public static void noteChange(String why) {
        sChangedAt = android.os.SystemClock.elapsedRealtime();
        android.util.Log.i("WorkDeck/Net", "network changed (" + why + ")");
    }

    /**
     * Notes a change of the network the app sees - also when Android's callback about it
     * hasn't arrived yet (it comes a little later than the answer to "which network now?").
     */
    @SuppressWarnings("deprecation")
    private static void observe(ConnectivityManager cm, NetworkInfo ni) {
        String sig;
        try {
            Network n = cm.getActiveNetwork();
            sig = (ni == null ? "none" : ni.getDetailedState().name()) + "/" + (n == null ? "-" : n.toString());
        } catch (Throwable t) {
            return;
        }
        String last = sLastSeen;
        sLastSeen = sig;
        if (last != null && !last.equals(sig)) noteChange(sig + ", was " + last);
    }

    /** How long the network that (re)connected moments ago still needs to settle (0: settled). */
    public static long settlingMs() {
        return com.workdeck.app.web.RecoveryPolicy.settlingLeft(android.os.SystemClock.elapsedRealtime(), sChangedAt);
    }

    /** True when the internet can be used now (see {@link #problem}). */
    public static boolean usable(Context c, boolean strict) {
        return problem(c, strict) == null;
    }

    /**
     * Why the internet can't be used right now, or null when it can (also when Android
     * can't tell). {@code strict}: a network Android hasn't confirmed reaches the internet
     * counts as unusable too (no internet behind the Wi-Fi, a sign-in portal); only used
     * while nobody is looking, since some networks never get that confirmation.
     */
    @SuppressWarnings("deprecation")
    public static String problem(Context c, boolean strict) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return null;
            // Filtered for this app: BLOCKED / not connected while Doze, battery saver,
            // Data Saver or a background restriction keeps the app off the network.
            NetworkInfo ni = cm.getActiveNetworkInfo();
            observe(cm, ni);
            if (ni == null) return "no network";
            if (ni.getDetailedState() == NetworkInfo.DetailedState.BLOCKED) {
                return "no network for apps in the background (battery saver, Doze or Data Saver)";
            }
            if (!ni.isConnected()) return "no network";
            if (strict) {
                Network n = cm.getActiveNetwork();
                NetworkCapabilities nc = n == null ? null : cm.getNetworkCapabilities(n);
                if (nc != null && !nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
                    return "a network without working internet";
                }
            }
            return null;
        } catch (Throwable t) {
            return null;
        }
    }
}
