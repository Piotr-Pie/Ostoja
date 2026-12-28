package io.github.piotrpie.ostoja;

import android.net.Uri;
import java.util.regex.Pattern;

/** Zamienia to, co wpisano w pasek, na adres strony albo wyszukiwanie. */
final class Adres {
    private static final Pattern STRONA = Pattern.compile("^([\\p{L}\\p{N}_-]+\\.)+[\\p{L}][\\p{L}\\p{N}-]+(:\\d+)?([/?#].*)?$");
    private static final Pattern LOKALNA = Pattern.compile("^(localhost|\\d{1,3}(\\.\\d{1,3}){3})(:\\d+)?([/?#].*)?$");

    static String z(String t) {
        t = t.trim();
        if (t.matches("(?i)^https?://\\S+$")) return t;
        if (LOKALNA.matcher(t).matches()) return "http://" + t;
        if (STRONA.matcher(t).matches()) return "https://" + t;
        return "https://duckduckgo.com/?q=" + Uri.encode(t);
    }

    static String krotki(String url) {
        String h = Ochrona.host(url);
        if (h.isEmpty()) return url;
        try { h = java.net.IDN.toUnicode(h); } catch (Exception ignored) { }
        return h.startsWith("www.") ? h.substring(4) : h;
    }
}
