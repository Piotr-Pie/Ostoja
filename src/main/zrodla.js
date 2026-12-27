'use strict';
// Źródła list. Jedno miejsce dla programu i dla skryptu budującego.
const UBO = 'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets';
const GODZ = 3600e3;

// format: 'domeny' (jedna domena w wierszu, # komentarz) albo 'adresy' (pełne URL)
// osobno: licencja nie pozwala dołączyć listy do instalatora, więc program pobiera ją sam przy pierwszym uruchomieniu
// rodzaj: co mówimy użytkownikowi; 'spam' i 'jednorazowe' dotyczą tylko adresów e-mail
const ZAGROZENIA = [
  { id: 'cert', nazwa: 'CERT Polska', rodzaj: 'oszustwo', url: 'https://hole.cert.pl/domains/v2/domains.txt', format: 'domeny', co: GODZ, min: 20000 },
  { id: 'phishing-army', nazwa: 'Phishing Army', rodzaj: 'oszustwo', url: 'https://phishing.army/download/phishing_army_blocklist.txt', format: 'domeny', co: 6 * GODZ, min: 20000, osobno: true },
  { id: 'openphish', nazwa: 'OpenPhish', rodzaj: 'oszustwo', url: 'https://openphish.com/feed.txt', format: 'adresy', co: 12 * GODZ, min: 30, osobno: true },
  { id: 'urlhaus', nazwa: 'URLhaus (malware-filter)', rodzaj: 'malware', url: 'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains.txt', format: 'domeny', co: 12 * GODZ, min: 3000 },
  { id: 'hagezi-tif', nazwa: 'HaGeZi Threat Intelligence', rodzaj: 'malware', url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt', format: 'domeny', co: 8 * GODZ, min: 20000 },
  { id: 'hagezi-fake', nazwa: 'HaGeZi Fake', rodzaj: 'sklep', url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/fake-onlydomains.txt', format: 'domeny', co: 24 * GODZ, min: 1000 },
  { id: 'stalkerware', nazwa: 'Stalkerware Indicators', rodzaj: 'szpieg', url: 'https://raw.githubusercontent.com/AssoEchap/stalkerware-indicators/master/generated/hosts', format: 'domeny', co: 24 * GODZ, min: 200 },
  { id: 'spam', nazwa: 'StopForumSpam', rodzaj: 'spam', url: 'https://www.stopforumspam.com/downloads/toxic_domains_whole.txt', format: 'domeny', co: 24 * GODZ, min: 5000, osobno: true },
  { id: 'jednorazowe', nazwa: 'Skrzynki jednorazowe', rodzaj: 'jednorazowe', url: 'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf', format: 'domeny', co: 48 * GODZ, min: 2000 },
];
const POWODY = {
  oszustwo: 'Adres jest na liście stron wyłudzających dane lub pieniądze.',
  malware: 'Adres jest na liście stron, które rozsyłają wirusy lub sterują zarażonymi komputerami.',
  szpieg: 'Adres należy do programów szpiegujących, które potajemnie zapisują klawisze, wiadomości lub położenie.',
  sklep: 'Adres jest na liście fałszywych sklepów i pułapek abonamentowych.',
};

const REKLAMY_OSOBNO = ['https://raw.githubusercontent.com/MajkiIT/polish-ads-filter/master/polish-adblock-filters/adblock.txt']; // CC BY-NC-SA: jak wyżej
const REKLAMY = [
  'https://easylist.to/easylist/easylist.txt',
  'https://easylist.to/easylist/easyprivacy.txt',
  ...REKLAMY_OSOBNO,
  `${UBO}/ublock-origin/filters.txt`,
  `${UBO}/ublock-origin/filters-2020.txt`,
  `${UBO}/ublock-origin/filters-2021.txt`,
  `${UBO}/ublock-origin/filters-2022.txt`,
  `${UBO}/ublock-origin/filters-2023.txt`,
  `${UBO}/ublock-origin/filters-2024.txt`,
  `${UBO}/ublock-origin/privacy.txt`,
  `${UBO}/ublock-origin/quick-fixes.txt`,
  `${UBO}/ublock-origin/unbreak.txt`,
];
// Okienka o ciasteczkach, newsletterach i powiadomieniach: osobny silnik, osobny suwak.
const OKIENKA = [`${UBO}/easylist/easylist-cookie.txt`, `${UBO}/ublock-origin/annoyances-cookies.txt`, `${UBO}/ublock-origin/annoyances-others.txt`];
const REKLAMY_ZASOBY = `${UBO}/ublock-origin/resources.json`;

module.exports = { ZAGROZENIA, POWODY, OKIENKA, REKLAMY, REKLAMY_OSOBNO, REKLAMY_ZASOBY, GODZ };
