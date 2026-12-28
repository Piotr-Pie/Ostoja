'use strict';
const d = new URLSearchParams(location.hash.slice(1)), $ = (i) => document.getElementById(i);
$('powod').textContent = d.get('powod') || '';
$('adres').textContent = [d.get('adres'), d.get('zrodlo') && `Źródło: ${d.get('zrodlo')}`].filter(Boolean).join(' · ');
if ($('mimo') && d.get('klucz')) { $('mimo').hidden = false; $('mimo').href = 'https://ostoja.invalid/mimo?k=' + encodeURIComponent(d.get('klucz')); }
