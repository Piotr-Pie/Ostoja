package io.github.piotrpie.ostoja;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.widget.EditText;
import android.widget.LinearLayout;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession;

/** Okna, o które prosi strona: pytania, listy wyboru, hasła, daty, pliki. */
final class Okna implements GeckoSession.PromptDelegate {
    private final Glowna g;
    Okna(Glowna g) { this.g = g; }

    private interface Zamkniete { void run(); }

    private AlertDialog.Builder okno(GeckoSession s, String tytul, String tresc) {
        AlertDialog.Builder b = new AlertDialog.Builder(g);
        b.setTitle(tytul == null || tytul.isEmpty() ? g.nazwaStrony(s) : tytul);
        if (tresc != null && !tresc.isEmpty()) b.setMessage(tresc);
        return b;
    }

    private void pokaz(AlertDialog.Builder b, GeckoResult<PromptResponse> r, BasePrompt p, Zamkniete z) {
        b.setOnDismissListener((d) -> { if (!p.isComplete()) { if (z != null) z.run(); else r.complete(p.dismiss()); } });
        if (g.isFinishing() || g.isDestroyed()) { r.complete(p.dismiss()); return; }
        AlertDialog d = b.show();
        p.setDelegate(new PromptInstanceDelegate() { @Override public void onPromptDismiss(BasePrompt q) { d.dismiss(); } });
    }

    @Override public GeckoResult<PromptResponse> onAlertPrompt(GeckoSession s, AlertPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        pokaz(okno(s, p.title, p.message).setPositiveButton("OK", null), r, p, null);
        return r;
    }

    @Override public GeckoResult<PromptResponse> onButtonPrompt(GeckoSession s, ButtonPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        pokaz(okno(s, p.title, p.message)
            .setPositiveButton("OK", (d, i) -> r.complete(p.confirm(ButtonPrompt.Type.POSITIVE)))
            .setNegativeButton("Anuluj", (d, i) -> r.complete(p.confirm(ButtonPrompt.Type.NEGATIVE))), r, p, null);
        return r;
    }

    @Override public GeckoResult<PromptResponse> onTextPrompt(GeckoSession s, TextPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        EditText t = pole(p.defaultValue, null, false);
        pokaz(okno(s, p.title, p.message).setView(ramka(t))
            .setPositiveButton("OK", (d, i) -> r.complete(p.confirm(t.getText().toString())))
            .setNegativeButton("Anuluj", null), r, p, null);
        return r;
    }

    @Override public GeckoResult<PromptResponse> onAuthPrompt(GeckoSession s, AuthPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        boolean samoHaslo = (p.authOptions.flags & AuthPrompt.AuthOptions.Flags.ONLY_PASSWORD) != 0;
        EditText kto = pole(p.authOptions.username, "Nazwa użytkownika", false), haslo = pole(p.authOptions.password, "Hasło", true);
        pokaz(okno(s, "Logowanie: " + Adres.krotki(p.authOptions.uri == null ? "" : p.authOptions.uri), p.message)
            .setView(samoHaslo ? ramka(haslo) : ramka(kto, haslo))
            .setPositiveButton("Zaloguj", (d, i) -> r.complete(samoHaslo ? p.confirm(haslo.getText().toString()) : p.confirm(kto.getText().toString(), haslo.getText().toString())))
            .setNegativeButton("Anuluj", null), r, p, null);
        return r;
    }

