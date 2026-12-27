'use strict';
// Marki najczęściej podrabiane w Polsce i ich prawdziwe domeny.
const MARKI = {
  allegro: ['allegro.pl', 'allegrolokalnie.pl', 'allegro.cz', 'allegro.sk', 'allegro.hu', 'allegro.eu', 'allegro.com', 'allegro.tech', 'allegropay.pl', 'allegrosmart.pl'],
  olx: ['olx.pl', 'olx.ro', 'olx.ua', 'olx.bg', 'olx.pt', 'olx.kz', 'olx.uz', 'olx.ba', 'olx.com.br', 'olxgroup.com'],
  inpost: ['inpost.pl', 'inpost.eu', 'inpost.it', 'inpost.co.uk', 'inpost.es', 'inpost.fr'],
  mbank: ['mbank.pl', 'mbank.cz', 'mbank.sk'], pkobp: ['pkobp.pl'], ipko: ['ipko.pl'],
  santander: ['santander.pl', 'santander.com', 'santander.co.uk', 'santander.es', 'santanderbank.com', 'santanderconsumer.pl', 'santander.pt', 'santander.com.br', 'santander.de'],
  pekao: ['pekao.com.pl', 'pekao24.pl'], aliorbank: ['aliorbank.pl'], bnpparibas: ['bnpparibas.pl', 'bnpparibas.com', 'bnpparibas.fr'],
  vinted: ['vinted.pl', 'vinted.com', 'vinted.fr', 'vinted.de', 'vinted.lt', 'vinted.cz', 'vinted.it', 'vinted.es', 'vinted.net', 'vinted.co.uk', 'vinted.nl', 'vinted.be'],
  paypal: ['paypal.com', 'paypal.me', 'paypalobjects.com', 'paypal-community.com'], facebook: ['facebook.com', 'facebook.net', 'facebookmail.com'],
  netflix: ['netflix.com', 'netflix.net'], blik: ['blik.com'], pocztapolska: ['poczta-polska.pl'], przelewy24: ['przelewy24.pl'], tauron: ['tauron.pl', 'tauron-dystrybucja.pl'],
};
const WSZYSTKIE = new Set(Object.values(MARKI).flat());
const szkielet = (t) => t.replace(/0/g, 'o').replace(/[1!|]/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/4/g, 'a').replace(/rn/g, 'm').replace(/vv/g, 'w');
const SZKIELETY = new Map(Object.keys(MARKI).map((m) => [szkielet(m), m]));

// „allegr0”, „a11egro”, „alegro”, „allegrro”: zwraca udawaną markę albo null.
function podrobka(nazwa, domena) {
  if (WSZYSTKIE.has(domena) || MARKI[nazwa]) return null;
  const m = SZKIELETY.get(szkielet(nazwa));
  if (m) return m;
  for (const marka of Object.keys(MARKI)) {
    if (marka.length < 6 || Math.abs(nazwa.length - marka.length) !== 1) continue;
    const [krotka, dluga] = nazwa.length < marka.length ? [nazwa, marka] : [marka, nazwa];
    // Tylko zgubiona lub powtórzona podwójna litera, inaczej zwykłe słowa dawałyby fałszywe alarmy.
    for (let i = 1; i < dluga.length; i++) if (dluga[i] === dluga[i - 1] && dluga.slice(0, i) + dluga.slice(i + 1) === krotka) return marka;
  }
  return null;
}
module.exports = { MARKI, podrobka };
