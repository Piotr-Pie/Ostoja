package io.github.piotrpie.ostoja;

import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.MediaSession;
import org.mozilla.geckoview.WebExtension;

/** Jedna otwarta strona. Gdy {@code sesja} jest zamknięta, strona śpi i wróci ze {@code stan}. */
final class Karta {
    GeckoSession sesja;
    GeckoSession.SessionState stan;
    MediaSession odtwarzanie;
    WebExtension.Port port;
    String url = "", tytul = "", klucz = "", zatrzymana = "", nieudana = "";
    boolean wstecz, dalej, szyfrowana = true, pelnyEkran, film, gra, komputer;
    int szer, wys;
    long uzyta;

    boolean wewnetrzna() { return url.isEmpty() || url.startsWith(Glowna.STRONY); }
}
