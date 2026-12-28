package io.github.piotrpie.ostoja;

import android.content.Context;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.IDN;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Sprawdza adresy na listach oszustw i wirusów. Wszystko dzieje się w telefonie,
 * żaden odwiedzany adres nie jest nigdzie wysyłany.
 */
final class Ochrona {
    /** Nazwa pliku, opis, powód, adres i najmniejsza liczba wpisów (krótsza lista jest uszkodzona). */
    record Zrodlo(String id, String nazwa, String powod, String url, int min) {}
    record Werdykt(String host, String powod, String zrodlo) {}

    private static final String OSZUSTWO = "Ta strona jest na liście stron wyłudzających dane lub pieniądze.";
    private static final String WIRUS = "Ta strona jest na liście stron rozsyłających wirusy.";
    static final Zrodlo[] ZRODLA = {
        new Zrodlo("cert", "CERT Polska", OSZUSTWO, "https://hole.cert.pl/domains/v2/domains.txt", 20000),
        new Zrodlo("urlhaus", "URLhaus", WIRUS, "https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains.txt", 3000),
        new Zrodlo("hagezi-tif", "HaGeZi Threat Intelligence", WIRUS, "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt", 20000),
        new Zrodlo("hagezi-fake", "HaGeZi Fake", "Ta strona jest na liście fałszywych sklepów i pułapek abonamentowych.", "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/fake-onlydomains.txt", 1000),
        new Zrodlo("stalkerware", "Stalkerware Indicators", "Ta strona należy do programów szpiegujących.", "https://raw.githubusercontent.com/AssoEchap/stalkerware-indicators/master/generated/hosts", 200),
    };
    /** Pod tymi adresami każdy może założyć stronę, więc wpis na liście nie może zablokować ich wszystkich. */
    private static final Set<String> WSPOLNE = new HashSet<>(Arrays.asList(
        "vercel.app", "github.io", "web.app", "pages.dev", "netlify.app", "blogspot.com", "workers.dev", "firebaseapp.com",
        "weebly.com", "wixsite.com", "herokuapp.com", "wordpress.com", "webflow.io", "r2.dev", "com.pl", "net.pl", "org.pl",
        "edu.pl", "gov.pl", "waw.pl", "co.uk", "com.br", "com.au", "co.jp"));
    private static final long DOBA = 86_400_000L;

    private final Context c;
    private final long[][] listy = new long[ZRODLA.length][];
    private final Set<String> wyjatki = Collections.newSetFromMap(new ConcurrentHashMap<>());
    private final CountDownLatch gotowe = new CountDownLatch(1);

    Ochrona(Context c) {
        this.c = c;
        Thread t = new Thread(() -> {
            try { for (int i = 0; i < ZRODLA.length; i++) wczytaj(i); } finally { gotowe.countDown(); }
            odswiez();
        }, "ochrona");
        t.setPriority(Thread.NORM_PRIORITY);
        t.start();
    }

    private File plik(int i) { return new File(c.getFilesDir(), "lista-" + ZRODLA[i].id() + ".txt"); }

    private void wczytaj(int i) {
        File f = plik(i);
        try (InputStream w = f.exists() ? new FileInputStream(f) : c.getAssets().open("listy/" + ZRODLA[i].id() + ".txt")) {
            ustaw(i, rozbierz(w));
        } catch (IOException e) {
            if (!f.exists()) return;
            f.delete(); // uszkodzona pobrana lista: wracamy do tej z programu
            try (InputStream w = c.getAssets().open("listy/" + ZRODLA[i].id() + ".txt")) { ustaw(i, rozbierz(w)); } catch (IOException ignored) { }
        }
    }

    private void ustaw(int i, long[] l) throws IOException {
        if (l.length < ZRODLA[i].min()) throw new IOException("za mało wpisów: " + l.length);
        synchronized (listy) { listy[i] = l; }
    }

