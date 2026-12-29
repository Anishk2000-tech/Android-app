package com.workdeck.app.web;

/**
 * What Microsoft's sign-in cookies say about the sign-in - from their names only, never
 * their values (pure Java, unit-tested). For the activity log when a sign-in page shows up:
 *
 *  - ESTSAUTHPERSISTENT: "Stay signed in" was chosen; the sign-in lasts (90 days by
 *    default). A sign-in page despite it comes from Microsoft or the company's rules
 *    (sign-in frequency, password change, a revoked session) - not from the app.
 *  - ESTSAUTH only: a browser session ("Stay signed in" not chosen or not offered).
 *  - neither: no Microsoft session was left in the app.
 */
public final class SignInState {
    private SignInState() {}

    public static final String SIGN_IN_URL = "https://login.microsoftonline.com/";

    /** @param cookieHeader the cookies WebView sends to the sign-in service ("a=1; b=2"). */
    public static String describe(String cookieHeader) {
        if (cookieHeader == null || cookieHeader.trim().isEmpty()) return "no Microsoft sign-in cookies";
        int n = 0;
        boolean persistent = false, session = false;
        for (String part : cookieHeader.split(";")) {
            String p = part.trim();
            if (p.isEmpty()) continue;
            int eq = p.indexOf('=');
            String name = eq >= 0 ? p.substring(0, eq).trim() : p;
            n++;
            if (name.equals("ESTSAUTHPERSISTENT")) persistent = true;
            else if (name.equals("ESTSAUTH")) session = true;
        }
        String what = persistent ? "kept signed in (\"Stay signed in\")"
                : session ? "a browser session only (\"Stay signed in\" not chosen)"
                : "no Microsoft session cookie";
        return "Microsoft sign-in: " + what + ", " + n + " cookie" + (n == 1 ? "" : "s")
                + " (" + Math.max(1, (cookieHeader.length() + 1023) / 1024) + " KB)";
    }

    /** "3 h 20 min", "2 days 4 h", "45 s". */
    public static String ago(long ms) {
        long s = Math.max(0, ms / 1000);
        if (s < 60) return s + " s";
        long m = s / 60;
        if (m < 60) return m + " min";
        long h = m / 60;
        if (h < 48) return h + " h" + (m % 60 > 0 ? " " + (m % 60) + " min" : "");
        return (h / 24) + " days" + (h % 24 > 0 ? " " + (h % 24) + " h" : "");
    }
}
