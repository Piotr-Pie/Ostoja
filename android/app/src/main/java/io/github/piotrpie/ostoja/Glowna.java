package io.github.piotrpie.ostoja;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.Icon;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.text.TextUtils;
import android.util.Rational;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.URLUtil;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.OptIn;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.ExperimentalGeckoViewApi;
import org.mozilla.geckoview.GeckoPreferenceController;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoSessionSettings;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.MediaSession;
import org.mozilla.geckoview.StorageController;
import org.mozilla.geckoview.WebExtension;
import org.mozilla.geckoview.WebExtensionController;
import org.mozilla.geckoview.WebRequestError;
import org.mozilla.geckoview.WebResponse;

/** Okno przeglądarki: strona u góry, jeden pasek na dole, pod kciukiem. */
public final class Glowna extends Activity {
    static final String STRONY = "resource://android/assets/strony/";
    private static final String NOWA = STRONY + "nowa.html", POLECENIE = "https://ostoja.invalid/";
    private static final String UBO = "uBlock0@raymondhill.net", POMOC = "pomoc@ostoja", GRAJ = "io.github.piotrpie.ostoja.GRAJ";
    private static final int NARAZ = 5; // tyle stron działa naraz, reszta śpi i nie zajmuje pamięci
    private static final int PLIKI = 1, ZGODY = 2;

    private final List<Karta> karty = new ArrayList<>();
    private final Handler glowny = new Handler(Looper.getMainLooper());
    private final ExecutorService tlo = Executors.newCachedThreadPool();
    private Karta akt;
    private GeckoRuntime silnik;
    private WebExtension ubo, pomoc;
    private Ochrona ochrona;
    private Okna okna;
    private SharedPreferences ust;

    private LinearLayout korzen, pasek, szukanie;
    private GeckoView widok;
    private EditText adres;
    private ImageView zamek;
    private ImageButton bOkienko;
    private TextView bKarty;
    private ProgressBar postep;
    private boolean zatrzymana, gotowe;
    private String naStart;
    private Consumer<List<Uri>> odbiorPlikow;
    private GeckoSession.PermissionDelegate.Callback odbiorZgod;