    /** Lista zamieniona na posortowane skróty: zajmuje dziesięć razy mniej pamięci niż teksty. */
    static long[] rozbierz(InputStream w) throws IOException {
        long[] l = new long[1 << 16];
        int n = 0;
        BufferedReader r = new BufferedReader(new InputStreamReader(w, StandardCharsets.UTF_8), 1 << 16);
        for (String s; (s = r.readLine()) != null; ) {
            s = s.trim().toLowerCase(Locale.ROOT);
            if (s.isEmpty() || s.charAt(0) == '#' || s.charAt(0) == '!') continue;
            int sp = s.lastIndexOf(' ');
            if (sp >= 0) s = s.substring(sp + 1);
            if (s.indexOf('.') <= 0 || s.indexOf('/') >= 0 || WSPOLNE.contains(s)) continue;
            if (n == l.length) l = Arrays.copyOf(l, n * 2);
            l[n++] = skrot(s);
        }
        l = Arrays.copyOf(l, n);
        Arrays.sort(l);
        return l;
    }

    static long skrot(String s) {
        long h = 0xcbf29ce484222325L;
        for (int i = 0; i < s.length(); i++) { h ^= s.charAt(i); h *= 0x100000001b3L; }
        h ^= h >>> 32; h *= 0xd6e8feb86659fd93L; h ^= h >>> 32;
        return h;
    }

    static String host(String adres) {
        try {
            String h = new URL(adres).getHost().toLowerCase(Locale.ROOT);
            while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
            return IDN.toASCII(h);
        } catch (Exception e) { return ""; }
    }

    boolean gotowa() { return gotowe.getCount() == 0; }

    /** Czeka na wczytanie list, więc nie wolno wołać z głównego wątku przed {@link #gotowa()}. */
    Werdykt sprawdz(String adres) {
        try { gotowe.await(5, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        String calosc = host(adres);
        if (calosc.isEmpty() || wyjatki.contains(calosc)) return null;
        for (String h = calosc; h.indexOf('.') > 0; h = h.substring(h.indexOf('.') + 1)) {
            if (WSPOLNE.contains(h)) break;
            long s = skrot(h);
            synchronized (listy) {
                for (int i = 0; i < listy.length; i++)
                    if (listy[i] != null && Arrays.binarySearch(listy[i], s) >= 0) return new Werdykt(calosc, ZRODLA[i].powod(), ZRODLA[i].nazwa());
            }
        }
        return null;
    }

    /** Świadoma zgoda użytkownika, ważna do zamknięcia programu. */
    void przepusc(String host) { wyjatki.add(host); }

    int wpisy() { int n = 0; synchronized (listy) { for (long[] l : listy) if (l != null) n += l.length; } return n; }

    /** Raz na dobę pobiera świeże listy. */
    private void odswiez() {
        for (int i = 0; i < ZRODLA.length; i++) {
            File f = plik(i), nowy = new File(f.getPath() + ".nowy");
            if (f.exists() && System.currentTimeMillis() - f.lastModified() < DOBA) continue;
            try {
                HttpURLConnection p = (HttpURLConnection) new URL(ZRODLA[i].url()).openConnection();
                p.setConnectTimeout(15000); p.setReadTimeout(30000); p.setRequestProperty("User-Agent", "Ostoja");
                try (InputStream w = p.getInputStream(); FileOutputStream z = new FileOutputStream(nowy)) {
                    byte[] b = new byte[1 << 16]; long razem = 0;
                    for (int n; (n = w.read(b)) > 0; ) { razem += n; if (razem > 40_000_000L) throw new IOException("za duża"); z.write(b, 0, n); }
                } finally { p.disconnect(); }
                try (InputStream w = new FileInputStream(nowy)) { ustaw(i, rozbierz(w)); }
                if (!nowy.renameTo(f)) throw new IOException("zapis");
            } catch (IOException e) { nowy.delete(); }
        }
    }
}