    @Override public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession s, ChoicePrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        List<ChoicePrompt.Choice> l = new ArrayList<>();
        for (ChoicePrompt.Choice c : p.choices) {
            if (c.items == null) { if (!c.disabled && !c.separator) l.add(c); continue; }
            for (ChoicePrompt.Choice d : c.items) if (!d.disabled && !d.separator) l.add(d);
        }
        String[] n = new String[l.size()];
        boolean[] wyb = new boolean[l.size()];
        int teraz = -1;
        for (int i = 0; i < n.length; i++) { n[i] = l.get(i).label; wyb[i] = l.get(i).selected; if (wyb[i]) teraz = i; }
        AlertDialog.Builder b = okno(s, p.title, null);
        if (p.type == ChoicePrompt.Type.MULTIPLE) {
            b.setMultiChoiceItems(n, wyb, (d, i, tak) -> wyb[i] = tak).setPositiveButton("OK", (d, x) -> {
                List<String> id = new ArrayList<>();
                for (int i = 0; i < wyb.length; i++) if (wyb[i]) id.add(l.get(i).id);
                r.complete(p.confirm(id.toArray(new String[0])));
            });
        } else b.setSingleChoiceItems(n, teraz, (d, i) -> { if (!p.isComplete()) r.complete(p.confirm(l.get(i))); d.dismiss(); });
        pokaz(b, r, p, null);
        return r;
    }

    @Override public GeckoResult<PromptResponse> onDateTimePrompt(GeckoSession s, DateTimePrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        Calendar k = Calendar.getInstance();
        int[] w = {k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH), k.get(Calendar.HOUR_OF_DAY), k.get(Calendar.MINUTE)};
        AlertDialog o;
        if (p.type == DateTimePrompt.Type.TIME) {
            o = new TimePickerDialog(g, (v, h, m) -> r.complete(p.confirm(String.format(Locale.ROOT, "%02d:%02d", h, m))), w[3], w[4], true);
        } else if (p.type == DateTimePrompt.Type.DATE || p.type == DateTimePrompt.Type.DATETIME_LOCAL) {
            try { String[] c = p.defaultValue.split("[-T:]"); for (int i = 0; i < Math.min(5, c.length); i++) w[i] = Integer.parseInt(c[i]); } catch (RuntimeException ignored) { }
            o = new DatePickerDialog(g, (v, y, m, d) -> {
                String data = String.format(Locale.ROOT, "%04d-%02d-%02d", y, m + 1, d);
                if (p.type == DateTimePrompt.Type.DATE) { r.complete(p.confirm(data)); return; }
                TimePickerDialog t = new TimePickerDialog(g, (x, h, mi) -> r.complete(p.confirm(data + String.format(Locale.ROOT, "T%02d:%02d", h, mi))), w[3], w[4], true);
                t.setOnCancelListener((x) -> { if (!p.isComplete()) r.complete(p.dismiss()); });
                t.show();
            }, w[0], w[1] - 1, w[2]);
        } else { // miesiąc i tydzień: rzadkie, wpisywane ręcznie
            EditText t = pole(p.defaultValue, p.type == DateTimePrompt.Type.MONTH ? "2027-01" : "2027-W01", false);
            pokaz(okno(s, p.title, null).setView(ramka(t)).setPositiveButton("OK", (d, i) -> r.complete(p.confirm(t.getText().toString()))).setNegativeButton("Anuluj", null), r, p, null);
            return r;
        }
        o.setOnCancelListener((d) -> { if (!p.isComplete()) r.complete(p.dismiss()); });
        o.show();
        return r;
    }

    @Override public GeckoResult<PromptResponse> onFilePrompt(GeckoSession s, FilePrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.type == FilePrompt.Type.MULTIPLE);
        String[] typy = p.mimeTypes == null ? new String[0] : Arrays.stream(p.mimeTypes).filter((m) -> m.contains("/")).toArray(String[]::new);
        if (typy.length > 0) i.putExtra(Intent.EXTRA_MIME_TYPES, typy);
        g.wybierzPliki(i, (l) -> r.complete(l.isEmpty() ? p.dismiss() : p.type == FilePrompt.Type.MULTIPLE ? p.confirm(g, l.toArray(new Uri[0])) : p.confirm(g, l.get(0))));
        return r;
    }

    @Override public GeckoResult<PromptResponse> onPopupPrompt(GeckoSession s, PopupPrompt p) {
        g.komunikat("Zablokowano wyskakujące okienko");
        return GeckoResult.fromValue(p.confirm(AllowOrDeny.DENY));
    }

    @Override public GeckoResult<PromptResponse> onSharePrompt(GeckoSession s, SharePrompt p) {
        g.udostepnij((p.text == null ? "" : p.text + " ") + (p.uri == null ? "" : p.uri));
        return GeckoResult.fromValue(p.confirm(SharePrompt.Result.SUCCESS));
    }

    @Override public GeckoResult<PromptResponse> onBeforeUnloadPrompt(GeckoSession s, BeforeUnloadPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        pokaz(okno(s, "Opuścić stronę?", "Wpisane dane mogą przepaść.")
            .setPositiveButton("Opuść", (d, i) -> r.complete(p.confirm(AllowOrDeny.ALLOW))).setNegativeButton("Zostań", null), r, p, () -> r.complete(p.confirm(AllowOrDeny.DENY)));
        return r;
    }

    @Override public GeckoResult<PromptResponse> onRepostConfirmPrompt(GeckoSession s, RepostConfirmPrompt p) {
        GeckoResult<PromptResponse> r = new GeckoResult<>();
        pokaz(okno(s, "Wysłać dane jeszcze raz?", "Przy zakupach może to powtórzyć zamówienie.")
            .setPositiveButton("Wyślij", (d, i) -> r.complete(p.confirm(AllowOrDeny.ALLOW))).setNegativeButton("Anuluj", null), r, p, () -> r.complete(p.confirm(AllowOrDeny.DENY)));
        return r;
    }

    private EditText pole(String t, String podpowiedz, boolean haslo) {
        EditText e = new EditText(g);
        e.setText(t); e.setHint(podpowiedz); e.setSingleLine(true);
        if (haslo) e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        return e;
    }

    private LinearLayout ramka(EditText... p) {
        LinearLayout l = new LinearLayout(g);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(g.dp(22), g.dp(8), g.dp(22), 0);
        for (EditText e : p) l.addView(e);
        return l;
    }
}
