'use strict';
async function rysuj() {
  const w = await ostoja('historia', $('#q').value), l = $('#lista'); let dzien = '';
  l.replaceChildren(...w.flatMap((h) => {
    const d = new Date(h.czas), n = d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }), nag = n !== dzien ? el('h2', { textContent: n[0].toUpperCase() + n.slice(1) }) : null; dzien = n;
    return [nag, wpis(h, (u) => ostoja('usunHistorie', u), d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }))].filter(Boolean);
  }));
  if (!w.length) l.append(el('p', { className: 'cichy', textContent: $('#q').value ? 'Nic nie pasuje do wyszukiwania.' : 'Historia jest pusta.' }));
}
$('#q').oninput = rysuj;
$('#czysc').onclick = async () => { if (confirm('Usunąć całą historię?')) { await ostoja('wyczyscHistorie'); rysuj(); } };
rysuj();
