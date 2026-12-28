package io.github.piotrpie.ostoja;

import android.app.Application;
import android.content.Context;
import org.mozilla.geckoview.ContentBlocking;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;

/** Wspólne dla całego programu: silnik i ochrona. Silnik może być tylko jeden na proces. */
public final class Ostoja extends Application {
    private static GeckoRuntime silnik;
    private static Ochrona ochrona;

    static synchronized GeckoRuntime silnik(Context c) {
        if (silnik == null) {
            ContentBlocking.Settings blok = new ContentBlocking.Settings.Builder()
                .antiTracking(ContentBlocking.AntiTracking.DEFAULT)
                .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
                .build();
            silnik = GeckoRuntime.create(c.getApplicationContext(), new GeckoRuntimeSettings.Builder()
                .contentBlocking(blok)
                .preferredColorScheme(GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM)
                .globalPrivacyControlEnabled(true)
                .extensionsProcessEnabled(true)
                .aboutConfigEnabled(false)
                .remoteDebuggingEnabled(false)
                .build());
        }
        return silnik;
    }

    static synchronized Ochrona ochrona(Context c) {
        if (ochrona == null) ochrona = new Ochrona(c.getApplicationContext());
        return ochrona;
    }
}