    private final BroadcastReceiver przyciski = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (akt == null || akt.odtwarzanie == null) return;
            if (akt.gra) akt.odtwarzanie.pause(); else akt.odtwarzanie.play();
        }
    };

    int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    // ---------- start ----------

    @SuppressLint("UnspecifiedRegisterReceiverFlag")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        ust = getSharedPreferences("ustawienia", MODE_PRIVATE);
        ochrona = Ostoja.ochrona(this);
        okna = new Okna(this);
        zbuduj();
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(przyciski, new IntentFilter(GRAJ), RECEIVER_NOT_EXPORTED);
        else registerReceiver(przyciski, new IntentFilter(GRAJ));
        naStart = zIntencji(getIntent());
        silnik = Ostoja.silnik(this);
        silnik.setDelegate(this::finishAndRemoveTask);
        najpierwHttps();
        przygotujDodatki();
    }

    @OptIn(markerClass = ExperimentalGeckoViewApi.class)
    private static void najpierwHttps() { GeckoPreferenceController.setGeckoPref("dom.security.https_first", true, GeckoPreferenceController.PREF_BRANCH_USER); }

    private void przygotujDodatki() {
        WebExtensionController w = silnik.getWebExtensionController();
        w.setPromptDelegate(new WebExtensionController.PromptDelegate() {
            @Override public GeckoResult<WebExtension.PermissionPromptResponse> onInstallPromptRequest(WebExtension e, String[] p, String[] o, String[] d) {
                boolean tak = UBO.equals(e.id);
                return GeckoResult.fromValue(new WebExtension.PermissionPromptResponse(tak, tak, false));
            }
            @Override public GeckoResult<AllowOrDeny> onUpdatePrompt(WebExtension e, String[] p, String[] o, String[] d) {
                return UBO.equals(e.id) ? GeckoResult.allow() : GeckoResult.deny();
            }
        });
        // Strony otwieramy dopiero z działającą blokadą reklam, ale nigdy nie czekamy w nieskończoność.
        glowny.postDelayed(this::otworzStart, 8000);
        w.ensureBuiltIn("resource://android/assets/pomoc/", POMOC).then((e) -> { pomoc = e; return w.list(); }).then((l) -> {
            for (WebExtension e : l) if (UBO.equals(e.id)) return GeckoResult.fromValue(e);
            return zainstalujBlokade(w);
        }).accept((e) -> {
            ubo = e; otworzStart();
            if (System.currentTimeMillis() - ust.getLong("ubo", 0) > 86_400_000L) {
                ust.edit().putLong("ubo", System.currentTimeMillis()).apply();
                w.update(e).accept((n) -> { if (n != null) ubo = n; }, (x) -> { });
            }
        }, (x) -> { android.util.Log.e("Ostoja", "dodatki", x); komunikat("Blokada reklam nie wystartowała"); otworzStart(); });
    }

    private GeckoResult<WebExtension> zainstalujBlokade(WebExtensionController w) {
        GeckoResult<String> plik = new GeckoResult<>();
        tlo.execute(() -> {
            File f = new File(getFilesDir(), "ublock.xpi");
            try (InputStream we = getAssets().open("ublock.xpi"); OutputStream wy = new FileOutputStream(f)) { kopiuj(we, wy); plik.complete("file://" + f.getPath()); }
            catch (IOException e) { plik.completeExceptionally(e); }
        });
        return plik.then((p) -> w.install(p, WebExtensionController.INSTALLATION_METHOD_FROM_FILE));
    }

    private void otworzStart() {
        if (gotowe || isDestroyed()) return;
        gotowe = true;
        try {
            JSONArray l = new JSONArray(new String(Files.readAllBytes(plikKart().toPath()), StandardCharsets.UTF_8));
            for (int i = 0; i < l.length(); i++) {
                JSONObject o = l.getJSONObject(i);
                Karta k = nowa();
                k.url = o.getString("url"); k.tytul = o.optString("tytul"); k.uzyta = o.optLong("uzyta");
                if (o.has("stan")) k.stan = GeckoSession.SessionState.fromString(o.getString("stan"));
            }
        } catch (IOException | JSONException | RuntimeException e) { karty.clear(); }
        if (naStart != null) { otworz(naStart); naStart = null; }
        else if (karty.isEmpty()) otworz(null);
        else przelacz(Collections.max(karty, (a, b) -> Long.compare(a.uzyta, b.uzyta)));
    }

    private File plikKart() { return new File(getFilesDir(), "karty.json"); }

    private void zapiszKarty() {
        if (!gotowe) return;
        JSONArray l = new JSONArray();
        for (Karta k : karty) {
            if (k.wewnetrzna()) continue;
            try { JSONObject o = new JSONObject().put("url", k.url).put("tytul", k.tytul).put("uzyta", k.uzyta); if (k.stan != null) o.put("stan", k.stan.toString()); l.put(o); } catch (JSONException ignored) { }
        }
        byte[] d = l.toString().getBytes(StandardCharsets.UTF_8);
        File f = plikKart(), n = new File(f.getPath() + ".nowy");
        try { Files.write(n.toPath(), d); if (!n.renameTo(f)) n.delete(); } catch (IOException ignored) { }
    }

    private String zIntencji(Intent i) {
        if (i == null) return null;
        if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null && URLUtil.isNetworkUrl(i.getDataString())) return i.getDataString();
        String t = Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : null;
        if (t == null || t.trim().isEmpty()) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("https?://\\S+").matcher(t);
        return m.find() ? m.group() : Adres.z(t);
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String u = zIntencji(i);
        if (u == null) return;
        if (gotowe) otworz(u); else naStart = u;
    }

    // ---------- wygląd ----------

    private void zbuduj() {
        korzen = new LinearLayout(this);
        korzen.setOrientation(LinearLayout.VERTICAL);
        korzen.setBackgroundColor(getColor(R.color.tlo));
        widok = new GeckoView(this);
        widok.coverUntilFirstPaint(getColor(R.color.tlo));
        korzen.addView(widok, new LinearLayout.LayoutParams(-1, 0, 1));
        postep = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        postep.setProgressDrawable(getDrawable(R.drawable.postep));
        postep.setVisibility(View.INVISIBLE);
        korzen.addView(postep, new LinearLayout.LayoutParams(-1, dp(2)));
        korzen.addView(szukanie = pasekSzukania());

        pasek = new LinearLayout(this);
        pasek.setGravity(Gravity.CENTER_VERTICAL);
        pasek.setPadding(dp(4), dp(6), dp(4), dp(6));
        pasek.addView(przycisk(R.drawable.dom, "Strona główna", (v) -> doDomu()));

        LinearLayout pole = new LinearLayout(this);
        pole.setGravity(Gravity.CENTER_VERTICAL);
        pole.setBackground(tloPola(14));
        zamek = new ImageView(this);
        zamek.setPadding(dp(12), dp(12), dp(6), dp(12));
        zamek.setOnClickListener((v) -> opisStrony());
        pole.addView(zamek, new LinearLayout.LayoutParams(dp(36), dp(46)));
        adres = new EditText(this);
        adres.setBackground(null);
        adres.setHint("Szukaj lub wpisz adres");
        adres.setHintTextColor(getColor(R.color.opis));
        adres.setTextColor(getColor(R.color.tekst));
        adres.setTextSize(16);
        adres.setPadding(dp(4), 0, dp(12), 0);
        adres.setSingleLine(true);
        adres.setSelectAllOnFocus(true);
        adres.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        adres.setImeOptions(EditorInfo.IME_ACTION_GO | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        adres.setOnFocusChangeListener((v, jest) -> {
            if (jest) { adres.setText(akt == null || akt.wewnetrzna() ? "" : akt.url); adres.post(adres::selectAll); } else odswiezPasek();
        });
        adres.setOnEditorActionListener((v, a, e) -> {
            if (e != null && e.getAction() != KeyEvent.ACTION_DOWN) return true;
            String t = adres.getText().toString();
            schowajKlawiature();
            if (!t.trim().isEmpty()) idz(Adres.z(t));
            return true;
        });
        pole.addView(adres, new LinearLayout.LayoutParams(0, dp(46), 1));
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(0, dp(46), 1);
        pasek.addView(pole, pp);

        bOkienko = przycisk(R.drawable.okienko, "Film w małym okienku", (v) -> okienko());
        bOkienko.setVisibility(View.GONE);
        pasek.addView(bOkienko);
        FrameLayout fk = new FrameLayout(this);
        fk.addView(przycisk(R.drawable.karty, "Otwarte strony", (v) -> pokazKarty()));
        bKarty = new TextView(this);
        bKarty.setTextSize(11); bKarty.setTextColor(getColor(R.color.tekst)); bKarty.setGravity(Gravity.CENTER);
        bKarty.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        fk.addView(bKarty, new FrameLayout.LayoutParams(-1, -1));
        pasek.addView(fk, new LinearLayout.LayoutParams(dp(46), dp(48)));
        pasek.addView(przycisk(R.drawable.menu, "Menu", (v) -> pokazMenu()));
        korzen.addView(pasek);
        setContentView(korzen);
        boolean noc = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        getWindow().setStatusBarColor(getColor(R.color.tlo)); getWindow().setNavigationBarColor(getColor(R.color.tlo));
        getWindow().getDecorView().setSystemUiVisibility(noc ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        korzen.setOnApplyWindowInsetsListener((v, w) -> {
            boolean pelny = akt != null && akt.pelnyEkran || isInPictureInPictureMode();
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                if (pelny) v.setPadding(0, 0, 0, 0); else v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            if (pelny) v.setPadding(0, 0, 0, 0);
            else v.setPadding(w.getSystemWindowInsetLeft(), w.getSystemWindowInsetTop(), w.getSystemWindowInsetRight(), w.getSystemWindowInsetBottom());
            return w.consumeSystemWindowInsets();
        });
    }

    private GradientDrawable tloPola(float r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(getColor(R.color.pole)); g.setCornerRadius(dp(r));
        return g;
    }

    private RippleDrawable nacisk(float r) {
        GradientDrawable m = new GradientDrawable(); m.setColor(0xFFFFFFFF); m.setCornerRadius(dp(r));
        return new RippleDrawable(android.content.res.ColorStateList.valueOf(getColor(R.color.opis) & 0x33FFFFFF), null, m);
    }

    private ImageButton przycisk(int ikona, String opis, View.OnClickListener k) {
        ImageButton b = new ImageButton(this);
        b.setImageResource(ikona); b.setContentDescription(opis); b.setTooltipText(opis); b.setBackground(nacisk(14)); b.setOnClickListener(k);
        b.setLayoutParams(new FrameLayout.LayoutParams(dp(46), dp(48)));
        return b;
    }

    private void odswiezPasek() {
        if (akt == null) return;
        if (!adres.hasFocus()) adres.setText(akt.wewnetrzna() ? "" : Adres.krotki(akt.url));
        boolean w = akt.wewnetrzna();
        zamek.setVisibility(w ? View.GONE : View.VISIBLE);
        adres.setPadding(w ? dp(16) : dp(4), 0, dp(12), 0);
        zamek.setImageResource(akt.szyfrowana ? R.drawable.zamek : R.drawable.uwaga);
        zamek.setContentDescription(akt.szyfrowana ? "Połączenie szyfrowane" : "Połączenie bez szyfrowania");
        bOkienko.setVisibility(akt.film ? View.VISIBLE : View.GONE);
        bKarty.setText(String.valueOf(karty.size()));
    }

    private void schowajKlawiature() {
        adres.clearFocus();
        widok.requestFocus();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(korzen.getWindowToken(), 0);
    }

    void komunikat(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_SHORT).show()); }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        boolean noc = (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (noc != getSharedPreferences("okno", MODE_PRIVATE).getBoolean("noc", noc)) { zapiszKarty(); recreateBezpiecznie(); }
        getSharedPreferences("okno", MODE_PRIVATE).edit().putBoolean("noc", noc).apply();
    }

    /** Zmiana motywu: układ budujemy od nowa, otwarte strony zostają. */
    private void recreateBezpiecznie() {
        widok.releaseSession();
        setTheme(R.style.Motyw);
        zbuduj();
        if (akt != null && akt.sesja != null) widok.setSession(akt.sesja);
        odswiezPasek();
    }

    // ---------- karty ----------

    private Karta nowa() { Karta k = new Karta(); k.uzyta = System.currentTimeMillis(); karty.add(k); return k; }

    private void utworzSesje(Karta k) {
        k.sesja = new GeckoSession(new GeckoSessionSettings.Builder()
            .useTrackingProtection(ubo == null || ubo.metaData.enabled)
            .userAgentMode(k.komputer ? GeckoSessionSettings.USER_AGENT_MODE_DESKTOP : GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
            .viewportMode(k.komputer ? GeckoSessionSettings.VIEWPORT_MODE_DESKTOP : GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
            .build());
        podlacz(k);
    }

    void otworz(String url) {
        if (akt != null && akt.sesja != null && akt.url.startsWith(NOWA)) { if (url != null) laduj(akt, url); return; } // pusta strona już czeka
        Karta k = nowa();
        utworzSesje(k);
        k.sesja.open(silnik);
        przelacz(k);
        laduj(k, url == null ? nowaKarta() : url);
    }

    private void przelacz(Karta k) {
        if (akt != null && akt != k) {
            if (akt.pelnyEkran && akt.sesja != null) akt.sesja.exitFullScreen();
            if (akt.sesja != null) akt.sesja.setActive(false);
        }
        akt = k; k.uzyta = System.currentTimeMillis();
        widok.releaseSession();
        boolean spala = k.sesja == null;
        if (spala) { utworzSesje(k); k.sesja.open(silnik); }
        widok.setSession(k.sesja);
        k.sesja.setActive(true);
        silnik.getWebExtensionController().setTabActive(k.sesja, true);
        if (spala) { if (k.stan != null) k.sesja.restoreState(k.stan); else laduj(k, k.url.isEmpty() ? nowaKarta() : k.url); }
        odswiezPasek();
        uspijStare();
    }

    private void uspijStare() {
        List<Karta> l = new ArrayList<>();
        for (Karta k : karty) if (k.sesja != null && k != akt && !k.gra) l.add(k);
        l.sort((a, b) -> Long.compare(b.uzyta, a.uzyta));
        for (int i = NARAZ - 1; i < l.size(); i++) uspij(l.get(i));
    }

    private void uspij(Karta k) { if (k.sesja == null) return; k.sesja.close(); k.sesja = null; k.port = null; k.odtwarzanie = null; k.film = k.gra = false; }

    private void zamknij(Karta k) {
        int i = karty.indexOf(k);
        karty.remove(k);
        if (k == akt) { widok.releaseSession(); akt = null; }
        uspij(k);
        if (akt == null) { if (karty.isEmpty()) otworz(null); else przelacz(karty.get(Math.max(0, Math.min(i, karty.size() - 1)))); }
        odswiezPasek();
    }

    private void zamknijWszystkie() {
        widok.releaseSession(); akt = null;
        for (Karta k : karty) uspij(k);
        karty.clear();
    }

    private void laduj(Karta k, String u) { k.sesja.loadUri(u); }
    private void idz(String u) { if (akt == null) naStart = u; else laduj(akt, u); }
    private void doDomu() { if (akt != null) { schowajKlawiature(); laduj(akt, nowaKarta()); } }

    private String nowaKarta() {
        JSONArray l = new JSONArray();
        for (String[] z : zakladki()) l.put(new JSONArray().put(z[0]).put(z[1]));
        return NOWA + "#" + Uri.encode(l.toString());
    }

    String nazwaStrony(GeckoSession s) { for (Karta k : karty) if (k.sesja == s) return Adres.krotki(k.url); return "Strona"; }

    // ---------- to, co mówi strona ----------

    private void podlacz(Karta k) {
        GeckoSession s = k.sesja;
        s.setPromptDelegate(okna);
        if (pomoc != null) s.getWebExtensionController().setMessageDelegate(pomoc, new WebExtension.MessageDelegate() {
            @Override public void onConnect(WebExtension.Port p) {
                if (!p.sender.isTopLevel()) { p.disconnect(); return; }
                k.port = p;
                p.setDelegate(new WebExtension.PortDelegate() {
                    @Override public void onPortMessage(Object m, WebExtension.Port q) {
                        if (q != k.port || !(m instanceof JSONObject o) || !"film".equals(o.optString("co"))) return;
                        k.film = o.optBoolean("jest"); k.gra = o.optBoolean("gra"); k.szer = o.optInt("w"); k.wys = o.optInt("h");
                        if (k == akt) { odswiezPasek(); if (isInPictureInPictureMode()) setPictureInPictureParams(parametry(k)); }
                    }
                    @Override public void onDisconnect(WebExtension.Port q) { if (q == k.port) { k.port = null; k.film = k.gra = false; if (k == akt) odswiezPasek(); } }
                });
            }
        }, "ostoja");

        s.setNavigationDelegate(new GeckoSession.NavigationDelegate() {
            @Override public void onLocationChange(GeckoSession g, String u, List<GeckoSession.PermissionDelegate.ContentPermission> p, Boolean gest) {
                if (u == null || u.equals("about:blank")) return;
                k.url = u; k.film = k.gra = false;
                if (k.wewnetrzna()) k.szyfrowana = true;
                if (k == akt) odswiezPasek();
            }
            @Override public void onCanGoBack(GeckoSession g, boolean m) { k.wstecz = m; }
            @Override public void onCanGoForward(GeckoSession g, boolean m) { k.dalej = m; }

            @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession g, LoadRequest r) {
                String u = r.uri;
                if (u.startsWith(POLECENIE)) { if (k.wewnetrzna()) glowny.post(() -> polecenie(k, Uri.parse(u))); return GeckoResult.deny(); }
                String sch = String.valueOf(Uri.parse(u).getScheme()).toLowerCase(java.util.Locale.ROOT);
                switch (sch) {
                    case "http": case "https": return sprawdz(k, u, true);
                    case "resource": return r.isDirectNavigation || k.wewnetrzna() ? GeckoResult.allow() : GeckoResult.deny();
                    case "about": case "blob": case "data": case "moz-extension": case "view-source": case "javascript": return GeckoResult.allow();
                    default: innyProgram(k, u, r.hasUserGesture); return GeckoResult.deny();
                }
            }
            @Override public GeckoResult<AllowOrDeny> onSubframeLoadRequest(GeckoSession g, LoadRequest r) {
                return URLUtil.isNetworkUrl(r.uri) ? sprawdz(k, r.uri, false) : GeckoResult.allow();
            }
            @Override public GeckoResult<GeckoSession> onNewSession(GeckoSession g, String u) {
                Karta n = nowa();
                utworzSesje(n);
                glowny.post(() -> { if (karty.contains(n)) przelaczNowa(n); });
                return GeckoResult.fromValue(n.sesja);
            }
            @Override public GeckoResult<String> onLoadError(GeckoSession g, String u, WebRequestError e) {
                k.nieudana = u == null ? "" : u;
                return GeckoResult.fromValue(STRONY + "blad.html#" + parametry("powod", blad(e), "adres", u == null ? "" : Adres.krotki(u)));
            }
        });

        s.setProgressDelegate(new GeckoSession.ProgressDelegate() {
            @Override public void onPageStart(GeckoSession g, String u) { if (k == akt) { postep.setProgress(5); postep.setVisibility(View.VISIBLE); } }
            @Override public void onProgressChange(GeckoSession g, int p) { if (k == akt) postep.setProgress(p, true); }
            @Override public void onPageStop(GeckoSession g, boolean ok) { if (k == akt) postep.setVisibility(View.INVISIBLE); }
            @Override public void onSecurityChange(GeckoSession g, SecurityInformation i) { k.szyfrowana = i.isSecure || k.wewnetrzna(); if (k == akt) odswiezPasek(); }
            @Override public void onSessionStateChange(GeckoSession g, GeckoSession.SessionState st) { k.stan = st; }
        });

        s.setContentDelegate(new GeckoSession.ContentDelegate() {
            @Override public void onTitleChange(GeckoSession g, String t) { k.tytul = t == null ? "" : t; }
            @Override public void onCloseRequest(GeckoSession g) { if (karty.contains(k)) zamknij(k); }
            @Override public void onFullScreen(GeckoSession g, boolean tak) { k.pelnyEkran = tak; if (k == akt) pelnyEkran(tak); }
            @Override public void onContextMenu(GeckoSession g, int x, int y, ContextElement e) { menuLinku(e); }
            @Override public void onExternalResponse(GeckoSession g, WebResponse r) { pobierz(r); }
            @Override public void onCrash(GeckoSession g) { wskrzes(k); }
            @Override public void onKill(GeckoSession g) { wskrzes(k); }
        });

        s.setMediaSessionDelegate(new MediaSession.Delegate() {
            @Override public void onActivated(GeckoSession g, MediaSession m) { k.odtwarzanie = m; }
            @Override public void onDeactivated(GeckoSession g, MediaSession m) { k.odtwarzanie = null; }
        });

        s.setPermissionDelegate(new GeckoSession.PermissionDelegate() {
            @Override public void onAndroidPermissionsRequest(GeckoSession g, String[] p, Callback c) { zgodySystemu(p, c); }
            @Override public GeckoResult<Integer> onContentPermissionRequest(GeckoSession g, ContentPermission p) {
                switch (p.permission) {
                    case PERMISSION_AUTOPLAY_INAUDIBLE: case PERMISSION_MEDIA_KEY_SYSTEM_ACCESS: return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
                    case PERMISSION_GEOLOCATION: return zapytaj(p.uri, "chce znać Twoje położenie.");
                    case PERMISSION_STORAGE_ACCESS: return zapytaj(p.thirdPartyOrigin == null ? p.uri : p.thirdPartyOrigin, "chce użyć swoich ciasteczek na tej stronie. Zwykle potrzebne przy logowaniu.");
                    case PERMISSION_LOCAL_DEVICE_ACCESS: case PERMISSION_LOCAL_NETWORK_ACCESS: return zapytaj(p.uri, "chce połączyć się z urządzeniami w Twojej sieci domowej.");
                    default: return GeckoResult.fromValue(ContentPermission.VALUE_DENY); // także powiadomienia: najczęstsza droga spamu
                }
            }
            @Override public void onMediaPermissionRequest(GeckoSession g, String u, MediaSource[] v, MediaSource[] a, MediaCallback c) {
                MediaSource kam = v == null || v.length == 0 ? null : v[0], mik = a == null || a.length == 0 ? null : a[0];
                String co = kam != null && mik != null ? "kamery i mikrofonu" : kam != null ? "kamery" : "mikrofonu";
                pytanie(Adres.krotki(u) + " chce użyć " + co + ".", "Pozwól", () -> c.grant(kam, mik), c::reject);
            }
            private GeckoResult<Integer> zapytaj(String u, String co) {
                GeckoResult<Integer> r = new GeckoResult<>();
                pytanie(Adres.krotki(u) + " " + co, "Pozwól", () -> r.complete(ContentPermission.VALUE_ALLOW), () -> r.complete(ContentPermission.VALUE_DENY));
                return r;
            }
        });
    }

    /** Nowe okno strony otwiera sam silnik, my tylko je pokazujemy. */
    private void przelaczNowa(Karta n) {
        if (n.sesja != null && !n.sesja.isOpen()) { glowny.postDelayed(() -> { if (karty.contains(n)) przelaczNowa(n); }, 30); return; }
        przelacz(n);
    }

    private void wskrzes(Karta k) {
        if (k == akt) widok.releaseSession();
        uspij(k);
        if (k == akt) { akt = null; przelacz(k); komunikat("Strona przestała działać, otwieram ją ponownie"); }
    }

    private GeckoResult<AllowOrDeny> sprawdz(Karta k, String u, boolean calaStrona) {
        if (ochrona.gotowa()) return GeckoResult.fromValue(ocen(k, u, calaStrona, ochrona.sprawdz(u)));
        GeckoResult<AllowOrDeny> r = new GeckoResult<>();
        tlo.execute(() -> { Ochrona.Werdykt w = ochrona.sprawdz(u); glowny.post(() -> r.complete(ocen(k, u, calaStrona, w))); });
        return r;
    }

    private AllowOrDeny ocen(Karta k, String u, boolean calaStrona, Ochrona.Werdykt w) {
        if (w == null) return AllowOrDeny.ALLOW;
        if (calaStrona) {
            k.zatrzymana = u; k.klucz = UUID.randomUUID().toString();
            String p = parametry("powod", w.powod(), "adres", w.host(), "zrodlo", w.zrodlo(), "klucz", k.klucz);
            glowny.post(() -> { if (k.sesja != null) k.sesja.loadUri(STRONY + "zablokowana.html#" + p); });
        }
        return AllowOrDeny.DENY;
    }

    private void polecenie(Karta k, Uri u) {
        if (k.sesja == null) return;
        switch (String.valueOf(u.getPath())) {
            case "/szukaj": { String q = u.getQueryParameter("q"); if (q != null && !q.trim().isEmpty()) laduj(k, Adres.z(q)); break; }
            case "/wroc": if (k.wstecz) k.sesja.goBack(); else laduj(k, nowaKarta()); break;
            case "/ponow": if (!k.nieudana.isEmpty()) laduj(k, k.nieudana); break;
            case "/mimo":
                if (!k.klucz.isEmpty() && k.klucz.equals(u.getQueryParameter("k"))) { k.klucz = ""; ochrona.przepusc(Ochrona.host(k.zatrzymana)); laduj(k, k.zatrzymana); }
                break;
            default:
        }
    }

    private static String parametry(String... p) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < p.length; i += 2) b.append(i == 0 ? "" : "&").append(p[i]).append('=').append(Uri.encode(p[i + 1]));
        return b.toString();
    }

    private static String blad(WebRequestError e) {
        switch (e.code) {
            case WebRequestError.ERROR_UNKNOWN_HOST: return "Nie ma strony o takim adresie. Sprawdź, czy nie ma literówki.";
            case WebRequestError.ERROR_OFFLINE: return "Telefon nie ma teraz internetu.";
            case WebRequestError.ERROR_NET_TIMEOUT: case WebRequestError.ERROR_CONNECTION_REFUSED: case WebRequestError.ERROR_NET_RESET: case WebRequestError.ERROR_NET_INTERRUPT: return "Strona nie odpowiada. Spróbuj za chwilę.";
            case WebRequestError.ERROR_SECURITY_BAD_CERT: case WebRequestError.ERROR_BAD_HSTS_CERT: case WebRequestError.ERROR_SECURITY_SSL: return "Strona nie potrafi potwierdzić, że jest prawdziwa. Ktoś może podsłuchiwać połączenie, więc jej nie otwieramy.";
            default: return "Coś poszło nie tak po stronie tej witryny lub połączenia.";
        }
    }

    private void innyProgram(Karta k, String u, boolean gest) {
        if (u.startsWith("intent:")) { // strony tak namawiają na swoją aplikację; zostajemy w przeglądarce
            try { String z = Intent.parseUri(u, Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url"); if (z != null && URLUtil.isNetworkUrl(z) && gest) laduj(k, z); } catch (java.net.URISyntaxException ignored) { }
            return;
        }
        String sch = Uri.parse(u).getScheme();
        if (sch == null || !gest || !java.util.Set.of("tel", "mailto", "sms", "smsto", "geo", "market", "whatsapp", "tg").contains(sch)) return;
        pytanie("Strona chce otworzyć inny program:\n" + u, "Otwórz", () -> {
            try { startActivity(new Intent("tel".equals(sch) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (ActivityNotFoundException e) { komunikat("Nie ma programu, który to otworzy"); }
        }, () -> { });
    }

    private void pytanie(String t, String tak, Runnable gdyTak, Runnable gdyNie) {
        if (isFinishing() || isDestroyed()) { gdyNie.run(); return; }
        boolean[] zgoda = {false};
        new AlertDialog.Builder(this).setMessage(t).setPositiveButton(tak, (d, i) -> { zgoda[0] = true; gdyTak.run(); }).setNegativeButton("Nie", null)
            .setOnDismissListener((d) -> { if (!zgoda[0]) gdyNie.run(); }).show();
    }

    private void zgodySystemu(String[] p, GeckoSession.PermissionDelegate.Callback c) {
        List<String> brak = new ArrayList<>();
        for (String x : p) if (checkSelfPermission(x) != PackageManager.PERMISSION_GRANTED) brak.add(x);
        if (brak.isEmpty()) { c.grant(); return; }
        if (odbiorZgod != null) odbiorZgod.reject();
        odbiorZgod = c;
        requestPermissions(brak.toArray(new String[0]), ZGODY);
    }

    @Override public void onRequestPermissionsResult(int kod, String[] p, int[] w) {
        super.onRequestPermissionsResult(kod, p, w);
        if (kod != ZGODY || odbiorZgod == null) return;
        boolean jest = false;
        for (int x : w) jest |= x == PackageManager.PERMISSION_GRANTED;
        if (jest) odbiorZgod.grant(); else odbiorZgod.reject();
        odbiorZgod = null;
    }

    // ---------- pliki ----------

    void wybierzPliki(Intent i, Consumer<List<Uri>> o) {
        if (odbiorPlikow != null) odbiorPlikow.accept(new ArrayList<>());
        odbiorPlikow = o;
        try { startActivityForResult(i, PLIKI); } catch (ActivityNotFoundException e) { odbiorPlikow = null; o.accept(new ArrayList<>()); }
    }

    @Override protected void onActivityResult(int kod, int w, Intent d) {
        super.onActivityResult(kod, w, d);
        if (kod != PLIKI || odbiorPlikow == null) return;
        Consumer<List<Uri>> o = odbiorPlikow;
        odbiorPlikow = null;
        List<Uri> l = new ArrayList<>();
        if (w == RESULT_OK && d != null) {
            if (d.getClipData() != null) for (int i = 0; i < d.getClipData().getItemCount(); i++) l.add(d.getClipData().getItemAt(i).getUri());
            else if (d.getData() != null) l.add(d.getData());
        }
        // Silnik czyta tylko zwykłe pliki, więc wybrane kopiujemy do pamięci podręcznej.
        tlo.execute(() -> {
            List<Uri> gotowe = new ArrayList<>();
            for (Uri u : l) {
                File folder = new File(getCacheDir(), "wysylane/" + UUID.randomUUID());
                String n = nazwaPliku(u);
                if (!folder.mkdirs()) continue;
                File f = new File(folder, n);
                try (InputStream we = getContentResolver().openInputStream(u); OutputStream wy = new FileOutputStream(f)) { kopiuj(we, wy); gotowe.add(Uri.fromFile(f)); } catch (IOException | RuntimeException ignored) { }
            }
            glowny.post(() -> o.accept(gotowe));
        });
    }

    private String nazwaPliku(Uri u) {
        String n = null;
        try (android.database.Cursor c = getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) n = c.getString(0); } catch (RuntimeException ignored) { }
        n = n == null ? "plik" : n.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        return n.isEmpty() || n.startsWith(".") ? "plik" + n : n;
    }

    private static void kopiuj(InputStream we, OutputStream wy) throws IOException {
        if (we == null) throw new IOException("brak danych");
        byte[] b = new byte[1 << 16];
        for (int n; (n = we.read(b)) > 0; ) wy.write(b, 0, n);
    }

    private static String naglowek(WebResponse r, String n) { for (Map.Entry<String, String> e : r.headers.entrySet()) if (e.getKey().equalsIgnoreCase(n)) return e.getValue(); return null; }

    private void pobierz(WebResponse r) {
        if (r.body == null) return;
        String typ = naglowek(r, "content-type");
        if (typ != null) typ = typ.split(";")[0].trim();
        String mime = typ == null || typ.isEmpty() ? "application/octet-stream" : typ;
        String nazwa = URLUtil.guessFileName(r.uri, naglowek(r, "content-disposition"), mime).replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        long rozmiar = -1;
        try { rozmiar = Long.parseLong(String.valueOf(naglowek(r, "content-length"))); } catch (NumberFormatException ignored) { }
        boolean program = nazwa.toLowerCase(java.util.Locale.ROOT).matches(".*\\.(apk|apks|xapk|apkm|exe|msi|bat|js|vbs|scr|jar)$");
        String t = "Pobrać plik?\n\n" + nazwa + (rozmiar > 0 ? "\n" + android.text.format.Formatter.formatShortFileSize(this, rozmiar) : "") + "\nze strony " + Adres.krotki(r.uri)
            + (program ? "\n\nUwaga: to jest program. Oszuści często podsuwają je jako aktualizację, przesyłkę albo aplikację banku. Pobierz tylko wtedy, gdy masz pewność, skąd pochodzi." : "");
        pytanie(t, program ? "Pobierz mimo to" : "Pobierz", () -> { komunikat("Pobieram " + nazwa); tlo.execute(() -> zapisz(r, nazwa, mime)); }, () -> tlo.execute(() -> { try { r.body.close(); } catch (IOException ignored) { } }));
    }

    private void zapisz(WebResponse r, String nazwa, String mime) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, nazwa); v.put(MediaStore.Downloads.MIME_TYPE, mime);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS); v.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri u = null;
        try {
            u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new IOException("brak miejsca");
            r.setReadTimeoutMillis(60_000);
            try (InputStream we = r.body; OutputStream wy = getContentResolver().openOutputStream(u)) { if (wy == null) throw new IOException("zapis"); kopiuj(we, wy); }
            v.clear(); v.put(MediaStore.Downloads.IS_PENDING, 0);
            getContentResolver().update(u, v, null, null);
            Uri gotowy = u;
            glowny.post(() -> pytanie("Pobrano: " + nazwa + "\n\nPlik jest w folderze Pobrane.", "Otwórz", () -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(gotowy, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); } catch (ActivityNotFoundException e) { komunikat("Nie ma programu, który otworzy ten plik"); }
            }, () -> { }));
        } catch (IOException | RuntimeException e) {
            if (u != null) getContentResolver().delete(u, null, null);
            komunikat("Nie udało się pobrać: " + nazwa);
        }
    }

    // ---------- film w okienku ----------

    private PictureInPictureParams parametry(Karta k) {
        Rational p = k.szer > 0 && k.wys > 0 ? new Rational(k.szer, k.wys) : new Rational(16, 9);
        if (p.floatValue() > 2.35f) p = new Rational(47, 20); else if (p.floatValue() < 0.45f) p = new Rational(9, 20);
        PendingIntent i = PendingIntent.getBroadcast(this, 0, new Intent(GRAJ).setPackage(getPackageName()), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String t = k.gra ? "Pauza" : "Odtwarzaj";
        return new PictureInPictureParams.Builder().setAspectRatio(p)
            .setActions(Collections.singletonList(new RemoteAction(Icon.createWithResource(this, k.gra ? R.drawable.pauza : R.drawable.graj), t, t, i))).build();
    }

    private void okienko() {
        if (akt == null || !akt.film || isInPictureInPictureMode()) return;
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) { komunikat("Ten telefon nie obsługuje małego okienka"); return; }
        samFilm(akt, true);
        try { if (!enterPictureInPictureMode(parametry(akt))) samFilm(akt, false); }
        catch (IllegalStateException | IllegalArgumentException e) { samFilm(akt, false); komunikat("Małe okienko jest wyłączone w ustawieniach telefonu"); }
    }

    private void samFilm(Karta k, boolean tak) {
        if (k.port == null || (tak && k.pelnyEkran)) return;
        try { k.port.postMessage(new JSONObject().put("co", "okienko").put("tak", tak)); } catch (JSONException ignored) { }
    }

    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (akt != null && akt.gra && odbiorPlikow == null && ust.getBoolean("okienko", true)) okienko();
    }

    @Override public void onPictureInPictureModeChanged(boolean tak, Configuration c) {
        super.onPictureInPictureModeChanged(tak, c);
        boolean chowaj = tak || akt != null && akt.pelnyEkran;
        pasek.setVisibility(chowaj ? View.GONE : View.VISIBLE);
        postep.setVisibility(chowaj ? View.GONE : View.INVISIBLE);
        if (tak) szukanie.setVisibility(View.GONE);
        korzen.requestApplyInsets();
        if (tak || akt == null) return;
        samFilm(akt, false);
        if (zatrzymana) zatrzymajFilm(); // okienko zamknięto krzyżykiem
    }

    private void zatrzymajFilm() { if (akt != null && akt.gra && akt.odtwarzanie != null) akt.odtwarzanie.pause(); }

    private void pelnyEkran(boolean tak) {
        if (isInPictureInPictureMode()) return;
        pasek.setVisibility(tak ? View.GONE : View.VISIBLE);
        postep.setVisibility(tak ? View.GONE : View.INVISIBLE);
        setRequestedOrientation(tak && akt.szer > akt.wys ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        Window o = getWindow();
        WindowManager.LayoutParams lp = o.getAttributes();
        lp.layoutInDisplayCutoutMode = tak ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
        o.setAttributes(lp);
        if (tak) o.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else o.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = o.getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (tak) c.hide(WindowInsets.Type.systemBars()); else c.show(WindowInsets.Type.systemBars());
            }
        } else o.getDecorView().setSystemUiVisibility(tak ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : 0);
        korzen.requestApplyInsets();
    }

    // ---------- życie okna ----------

    @Override protected void onStart() { super.onStart(); zatrzymana = false; if (akt != null && akt.sesja != null) akt.sesja.setActive(true); }

    @Override protected void onStop() {
        super.onStop();
        zatrzymana = true;
        if (!isInPictureInPictureMode()) zatrzymajFilm();
        if (akt != null && akt.sesja != null && !isInPictureInPictureMode()) akt.sesja.setActive(false);
        zapiszKarty();
    }

    @Override protected void onDestroy() {
        unregisterReceiver(przyciski);
        glowny.removeCallbacksAndMessages(null);
        widok.releaseSession();
        for (Karta k : karty) uspij(k);
        tlo.shutdown();
        super.onDestroy();
    }

    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (adres.hasFocus()) { schowajKlawiature(); return; }
        if (szukanie.getVisibility() == View.VISIBLE) { zamknijSzukanie(); return; }
        if (akt == null) { super.onBackPressed(); return; }
        if (akt.pelnyEkran) { akt.sesja.exitFullScreen(); return; }
        if (akt.wstecz) { akt.sesja.goBack(); return; }
        if (!akt.url.startsWith(NOWA)) { doDomu(); return; }
        if (karty.size() > 1) { zamknij(akt); return; }
        moveTaskToBack(true);
    }

    // ---------- menu, karty i zakładki ----------

    private Dialog arkusz(LinearLayout l) {
        Dialog d = new Dialog(this);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(10), dp(12), dp(10), dp(16));
        ScrollView s = new ScrollView(this);
        s.setBackground(gora());
        s.addView(l);
        d.setContentView(s);
        Window o = d.getWindow();
        if (o != null) {
            o.setBackgroundDrawable(null); o.setGravity(Gravity.BOTTOM); o.setLayout(-1, -2);
            o.setWindowAnimations(android.R.style.Animation_InputMethod);
            s.setOnApplyWindowInsetsListener((v, w) -> { v.setPadding(0, 0, 0, w.getSystemWindowInsetBottom()); return w; });
        }
        return d;
    }

    private GradientDrawable gora() { GradientDrawable g = new GradientDrawable(); g.setColor(getColor(R.color.tlo)); float r = dp(22); g.setCornerRadii(new float[] {r, r, r, r, 0, 0, 0, 0}); return g; }

    private LinearLayout wiersz(LinearLayout l, String t, String opis, Runnable co) {
        LinearLayout w = new LinearLayout(this);
        w.setGravity(Gravity.CENTER_VERTICAL); w.setMinimumHeight(dp(54)); w.setPadding(dp(14), dp(7), dp(8), dp(7)); w.setBackground(nacisk(14));
        LinearLayout n = new LinearLayout(this);
        n.setOrientation(LinearLayout.VERTICAL);
        n.addView(napis(t, 16.5f, R.color.tekst));
        if (opis != null) n.addView(napis(opis, 13.5f, R.color.opis));
        w.addView(n, new LinearLayout.LayoutParams(0, -2, 1));
        w.setOnClickListener((v) -> co.run());
        l.addView(w);
        return w;
    }

    private TextView napis(String t, float r, int kolor) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(r); v.setTextColor(getColor(kolor)); v.setMaxLines(2); v.setEllipsize(TextUtils.TruncateAt.END);
        return v;
    }

    private void przelacznik(LinearLayout l, String t, String opis, boolean stan, Consumer<Boolean> co) {
        Switch p = new Switch(this);
        p.setChecked(stan); p.setContentDescription(t);
        LinearLayout w = wiersz(l, t, opis, p::toggle);
        p.setOnCheckedChangeListener((v, tak) -> co.accept(tak));
        w.addView(p);
    }

    private void pokazMenu() {
        if (akt == null) return;
        Karta k = akt;
        LinearLayout l = new LinearLayout(this);
        Dialog d = arkusz(l);
        boolean strona = !k.wewnetrzna();
        wiersz(l, "Nowa strona", null, () -> { d.dismiss(); otworz(null); });
        if (strona) {
            boolean jest = zakladki().stream().anyMatch((z) -> z[1].equals(k.url));
            wiersz(l, jest ? "Usuń z zakładek" : "Dodaj do zakładek", null, () -> { d.dismiss(); if (jest) usunZakladke(k.url); else dodajZakladke(k); });
        }
        wiersz(l, "Zakładki", null, () -> { d.dismiss(); pokazZakladki(); });
        if (strona) {
            wiersz(l, "Odśwież", null, () -> { d.dismiss(); if (k.sesja != null) k.sesja.reload(); });
            if (k.dalej) wiersz(l, "Dalej", null, () -> { d.dismiss(); if (k.sesja != null) k.sesja.goForward(); });
            wiersz(l, "Udostępnij", null, () -> { d.dismiss(); udostepnij(k.url); });
            wiersz(l, "Znajdź na stronie", null, () -> { d.dismiss(); szukanie.setVisibility(View.VISIBLE); szukanie.getChildAt(0).requestFocus(); getSystemService(InputMethodManager.class).showSoftInput(szukanie.getChildAt(0), 0); });
            przelacznik(l, "Wersja na komputer", null, k.komputer, (tak) -> {
                d.dismiss(); k.komputer = tak;
                k.sesja.getSettings().setUserAgentMode(tak ? GeckoSessionSettings.USER_AGENT_MODE_DESKTOP : GeckoSessionSettings.USER_AGENT_MODE_MOBILE);
                k.sesja.getSettings().setViewportMode(tak ? GeckoSessionSettings.VIEWPORT_MODE_DESKTOP : GeckoSessionSettings.VIEWPORT_MODE_MOBILE);
                k.sesja.reload();
            });
        }
        if (ubo != null) przelacznik(l, "Blokada reklam", "Także na YouTube", ubo.metaData.enabled, (tak) -> {
            WebExtensionController w = silnik.getWebExtensionController();
            (tak ? w.enable(ubo, WebExtensionController.EnableSource.USER) : w.disable(ubo, WebExtensionController.EnableSource.USER)).accept((e) -> {
                ubo = e;
                // Silnik ma drugą, własną blokadę śledzenia: wyłączamy i włączamy obie razem.
                for (Karta x : karty) if (x.sesja != null) x.sesja.getSettings().setUseTrackingProtection(tak);
                if (strona && k.sesja != null) k.sesja.reload(GeckoSession.LOAD_FLAGS_BYPASS_CACHE);
            }, (e) -> komunikat("Nie udało się zmienić"));
        });
        przelacznik(l, "Film w okienku", "Gdy wychodzisz z Ostoi, film gra dalej na wierzchu", ust.getBoolean("okienko", true), (tak) -> ust.edit().putBoolean("okienko", tak).apply());
        wiersz(l, "Wyczyść dane", "Historia, ciasteczka i zalogowania", () -> { d.dismiss(); wyczysc(); });
        wiersz(l, "O programie", null, () -> { d.dismiss(); oProgramie(); });
        d.show();
    }

    private void pokazKarty() {
        LinearLayout l = new LinearLayout(this);
        Dialog d = arkusz(l);
        for (Karta k : new ArrayList<>(karty)) {
            boolean pusta = k.wewnetrzna();
            LinearLayout w = wiersz(l, pusta ? "Nowa strona" : k.tytul.isEmpty() ? Adres.krotki(k.url) : k.tytul, pusta ? null : Adres.krotki(k.url) + (k.gra ? " · gra" : ""), () -> { d.dismiss(); if (k != akt) przelacz(k); });
            if (k == akt) w.setBackground(tloPola(14));
            w.addView(przycisk(R.drawable.zamknij, "Zamknij stronę", (v) -> { l.removeView(w); zamknij(k); if (karty.size() == 1 && akt.wewnetrzna()) d.dismiss(); }));
        }
        TextView n = napis("Nowa strona", 16.5f, R.color.tlo);
        n.setGravity(Gravity.CENTER); n.setTypeface(null, android.graphics.Typeface.BOLD); n.setPadding(0, dp(14), 0, dp(14));
        GradientDrawable g = new GradientDrawable(); g.setColor(getColor(R.color.akcent)); g.setCornerRadius(dp(14)); n.setBackground(g);
        n.setOnClickListener((v) -> { d.dismiss(); otworz(null); });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.setMargins(dp(4), dp(10), dp(4), 0);
        l.addView(n, p);
        if (karty.size() > 2) wiersz(l, "Zamknij wszystkie", null, () -> { d.dismiss(); zamknijWszystkie(); otworz(null); });
        d.show();
        if (l.getParent() instanceof ScrollView s) s.post(() -> s.fullScroll(View.FOCUS_DOWN)); // najnowsze strony są na dole
    }

    private List<String[]> zakladki() {
        List<String[]> w = new ArrayList<>();
        String t = ust.getString("zakladki", "[[\"YouTube\",\"https://m.youtube.com/\"],[\"Google\",\"https://www.google.com/\"],[\"Wikipedia\",\"https://pl.m.wikipedia.org/\"]]");
        try { JSONArray l = new JSONArray(t); for (int i = 0; i < l.length(); i++) w.add(new String[] {l.getJSONArray(i).getString(0), l.getJSONArray(i).getString(1)}); } catch (JSONException ignored) { }
        return w;
    }

    private void zapiszZakladki(List<String[]> z) {
        JSONArray l = new JSONArray();
        for (String[] x : z) l.put(new JSONArray().put(x[0]).put(x[1]));
        ust.edit().putString("zakladki", l.toString()).apply();
    }

    private void dodajZakladke(Karta k) {
        List<String[]> z = zakladki();
        z.add(new String[] {k.tytul.isEmpty() ? Adres.krotki(k.url) : k.tytul, k.url});
        zapiszZakladki(z); komunikat("Dodano do zakładek");
    }

    private void usunZakladke(String u) { List<String[]> z = zakladki(); z.removeIf((x) -> x[1].equals(u)); zapiszZakladki(z); komunikat("Usunięto z zakładek"); }

    private void pokazZakladki() {
        LinearLayout l = new LinearLayout(this);
        Dialog d = arkusz(l);
        List<String[]> z = zakladki();
        if (z.isEmpty()) wiersz(l, "Nie masz jeszcze zakładek", "Otwórz stronę, a potem Menu i „Dodaj do zakładek”", d::dismiss);
        for (String[] x : z) {
            LinearLayout w = wiersz(l, x[0], Adres.krotki(x[1]), () -> { d.dismiss(); idz(x[1]); });
            w.addView(przycisk(R.drawable.zamknij, "Usuń zakładkę", (v) -> { usunZakladke(x[1]); l.removeView(w); }));
        }
        d.show();
    }

    private void menuLinku(GeckoSession.ContentDelegate.ContextElement e) {
        String link = e.linkUri, obraz = e.type == GeckoSession.ContentDelegate.ContextElement.TYPE_IMAGE ? e.srcUri : null, u = link != null ? link : obraz;
        if (u == null || !URLUtil.isNetworkUrl(u)) return;
        LinearLayout l = new LinearLayout(this);
        Dialog d = arkusz(l);
        Ochrona.Werdykt w = ochrona.gotowa() ? ochrona.sprawdz(u) : null;
        TextView dokad = napis((link != null ? "Link prowadzi do: " : "Obraz z: ") + Adres.krotki(u) + (w == null ? "" : "\n" + w.powod()), 14.5f, w == null ? R.color.opis : R.color.ostrzezenie);
        dokad.setMaxLines(4); dokad.setPadding(dp(14), dp(6), dp(14), dp(8));
        l.addView(dokad);
        wiersz(l, link != null ? "Otwórz jako nową stronę" : "Otwórz obraz", null, () -> { d.dismiss(); otworz(u); });
        wiersz(l, "Kopiuj adres", null, () -> { d.dismiss(); getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("adres", u)); if (Build.VERSION.SDK_INT < 33) komunikat("Skopiowano"); });
        wiersz(l, "Udostępnij", null, () -> { d.dismiss(); udostepnij(u); });
        d.show();
    }

    void udostepnij(String t) { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null)); }

    private void opisStrony() {
        if (akt == null || akt.wewnetrzna()) return;
        Uri u = Uri.parse(akt.url);
        new AlertDialog.Builder(this).setTitle(Adres.krotki(akt.url)).setMessage((akt.szyfrowana ? "Połączenie jest szyfrowane, nikt po drodze go nie podsłucha." : "Połączenie nie jest szyfrowane. Nie wpisuj tu haseł ani numeru karty.")
            + "\n\nStrony nie ma na listach oszustw. To nie daje pewności, że jest uczciwa, dlatego sprawdź, czy adres jest dokładnie taki, jak powinien:\n\n" + u.getHost()).setPositiveButton("OK", null).show();
    }

    private void wyczysc() {
        pytanie("Usunąć historię, ciasteczka i zalogowania?\n\nOtwarte strony się zamkną. Zakładki zostaną.", "Usuń", () -> {
            zamknijWszystkie();
            silnik.getStorageController().clearData(StorageController.ClearFlags.ALL).accept((x) -> { otworz(null); zapiszKarty(); komunikat("Wyczyszczono"); }, (x) -> { otworz(null); komunikat("Nie udało się wyczyścić wszystkiego"); });
        }, () -> { });
    }

    private void oProgramie() {
        String wersja = "";
        try { wersja = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException ignored) { }
        new AlertDialog.Builder(this).setTitle("Ostoja " + wersja + " (próbna)")
            .setMessage("Darmowa, otwarta przeglądarka.\n\nBazy zagrożeń: " + String.format(java.util.Locale.forLanguageTag("pl"), "%,d", ochrona.wpisy()) + " adresów. Sprawdzanie odbywa się w telefonie.\n\nSilnik: Mozilla GeckoView (MPL 2.0). Blokada reklam: uBlock Origin (GPL 3.0). Listy: CERT Polska, URLhaus, HaGeZi, Stalkerware Indicators.\n\nLicencja: GPL 3.0 lub nowsza.")
            .setPositiveButton("OK", null).setNeutralButton("Kod programu", (d, i) -> otworz("https://github.com/Piotr-Pie/Ostoja")).show();
    }

    // ---------- szukanie na stronie ----------

    private LinearLayout pasekSzukania() {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL); l.setPadding(dp(14), dp(4), dp(4), 0); l.setVisibility(View.GONE);
        EditText t = new EditText(this);
        t.setHint("Znajdź na stronie"); t.setSingleLine(true); t.setTextSize(16); t.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        TextView ile = napis("", 14, R.color.opis);
        t.setOnEditorActionListener((v, a, e) -> {
            if (akt == null || akt.sesja == null || (e != null && e.getAction() != KeyEvent.ACTION_DOWN)) return true;
            akt.sesja.getFinder().setDisplayFlags(GeckoSession.FINDER_DISPLAY_HIGHLIGHT_ALL);
            akt.sesja.getFinder().find(t.getText().toString(), GeckoSession.FINDER_FIND_FORWARD).accept((r) -> { if (r != null) ile.setText(r.found ? r.current + " z " + r.total : "Brak"); });
            return true;
        });
        l.addView(t, new LinearLayout.LayoutParams(0, dp(48), 1));
        l.addView(ile);
        l.addView(przycisk(R.drawable.zamknij, "Zamknij szukanie", (v) -> zamknijSzukanie()));
        return l;
    }

    private void zamknijSzukanie() {
        szukanie.setVisibility(View.GONE);
        if (akt != null && akt.sesja != null) akt.sesja.getFinder().clear();
        schowajKlawiature();
    }
}
