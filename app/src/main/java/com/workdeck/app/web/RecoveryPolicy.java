package com.workdeck.app.web;

/**
 * When the app repairs a failing page, and what it does when Teams calls the browser
 * unsupported - pure decisions (unit-tested).
 */
public final class RecoveryPolicy {
    private RecoveryPolicy() {}

    /**
     * For this long after the network (re)connects - after a restart, back from airplane
     * mode, Wi-Fi to mobile data - pages may still fail while it settles. Such failures say
     * nothing about the site: no repair then, the page is loaded again once it has settled.
     */
    public static final long SETTLE_MS = 20000;

    /** Time left until the network that changed at {@code changedAt} has settled (0: settled). */
    public static long settlingLeft(long now, long changedAt) {
        if (changedAt <= 0) return 0;
        long left = SETTLE_MS - (now - changedAt);
        return left > 0 ? left : 0;
    }

    /**
     * Browser engines from this Chrome version on count as up to date: if Teams says the
     * browser isn't supported then, the engine's age isn't the reason (Teams also says so
     * when it can't register its service worker).
     */
    public static final int CURRENT_CHROME = 140;

    /** At most one fresh start of Teams per this long for its "unsupported" page. */
    public static final long UNSUPPORTED_RELOAD_EVERY_MS = 10L * 60 * 1000;

    public enum Unsupported {
        /** Load the site afresh at its own address (not the "unsupported" page's). */
        RELOAD,
        /** The engine really is old: suggest updating Android System WebView. */
        UPDATE_WEBVIEW,
        /** Loaded afresh moments ago and still unsupported: leave it (noted in the log). */
        NOTHING
    }

    /**
     * @param chromeMajor the engine's Chrome version (0: unknown)
     * @param sinceLastReloadMs time since the last fresh start for this reason
     */
    public static Unsupported onUnsupported(int chromeMajor, long sinceLastReloadMs) {
        if (chromeMajor > 0 && chromeMajor < CURRENT_CHROME) return Unsupported.UPDATE_WEBVIEW;
        return sinceLastReloadMs >= UNSUPPORTED_RELOAD_EVERY_MS ? Unsupported.RELOAD : Unsupported.NOTHING;
    }
}
