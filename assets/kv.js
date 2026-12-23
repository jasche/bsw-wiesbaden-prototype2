/*
 * kv.js – gemeinsame Logik für alle Seiten des BSW-Kreisverbands Wiesbaden
 *
 * - baut das Seitenmenü (links) an EINER Stelle auf (MENU unten anpassen)
 * - lädt die Inhalte jeder Seite aus ihrer JSON-Datei
 * - wandelt Texte mit einfacher Formatierung in HTML um (Absätze, Listen,
 *   **fett**, *kursiv*, [Linktext](https://…), ### Zwischenüberschrift, > Zitat)
 *
 * Die Texte selbst werden über das CMS unter /admin/ gepflegt.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Seitenmenü – Reihenfolge hier ändern, gilt dann für alle Seiten
  // ---------------------------------------------------------------------------
  // Ein Eintrag mit "children" ist ein aufklappbarer Bereich mit Untermenü,
  // ein Eintrag mit "path" ist ein direkter Link. "id" muss dem Namen in
  // KV.init('…') der jeweiligen Seite entsprechen. Social Media steht im Fuß.
  var MENU = [
    { label: 'Der Kreisverband', children: [
      { id: 'kreisverband', label: 'Über uns', path: '/Kreisverband_Wiesbaden/' },
      { id: 'vorstand', label: 'Menschen und Vorstand', path: '/Vorstand/' }
    ] },
    { label: 'Aktuelles', children: [
      { id: 'aktuelles', label: 'Nachrichten', path: '/Aktuelles/' },
      { id: 'presse', label: 'Pressemitteilungen', path: '/Presse/' },
      { id: 'artikel', label: 'Artikel und Meinungen', path: '/Artikel/' }
    ] },
    { label: 'Unsere Themen', children: [
      { id: 'program', label: 'Programm', path: '/Program/' },
      { id: 'antraege', label: 'Anträge der Fraktion', path: '/Fraktion/#antraege' }
    ] },
    { label: 'Vor Ort', children: [
      { id: 'fraktion', label: 'Fraktion im Rathaus', path: '/Fraktion/' }
    ] },
    { id: 'termine', label: 'Termine', path: '/Termine/' },
    { label: 'Mitmachen', children: [
      { id: 'mitreden', label: 'Mitreden und mitgestalten', path: '/Mitreden/' },
      { id: 'downloads', label: 'Downloadbereich', path: '/Downloadbereich/' },
      { id: 'social', label: 'Social Media', path: '/Social_Media/' },
      { id: 'kontakt', label: 'Kontakt', path: '/Kontakt/' }
    ] }
  ];

  // ---------------------------------------------------------------------------
  // Hilfsfunktionen
  // ---------------------------------------------------------------------------
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    var u = String(url || '').trim();
    if (/^(https?:|mailto:|tel:|\/|\.\.?\/|#)/i.test(u)) return u;
    if (/^[\w.\-]+$/.test(u)) return u; // reiner Dateiname
    return '#';
  }

  // Inline-Formatierung: **fett**, *kursiv*, [Text](URL)
  function inline(text) {
    var s = esc(text);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      var href = safeUrl(url.replace(/&amp;/g, '&'));
      var external = /^https?:/i.test(href);
      return '<a href="' + esc(href) + '"' + (external ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
    return s;
  }

  // Block-Formatierung: jede Zeile ein Absatz; "- " Liste; "### " Überschrift; "> " Zitat
  function md(text) {
    if (!text) return '';
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var html = '';
    var list = null;
    function closeList() {
      if (list) { html += '<ul>' + list.join('') + '</ul>'; list = null; }
    }
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) { closeList(); return; }
      if (/^[-•]\s+/.test(line)) {
        list = list || [];
        list.push('<li>' + inline(line.replace(/^[-•]\s+/, '')) + '</li>');
        return;
      }
      closeList();
      if (/^###\s+/.test(line)) html += '<h3>' + inline(line.replace(/^###\s+/, '')) + '</h3>';
      else if (/^>\s?/.test(line)) html += '<blockquote class="kv-quote"><p>' + inline(line.replace(/^>\s?/, '')) + '</p></blockquote>';
      else html += '<p>' + inline(line) + '</p>';
    });
    closeList();
    return html;
  }

  function el(id) { return document.getElementById(id); }

  function setHtml(id, html) {
    var node = el(id);
    if (node) node.innerHTML = html;
  }

  function load(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' für ' + url);
      return r.json();
    });
  }

  function items(data) {
    if (Array.isArray(data)) return data; // altes Format (reine Liste)
    return (data && Array.isArray(data.eintraege)) ? data.eintraege : [];
  }

  function showError(containerId, err) {
    console.error(err);
    setHtml(containerId, '<p class="kv-error">Die Inhalte konnten gerade nicht geladen werden. Bitte laden Sie die Seite neu.</p>');
  }

  // Überschrift und Einleitung (für alle Seiten gleich)
  function header(data) {
    if (!data || Array.isArray(data)) return;
    if (data.ueberschrift && el('kv-heading')) el('kv-heading').textContent = data.ueberschrift;
    setHtml('kv-intro', md(data.einleitung));
  }

  function emptyNote(text) {
    return '<p class="kv-empty">' + esc(text) + '</p>';
  }

  // ---------------------------------------------------------------------------
  // Menü
  // ---------------------------------------------------------------------------
  function buildMenu(activeId) {
    var ul = el('kv-menu');
    if (!ul) return;
    function link(m) {
      return '<li' + (m.id === activeId ? ' class="active"' : '') + '><a href="' + m.path + '" class="noUnderline"' +
        (m.id === activeId ? ' aria-current="page"' : '') + '>' + esc(m.label) + '</a></li>';
    }
    ul.innerHTML = MENU.map(function (m, i) {
      if (!m.children) return link(m);
      var has = m.children.some(function (c) { return c.id === activeId; });
      return '<li class="kv-grp' + (has ? ' active kv-grp-open' : '') + '">' +
        '<button type="button" class="kv-grp-btn" aria-expanded="' + (has ? 'true' : 'false') + '" aria-controls="kv-sub-' + i + '">' +
        '<span>' + esc(m.label) + '</span><span class="kv-caret" aria-hidden="true">▾</span></button>' +
        '<ul class="kv-sub" id="kv-sub-' + i + '">' + m.children.map(link).join('') + '</ul></li>';
    }).join('');
    Array.prototype.forEach.call(ul.querySelectorAll('.kv-grp-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var li = btn.parentNode;
        var open = li.classList.toggle('kv-grp-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  }

  // Fußbereich: „Social Media“ entfällt (steht unter Mitmachen); „Kontakt“ als letzter Punkt hinter „Datenschutz“
  function footerKontaktLink() {
    var ul = document.querySelector('footer .footerMenu ul.menu');
    if (!ul) return;
    Array.prototype.forEach.call(ul.querySelectorAll('a[href="/Social_Media/"]'), function (a) { a.parentNode.parentNode.removeChild(a.parentNode); });
    if (ul.querySelector('a[href="/Kontakt/"]')) return;
    var li = document.createElement('li');
    li.innerHTML = '<a href="/Kontakt/">Kontakt</a>';
    ul.appendChild(li);
  }

  // ---------------------------------------------------------------------------
  // Renderer je Seite
  // ---------------------------------------------------------------------------
  function personCards(list) {
    return list.map(function (p) {
      var foto = p.foto ? '<img class="kv-foto" src="' + esc(safeUrl(p.foto)) + '" alt="' + esc(p.name) + '">' : '';
      return '<div class="kv-person"' + (p.id ? ' id="' + esc(p.id) + '"' : '') + '>' + foto +
        '<h3 style="margin-bottom:0.2em;">' + esc(p.name) + '</h3>' +
        '<p style="margin-bottom:0.8em;"><b>' + esc(p.role) + '</b></p>' +
        md(p.bio) + '</div>';
    }).join('');
  }

  // Liste im Pressemitteilungs-Format (Vorschaubild, Titel, Zusammenfassung); für Presse und Artikel
  function pmPage(file, containerId, emptyText) {
      return load(file).then(function (data) {
        header(data);
        // Nur freigegebene Mitteilungen zeigen (Feld "veroeffentlicht" im CMS)
        var list = items(data).filter(function (p) { return p.veroeffentlicht !== false; });
        if (!document.getElementById('kv-presse-style')) {
          var pst = document.createElement('style');
          pst.id = 'kv-presse-style';
          pst.textContent = '.kv-pmlist{display:flex;flex-direction:column;gap:15px;margin-top:20px}' +
            '.kv-pmrow{display:flex;align-items:center;gap:20px;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.kv-pmrow:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.kv-pmthumb{flex:0 0 120px;width:120px;aspect-ratio:3/4;display:block;overflow:hidden;border-radius:4px;background:#f3eef1;border:1px solid #e5dbe1;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
            '.kv-pmthumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
            '.kv-pmthumb img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}' +
            '.kv-pmthumb-video{position:relative}.kv-pmthumb-video:after{content:"";position:absolute;top:50%;left:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;' +
            'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/20px no-repeat}' +
            '.kv-pmrow-info{flex:1}' +
            '.kv-pmrow-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:6px;line-height:1.35}' +
            '.kv-pmrow-desc{font-size:.92em;color:#555;line-height:1.5;margin-bottom:8px}' +
            '.kv-pmrow-desc p{margin:0}' +
            '.kv-pmrow-desc a{color:#661d4d;font-weight:600;text-decoration:underline}' +
            '.kv-pmrow-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '@media (max-width:700px){.kv-pmrow{flex-direction:column;align-items:flex-start}.kv-pmthumb{flex-basis:auto;width:100%;max-width:200px}}';
          document.head.appendChild(pst);
        }
        setHtml(containerId, list.length
          ? '<div class="kv-pmlist">' + list.map(function (p, i) {
              if (!p.zusammenfassung) return pmItem(p, i === 0);
              var pdf = esc(safeUrl(p.pdf || p.ziel));
              var text = md(p.zusammenfassung).replace(/<a href="(\/[^"]*\.pdf)"/g, '<a href="$1" target="_blank" rel="noopener"');
              var bild = p.vorschau ? '<img src="' + esc(safeUrl(p.vorschau)) + '" alt="" loading="lazy">' : '';
              return '<div class="kv-pmrow" id="' + pmSlug(p) + '">' +
                '<a class="kv-pmthumb' + (p.video ? ' kv-pmthumb-video' : '') + '" href="' + pdf + '" target="_blank" rel="noopener" aria-label="' + esc(p.titel + (p.video ? ' (Video öffnen, externe Seite)' : ' (PDF öffnen)')) + '">' + bild + '</a>' +
                '<div class="kv-pmrow-info"><div class="kv-pmrow-title">' + esc(p.titel) + '</div>' +
                '<div class="kv-pmrow-desc">' + text + '</div>' +
                '<div class="kv-pmrow-meta">' + esc(p.meta || p.datum) + '</div></div></div>';
            }).join('') + '</div>' + (data.hinweis_extern ? '<div class="kv-feed-hinweis" role="note" style="margin-top:20px">' + md(data.hinweis_extern) + '</div>' : '')
          : emptyNote(emptyText));
        setHtml('kv-presse-kontakt', md(data.pressekontakt || ''));
        // Direktlink auf eine ältere Mitteilung: aufklappen und hinscrollen
        var target = location.hash && document.getElementById(location.hash.slice(1));
        if (target) { if (target.tagName === 'DETAILS') target.open = true; target.scrollIntoView(); }
      }).catch(function (e) { showError(containerId, e); });
  }

  // ---------------------------------------------------------------------------
  // Kalenderdatei (.ics) aus den Terminen: Datum und Uhrzeit werden aus den Textfeldern gelesen
  // ---------------------------------------------------------------------------
  var MONATE = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };

  function parseTermin(t) {
    var d = /(\d{1,2})\.\s*([A-Za-zÄÖÜäöüß]+)\s+(\d{4})/.exec(t.datum || '');
    if (!d) return null;
    var m = MONATE[d[2].toLowerCase()];
    if (!m) return null;
    var tm = /(\d{1,2}):(\d{2})/.exec(t.uhrzeit || '');
    return { y: +d[3], m: m, d: +d[1], h: tm ? +tm[1] : null, min: tm ? +tm[2] : 0 };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function icsText(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function icsFold(line) {
    var out = '';
    while (line.length > 74) { out += line.slice(0, 74) + '\r\n '; line = line.slice(74); }
    return out + line;
  }

  function makeIcs(pairs) {
    var stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
    var events = [];
    pairs.forEach(function (pr) {
      var t = pr[0], p = parseTermin(t);
      if (!p) return;
      var day = p.y + pad2(p.m) + pad2(p.d);
      var l = ['BEGIN:VEVENT', 'UID:' + day + '-' + pr[1] + '@bsw-wiesbaden-kv.de', 'DTSTAMP:' + stamp];
      if (p.h == null) l.push('DTSTART;VALUE=DATE:' + day);
      else { l.push('DTSTART:' + day + 'T' + pad2(p.h) + pad2(p.min) + '00'); l.push('DURATION:PT2H'); }
      l.push('SUMMARY:' + icsText(t.titel));
      if (t.ort) l.push('LOCATION:' + icsText(t.ort));
      l.push('DESCRIPTION:' + icsText('BSW Wiesbaden' + (t.uhrzeit ? ' – ' + t.uhrzeit : '') + '. Die Dauer ist nicht angegeben (hier: 2 Stunden). Mehr unter https://www.bsw-wiesbaden-kv.de/Termine/'));
      l.push('END:VEVENT');
      events.push(l.map(icsFold).join('\r\n'));
    });
    if (!events.length) return '';
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//BSW Wiesbaden//Termine//DE\r\nCALSCALE:GREGORIAN\r\n' + events.join('\r\n') + '\r\nEND:VCALENDAR\r\n';
  }

  function downloadFile(name, text) {
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  var RENDER = {
    start: function () {
      var kv = load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (data) {
        var s = data.startseite || {};
        var html = '';
        if (s.titel) html += '<h2 class="kv-hero">' + esc(s.titel) + '</h2>';
        html += md(s.text);
        html += '<div class="kv-einstiege">' +
          '<a class="kv-einstieg" href="/Aktuelles/"><b>Aktuelles</b><span>Nachrichten und Pressemitteilungen</span></a>' +
          '<a class="kv-einstieg" href="/Termine/"><b>Termine</b><span>Veranstaltungen und Sitzungen</span></a>' +
          '<a class="kv-einstieg" href="/Mitreden/"><b>Mitmachen</b><span>Anliegen schicken, Unterstützer werden</span></a></div>';
        if (Array.isArray(data.leitlinien) && data.leitlinien.length) {
          html += '<div class="kv-tiles">' + data.leitlinien.map(function (l) {
            return '<div class="kv-tile"><h3>' + esc(l.titel) + '</h3>' + md(l.text) + '</div>';
          }).join('') + '</div>';
        }
        setHtml('kv-start', html);
        // „Neu hier?“ – kurze Antworten für den Einstieg (Inhalt: kreisverband.json, Feld neu_hier)
        var nh = data.neu_hier;
        if (nh && Array.isArray(nh.fragen) && nh.fragen.length && !el('kv-neu-hier')) {
          var host = el('news-container');
          var wrap = host && host.closest('.kv-text');
          if (wrap) {
            var sec = document.createElement('section');
            sec.className = 'kv-section kv-nh';
            sec.id = 'kv-neu-hier';
            sec.innerHTML = '<h2>' + esc(nh.ueberschrift || 'Neu hier?') + '</h2>' + md(nh.einleitung) +
              nh.fragen.map(function (f) {
                return '<details><summary>' + esc(f.frage) + '</summary>' + md(f.antwort) + '</details>';
              }).join('');
            wrap.appendChild(sec);
          }
        }
      }).catch(function (e) { console.error(e); });

      var news = load('/Aktuelles/aktuelles.json').then(function (data) {
        var list = items(data).slice(0, 3);
        setHtml('news-container', list.length ? list.map(newsItem).join('') : emptyNote('Neue Meldungen folgen in Kürze.'));
      }).catch(function (e) { showError('news-container', e); });
      return Promise.all([kv, news]);
    },

    kreisverband: function () {
      return load('kreisverband.json').then(function (data) {
        header(data);
        var html = '';
        if (Array.isArray(data.leitlinien) && data.leitlinien.length) {
          html += '<div class="kv-tiles">' + data.leitlinien.map(function (l) {
            return '<div class="kv-tile"><h3>' + esc(l.titel) + '</h3>' + md(l.text) + '</div>';
          }).join('') + '</div>';
        }
        html += md(data.rathaus);
        setHtml('intro-container', html);
        var sp = data.spenden || {};
        var spSection = el('spenden-section');
        if (sp.anzeigen === false) {
          if (spSection) { spSection.hidden = true; spSection.style.display = 'none'; }
          setHtml('spenden-container', '');
        } else {
          if (spSection) { spSection.hidden = false; spSection.style.display = ''; }
          setHtml('spenden-container',
            md(sp.text) +
            '<p><b>Kontoinhaber:</b> ' + esc(sp.kontoinhaber) + '</p>' +
            '<p><b>IBAN:</b> ' + esc(sp.iban) + '</p>' +
            '<p><b>Verwendungszweck:</b> ' + esc(sp.verwendungszweck) + '</p>' +
            (sp.hinweis ? '<p class="kv-feed-note">' + esc(sp.hinweis) + '</p>' : ''));
          if (location.hash === '#spenden-section' && spSection) spSection.scrollIntoView();
        }
      }).catch(function (e) { showError('intro-container', e); });
    },

    vorstand: function () {
      return load('vorstand.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('vorstand-container', list.length ? personCards(list) : emptyNote('Die Vorstellung des Vorstands folgt in Kürze.'));
        setHtml('kv-outro', md(data.schlusswort));
        if (location.hash && el(location.hash.slice(1))) el(location.hash.slice(1)).scrollIntoView();
                var m = data.menschen || {};
        setHtml('kv-menschen', (m.ueberschrift ? '<h2>' + esc(m.ueberschrift) + '</h2>' : '') + md(m.einleitung) + (m.hinweis ? emptyNote(m.hinweis) : ''));
      }).catch(function (e) { showError('vorstand-container', e); });
    },

    fraktion: function () {
      // Personen stehen nur in Vorstand/vorstand.json; hier genügt {"person": "kennung", "role": "Funktion in der Fraktion"}.
      // Kontaktdaten der Fraktion stehen in Kontakt/kontakt.json (Eintrag mit "bereich": "fraktion").
      var people = load('/Vorstand/vorstand.json').then(function (d) { return items(d); }).catch(function () { return []; });
      var kontakte = load('/Kontakt/kontakt.json').then(function (d) { return items(d); }).catch(function () { return []; });
      return Promise.all([load('fraktion.json'), people, kontakte]).then(function (res) {
        var data = res[0], pool = res[1], kontaktListe = res[2];
        header(data);
        var list = items(data);
        var antr = (Array.isArray(data.antraege) ? data.antraege : []).map(function (d) {
          var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
          return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
            '<div class="download-title">' + esc(d.title) + '</div>' +
            '<div class="download-desc">' + esc(d.description) + '</div>' +
            (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
            '<div class="download-action"><a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a></div></div>';
        }).join('');
        if (antr && !document.getElementById('kv-antraege-style')) {
          var st = document.createElement('style');
          st.id = 'kv-antraege-style';
          st.textContent = '.download-list{margin-top:20px;display:flex;flex-direction:column;gap:15px}' +
            '.download-item{display:flex;justify-content:space-between;align-items:center;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.download-item:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.download-info{flex:1;padding-right:20px}' +
            '.download-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:5px}' +
            '.download-desc{font-size:.9em;color:#666;margin-bottom:10px}' +
            '.download-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '.btn-download{display:inline-block;background-color:#661d4d;color:#fff!important;padding:10px 20px;text-decoration:none!important;border-radius:4px;font-weight:bold;white-space:nowrap;transition:background-color .2s}' +
            '.btn-download:hover{background-color:#4a1437}' +
            '@media (max-width:600px){.download-item{flex-direction:column;align-items:flex-start}.download-info{margin-bottom:15px;padding-right:0}}';
          document.head.appendChild(st);
        }
        var kf = kontaktListe.filter(function (k) { return k.bereich === 'fraktion'; })[0];
        var kontaktHtml = kf
          ? md('**Kontakt zur Fraktion:** ' + [kf.anschrift,
              kf.email ? 'E-Mail: [' + kf.email + '](mailto:' + kf.email + ')' : '',
              kf.phone ? 'Telefon: [' + kf.phone + '](tel:' + String(kf.phone).replace(/\s/g, '') + ')' : ''].filter(Boolean).join(' · '))
          : md(data.kontakt);
        var cards = list.map(function (e) {
          var p = e.person && pool.filter(function (x) { return x.id === e.person; })[0];
          if (!p) return personCards([e]);
          var foto = p.foto ? '<img class="kv-foto kv-foto-mini" src="' + esc(safeUrl(p.foto)) + '" alt="' + esc(p.name) + '">' : '';
          return '<div class="kv-mini">' + foto + '<div><h3>' + esc(p.name) + '</h3><p><b>' + esc(e.role || p.role) + '</b></p>' +
            '<p><a href="/Vorstand/#' + esc(p.id) + '">Vorstellung und Lebenslauf ansehen</a></p></div></div>';
        }).join('');
        setHtml('fraktion-container', cards + md(data.arbeit) +
          (antr ? md('### ' + (data.antraege_titel || 'Unsere Anträge')).replace('<h3>', '<h3 id="antraege">') + '<div class="download-list">' + antr + '</div>' : '') +
          kontaktHtml);
        if (location.hash === '#antraege' && el('antraege')) el('antraege').scrollIntoView();
      }).catch(function (e) { showError('fraktion-container', e); });
    },

    menschen: function () {
      return load('menschen.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('menschen-container', list.length ? personCards(list) : emptyNote('Porträts unserer Mitglieder folgen in Kürze.'));
      }).catch(function (e) { showError('menschen-container', e); });
    },

    program: function () {
      return load('program.json').then(function (data) {
        header(data);
        setHtml('program-container', items(data).map(function (t) {
          return '<div class="kv-topic"><h3>' + esc(t.title) + '</h3>' + md(t.text) +
            (t.gut_zu_sagen ? '<blockquote class="kv-quote"><p><b>Gut zu sagen:</b> ' + inline(t.gut_zu_sagen) + '</p></blockquote>' : '') +
            '</div>';
        }).join(''));
      }).catch(function (e) { showError('program-container', e); });
    },

    termine: function () {
      return load('termine.json').then(function (data) {
        header(data);
        // Aufteilung beim Laden anhand des heutigen Datums (Ein Termin gilt bis zum Ende seines Tages als anstehend).
        // Anstehend: nächster Termin zuerst. Vergangen: zuletzt stattgefundener zuerst. Undatierbare Einträge gelten als anstehend.
        var jetzt = new Date(), heute = jetzt.getFullYear() * 10000 + (jetzt.getMonth() + 1) * 100 + jetzt.getDate();
        var alle = items(data).map(function (t, i) {
          var p = parseTermin(t);
          return { t: t, i: i, k: p ? p.y * 10000 + p.m * 100 + p.d : 0, p: p };
        });
        var kommend = alle.filter(function (x) { return !x.p || x.k >= heute; })
          .sort(function (a, b) { return (a.k - b.k) || (a.i - b.i); });
        var vorbei = alle.filter(function (x) { return x.p && x.k < heute; })
          .sort(function (a, b) { return (b.k - a.k) || (a.i - b.i); });
        var list = kommend.concat(vorbei).map(function (x) { return x.t; });
        function terminKarte(x, idx, mitKalender) {
          var t = x.t;
          return '<div class="kv-termin"><h3>' + esc(t.titel) + '</h3>' +
            '<div class="termin-meta"><b>Wann:</b> ' + esc(t.datum) + (t.uhrzeit ? ', ' + esc(t.uhrzeit) : '') + '<br>' +
            '<b>Wo:</b> ' + esc(t.ort) + '</div>' + md(t.beschreibung) +
            (mitKalender && x.p ? '<button type="button" class="kv-cal" data-cal="' + idx + '">In den Kalender eintragen (.ics)</button>' : '') + '</div>';
        }
        var html = '';
        if (!alle.length) {
          html = emptyNote('Neue Termine werden in Kürze bekanntgegeben.');
        } else {
          html += '<h2 class="kv-termine-h">Anstehende Termine</h2>';
          html += kommend.length
            ? (kommend.some(function (x) { return x.p; })
              ? '<button type="button" class="kv-cal kv-cal-alle" data-cal="alle">Alle anstehenden Termine als Kalenderdatei (.ics)</button>' : '') +
              kommend.map(function (x, n) { return terminKarte(x, n, true); }).join('')
            : emptyNote('Aktuell sind keine Termine geplant. Neue Termine werden in Kürze bekanntgegeben.');
          if (vorbei.length) {
            html += '<h2 class="kv-termine-h kv-termine-h-alt">Vergangene Termine</h2>' +
              vorbei.map(function (x, n) { return terminKarte(x, kommend.length + n, false); }).join('');
          }
        }
        setHtml('termine-container', html);
        var nKommend = kommend.length;
        var box = el('termine-container');
        if (box && !box.getAttribute('data-cal-init')) {
          box.setAttribute('data-cal-init', '1');
          box.addEventListener('click', function (ev) {
            var b = ev.target.closest && ev.target.closest('[data-cal]');
            if (!b) return;
            var which = b.getAttribute('data-cal');
            var sel = which === 'alle' ? list.slice(0, nKommend).map(function (t, i) { return [t, i]; }) : [[list[+which], +which]];
            var ics = makeIcs(sel);
            if (ics) downloadFile(which === 'alle' ? 'bsw-wiesbaden-termine.ics' : 'bsw-wiesbaden-termin.ics', ics);
          });
        }
      }).catch(function (e) { showError('termine-container', e); });
    },

    mitreden: function () {
      // Ist der Spendenbereich ausgeschaltet, entfällt auch die Karte, die darauf verweist
      var spenden = load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (d) {
        return !!(d && d.spenden && d.spenden.anzeigen === false);
      }).catch(function () { return false; });
      return Promise.all([load('mitreden.json'), spenden]).then(function (res) {
        var data = res[0], spendenAus = res[1];
        header(data);
        var cards = items(data).filter(function (m) {
          return !(spendenAus && /spenden-section/.test(m.link || ''));
        }).map(function (m) {
          return '<div><h3>' + esc(m.title) + '</h3>' + md(m.text) +
            (m.link ? '<a href="' + esc(safeUrl(m.link)) + '" class="btn-bsw">' + esc(m.action || 'Mehr') + '</a>' : '') + '</div>';
        }).join('');
        var faq = (data.fragen || []).map(function (f) {
          return '<div class="kv-faq"><h3>' + esc(f.frage) + '</h3>' + md(f.antwort) + '</div>';
        }).join('');
        setHtml('mitreden-container', cards);
        setHtml('kv-faq', faq ? '<h2>' + esc(data.fragen_ueberschrift || 'Häufige Fragen') + '</h2>' + faq : '');
      }).catch(function (e) { showError('mitreden-container', e); });
    },

    aktuelles: function () {
      load('aktuelles.json').then(function (data) {
        header(data);
        var list = items(data);
        if (!list.length) {
          setHtml('aktuelles-container', emptyNote('Neue Meldungen folgen in Kürze.'));
          return;
        }
        // Neueste zuerst; Meldungen, die älter als 3 Monate sind, kommen ins Archiv
        var dated = list.map(function (n, i) { return { n: n, t: newsTime(n.datum), i: i }; });
        dated.sort(function (a, b) { return (b.t - a.t) || (a.i - b.i); });
        var limit = new Date();
        limit.setMonth(limit.getMonth() - 3);
        var current = dated.filter(function (d) { return d.t >= limit.getTime(); });
        var archive = dated.filter(function (d) { return d.t < limit.getTime(); });
        function block(arr) { return arr.map(function (d) { return newsCollapsible(d.n); }).join(''); }
        setHtml('aktuelles-container',
          block(current) +
          (archive.length ? '<h2 class="kv-archiv-h">Nachrichten-Archiv</h2>' + block(archive) : ''));
        initNewsToggles(document.getElementById('aktuelles-container'));
      }).catch(function (e) { showError('aktuelles-container', e); });

      // Lesetipps: NachDenkSeiten (stündlich per GitHub Action aktualisiert)
      load('nachdenkseiten.json').then(function (feed) {
        var list = (feed && feed.eintraege) || [];
        if (!list.length) return;
        setHtml('kv-feed',
          '<h2>Externe Beiträge: ' + esc(feed.quelle || 'NachDenkSeiten') + '</h2>' +
          '<div class="kv-feed-hinweis" role="note"><b>Hinweis: Fremde Inhalte.</b> Die folgenden Artikel stammen von ' +
          '<a href="' + esc(safeUrl(feed.quelle_url)) + '" target="_blank" rel="noopener">nachdenkseiten.de</a>, nicht vom BSW Kreisverband Wiesbaden. ' +
          'Wir haben sie weder verfasst noch geprüft; die Anzeige wird automatisch aktualisiert.' +
          '</div>' +
          '<ul class="kv-feed-list">' + list.map(function (f) {
            return '<li><span class="news-date">' + esc(f.datum) + (f.autor ? ' · ' + esc(f.autor) : '') + '</span>' +
              '<a href="' + esc(safeUrl(f.link)) + '" target="_blank" rel="noopener">' + esc(f.titel) + '</a></li>';
          }).join('') + '</ul>' +
          '<p class="kv-feed-note">Für die Inhalte ist allein der jeweilige Anbieter verantwortlich. Die Links öffnen eine externe Seite.</p>');
      }).catch(function (e) { console.warn('Feed nicht geladen', e); });
    },

    presse: function () { return pmPage('presse.json', 'presse-container', 'Aktuelle Pressemitteilungen folgen in Kürze.'); },

    artikel: function () { return pmPage('artikel.json', 'artikel-container', 'Artikel und Meinungsbeiträge folgen in Kürze.'); },

    social: function () {
      return load('social_media.json').then(function (data) {
        header(data);
        var list = items(data).filter(function (s) { return s.url && s.url !== '#'; });
        var kanaele = list.map(function (s) {
          return '<a class="social-card" href="' + esc(safeUrl(s.url)) + '" target="_blank" rel="noopener" title="' + esc(s.platform) + ' (öffnet eine externe Seite)">' +
            '<div class="social-platform">' + esc(s.platform) + ' <span aria-hidden="true">↗</span></div>' +
            '<div class="social-desc">' + esc(s.description) + '</div></a>';
        }).join('');
        var videos = (Array.isArray(data.videos) ? data.videos : []).map(function (v) {
          var bild = v.vorschau ? '<img src="' + esc(safeUrl(v.vorschau)) + '" alt="' + esc(v.alt || '') + '" loading="lazy">' : '';
          return '<div class="kv-video">' +
            '<a class="kv-vthumb" href="' + esc(safeUrl(v.url)) + '" target="_blank" rel="noopener" aria-label="' + esc('Video ansehen: ' + v.title + ' (öffnet eine externe Seite)') + '">' + bild + '</a>' +
            '<div class="kv-video-info"><div class="kv-video-title">' + esc(v.title) + '</div>' +
            '<div class="kv-video-desc">' + esc(v.description) + '</div>' +
            '<div class="kv-video-meta">' + esc(v.meta || '') + '</div></div>' +
            '<div class="kv-video-action"><a class="kv-video-btn" href="' + esc(safeUrl(v.url)) + '" target="_blank" rel="noopener">Video ansehen <span aria-hidden="true">↗</span></a></div></div>';
        }).join('');
        if (!document.getElementById('kv-social-style')) {
          var st = document.createElement('style');
          st.id = 'kv-social-style';
          st.textContent = '.social-card{justify-content:flex-start!important}.social-desc{overflow-wrap:anywhere}' +
            '.kv-videos{display:flex;flex-direction:column;gap:15px;margin-top:20px}' +
            '.kv-video{display:flex;align-items:center;gap:20px;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.kv-video:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.kv-vthumb{position:relative;flex:0 0 200px;width:200px;aspect-ratio:16/9;display:block;overflow:hidden;border-radius:4px;background:#f3eef1;border:1px solid #e5dbe1;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
            '.kv-vthumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
            '.kv-vthumb img{width:100%;height:100%;object-fit:cover;display:block}' +
            '.kv-vthumb:after{content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;' +
            'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/22px no-repeat}' +
            '.kv-video-info{flex:1}' +
            '.kv-video-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:5px}' +
            '.kv-video-desc{font-size:.9em;color:#666;margin-bottom:10px;line-height:1.45}' +
            '.kv-video-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '.kv-video-btn{display:inline-block;background-color:#661d4d;color:#fff!important;padding:10px 20px;text-decoration:none!important;border-radius:4px;font-weight:bold;white-space:nowrap;transition:background-color .2s}' +
            '.kv-video-btn:hover{background-color:#4a1437}' +
            '@media (max-width:700px){.kv-video{flex-direction:column;align-items:flex-start}.kv-vthumb{flex-basis:auto;width:100%}}';
          document.head.appendChild(st);
        }
        var h3 = 'style="color:#661d4d;margin:1.5em 0 .5em;"';
        setHtml('social-container',
          '<h3 ' + h3 + '>' + esc(data.kanaele_titel || 'Unsere Kanäle') + '</h3>' +
          '<div class="social-grid">' + kanaele + '</div>' +
          (videos ? '<h3 ' + h3 + '>' + esc(data.videos_titel || 'Videos') + '</h3>' +
            '<div class="kv-videos">' + videos + '</div>' : '') +
          (data.hinweis_extern ? '<div class="kv-feed-hinweis" role="note" style="margin-top:20px">' + md(data.hinweis_extern) + '</div>' : ''));
      }).catch(function (e) { showError('social-container', e); });
    },

    kontakt: function () {
      return load('kontakt.json').then(function (data) {
        header(data);
        if (!document.getElementById('kv-kontakt-style')) {
          var kst = document.createElement('style'); kst.id = 'kv-kontakt-style';
          kst.textContent = '@supports (grid-template-rows: subgrid){.contact-grid{grid-auto-rows:auto}' +
            '.contact-grid .contact-card{display:grid;grid-row:span 5;grid-template-rows:subgrid;row-gap:0}' +
            '.contact-grid .kv-leer{margin:0;min-height:0}}';
          document.head.appendChild(kst);
        }
        var leer = '<div class="kv-leer"></div>';
        setHtml('kontakt-container', '<div class="contact-grid">' + items(data).map(function (p) {
          var phone = p.phone ? '<div class="contact-detail"><span>📞</span> <a href="tel:' + esc(String(p.phone).replace(/\s/g, '')) + '">' + esc(p.phone) + '</a></div>' : '';
          var mail = !p.email ? '' : (/@/.test(p.email)
            ? '<div class="contact-detail"><span>✉️</span> <a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a></div>'
            : '<div class="contact-detail"><span>✉️</span> ' + esc(p.email) + '</div>');
          return '<div class="contact-card"><div class="contact-role">' + esc(p.role) + '</div>' +
            '<h3 class="contact-name">' + esc(p.name) + '</h3>' + (p.anschrift ? '<div class="contact-detail"><span>📍</span> ' + esc(p.anschrift) + '</div>' : leer) + (mail || leer) + (phone || leer) + '</div>';
        }).join('') + '</div>' + md(data.hinweis));
      }).catch(function (e) { showError('kontakt-container', e); });
    },

    downloads: function () {
      return load('downloads.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('downloads-container', list.length ? '<div class="download-list">' + list.map(function (d) {
          var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
          return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
            '<div class="download-title">' + esc(d.title) + '</div>' +
            '<div class="download-desc">' + esc(d.description) + '</div>' +
            (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
            '<div class="download-action"><a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a></div></div>';
        }).join('') + '</div>' : emptyNote('Materialien folgen in Kürze.'));
      }).catch(function (e) { showError('downloads-container', e); });
    }
  };

  // Vorschaubild für den Downloadbereich: anklickbar, öffnet die Datei in neuem Tab.
  // Reihenfolge: eigenes Vorschaubild (Feld "vorschau") > Bilddatei selbst > Symbol mit Dateityp
  function downloadThumb(d) {
    var file = safeUrl(d.file);
    var isImage = /\.(jpe?g|png|gif|webp|svg)$/i.test(file);
    var isVideo = /\.(mp4|webm|mov|m4v)$/i.test(file);
    var src = d.vorschau ? safeUrl(d.vorschau) : (isImage ? file : '');
    var label = 'Vorschau öffnen: ' + (d.title || file);
    var inner = src
      ? '<img src="' + esc(src) + '" alt="' + esc(label) + '" loading="lazy">'
      : '<span class="kv-thumb-type">' + esc((file.split('.').pop() || 'Datei').toUpperCase()) + '</span>';
    return '<a class="kv-thumb' + (isVideo ? ' kv-thumb-video' : '') + '" href="' + esc(file) + '" target="_blank" rel="noopener" title="' + esc(label) + '">' + inner + '</a>';
  }

    // Pressemitteilung: neueste ausgeklappt, ältere zum Aufklappen; Anker für Direktlinks (#pm-…)
  function pmSlug(p) {
    return 'pm-' + String(p.titel || '').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }

  function pmBody(p) {
    return (p.untertitel ? '<p class="kv-pm-sub">' + esc(p.untertitel) + '</p>' : '') +
      (p.kernpunkte ? '<div class="kv-pm-key">' + md(p.kernpunkte) + '</div>' : '') +
      md(p.text) +
      (p.pdf ? '<p><a class="btn-bsw" href="' + esc(safeUrl(p.pdf)) + '" target="_blank" rel="noopener" download>PDF herunterladen</a></p>' : '');
  }

  function pmItem(p, open) {
    var head = '<span class="news-date">Wiesbaden, ' + esc(p.datum) + '</span><h3 class="news-title">' + esc(p.titel) + '</h3>';
    var id = pmSlug(p);
    if (open) return '<article class="kv-pm" id="' + id + '">' + head + pmBody(p) + '</article>';
    return '<details class="kv-pm" id="' + id + '"><summary>' + head + '</summary>' + pmBody(p) + '</details>';
  }

  function newsItem(n) {
    // Optional: Link (z. B. PDF) mit kleinem Vorschaubild unter dem Text
    var flyer = '';
    if (n.link) {
      var linkText = n.link_text || 'Als PDF ansehen';
      flyer = '<a class="kv-flyer" href="' + esc(safeUrl(n.link)) + '" target="_blank" rel="noopener">' +
        (n.bild ? '<img src="' + esc(safeUrl(n.bild)) + '" alt="' + esc(linkText) + '" loading="lazy">' : '') +
        '<span>' + esc(linkText) + '</span></a>';
    }
    return '<div class="news-item"><span class="news-date">' + esc(n.datum) + '</span>' +
      '<h3 class="news-title">' + esc(n.titel) + '</h3>' + md(n.text) + flyer + '</div>';
  }

  // Datum einer Meldung als Zahl (z. B. "3. und 4. Dezember 2026" oder "Mai 2026"); unlesbar = aktuell
  function newsTime(text) {
    var months = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
    var m = String(text || '').toLowerCase().match(/(?:(\d{1,2})\.\s*(?:und\s*\d{1,2}\.\s*)?)?([a-zäöü]+)\s+(\d{4})/);
    if (m) {
      var mi = months.indexOf(m[2]);
      if (mi > -1) return new Date(+m[3], mi, m[1] ? +m[1] : 1).getTime();
    }
    return Date.now();
  }

  // Meldung zum Aufklappen: zunächst Überschrift + 2 Zeilen, nach Klick der ganze Text
  function newsCollapsible(n) {
    var flyer = '';
    if (n.link) {
      var linkText = n.link_text || 'Als PDF ansehen';
      flyer = '<a class="kv-flyer" href="' + esc(safeUrl(n.link)) + '" target="_blank" rel="noopener">' +
        (n.bild ? '<img src="' + esc(safeUrl(n.bild)) + '" alt="' + esc(linkText) + '" loading="lazy">' : '') +
        '<span>' + esc(linkText) + '</span></a>';
    }
    return '<div class="news-item kv-collapsible"><span class="news-date">' + esc(n.datum) + '</span>' +
      '<h3 class="news-title">' + esc(n.titel) + '</h3>' +
      '<div class="kv-news-body">' + md(n.text) + flyer + '</div>' +
      '<button type="button" class="kv-news-toggle" aria-expanded="false">Weiterlesen ▾</button></div>';
  }

  function initNewsToggles(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.kv-collapsible'), function (box) {
      var body = box.querySelector('.kv-news-body');
      var btn = box.querySelector('.kv-news-toggle');
      var title = box.querySelector('.news-title');
      function toggle() {
        var open = box.classList.toggle('kv-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Weniger anzeigen ▴' : 'Weiterlesen ▾';
        // Beim Einklappen zurück zur Meldung springen, falls ihr Anfang nicht mehr im Bild ist
        if (!open && box.getBoundingClientRect().top < 0) {
          box.scrollIntoView({ block: 'start' });
        }
      }
      // Ist die Meldung ohnehin kurz, braucht sie keinen Knopf
      if (body.scrollHeight <= body.clientHeight + 4 && !body.querySelector('.kv-flyer')) {
        box.classList.add('kv-short');
        return;
      }
      btn.addEventListener('click', toggle);
      title.addEventListener('click', toggle);
    });
  }

  (function () {
    var s = document.createElement('style');
    s.textContent = '.kv-collapsible .kv-news-body{max-height:3.3em;overflow:hidden;position:relative}' +
      '.kv-collapsible .kv-news-body:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1.2em;background:linear-gradient(rgba(255,255,255,0),#fff)}' +
      '.kv-collapsible .kv-news-body>*:first-child{margin-top:0}' +
      '.kv-collapsible.kv-open .kv-news-body{max-height:none;overflow:visible}' +
      '.kv-collapsible.kv-open .kv-news-body:after,.kv-collapsible.kv-short .kv-news-body:after{display:none}' +
      '.kv-collapsible .news-title{cursor:pointer}.kv-collapsible.kv-short .news-title{cursor:default}' +
      '.kv-news-toggle{background:none;border:0;padding:.4em 0;margin-top:.3em;color:#661d4d;font-weight:600;font-size:.9em;cursor:pointer;font-family:inherit}' +
      '.kv-news-toggle:hover{text-decoration:underline}.kv-collapsible.kv-short .kv-news-toggle{display:none}' +
      '.kv-archiv-h{margin-top:2em}.kv-collapsible{scroll-margin-top:90px}';
    document.head.appendChild(s);
  })();

  // Darstellung des Flyer-Links (kleines Vorschaubild, in der Hausfarbe beschriftet)
  (function () {
    var s = document.createElement('style');
    s.textContent = '.kv-flyer{display:inline-flex;flex-direction:column;align-items:flex-start;gap:.5em;margin-top:.5em;text-decoration:none!important}' +
      '.kv-flyer img{width:170px;height:auto;border:1px solid #e5dbe1;border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,.12);transition:transform .2s ease,box-shadow .2s ease}' +
      '.kv-flyer:hover img{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.2)}' +
      '.kv-flyer span{color:#661d4d;font-weight:600;font-size:.9em}' +
      '.kv-flyer:hover span{text-decoration:underline}';
    document.head.appendChild(s);
  })();


  // ---------------------------------------------------------------------------
  // Einstieg: KV.init('program') im HTML der jeweiligen Seite
  // ---------------------------------------------------------------------------
  var STYLE = '.kv-quote{border-left:4px solid #661d4d;margin:1em 0;padding:.5em 1em;background:#faf6f8}' +
    '.kv-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;margin:1.5em 0}' +
    '.kv-tile{background:#fcfcfc;border:1px solid #eee;border-top:4px solid #661d4d;border-radius:4px;padding:1.2em}' +
    '.kv-tile h3{margin-top:0;color:#661d4d}.kv-hero{color:#661d4d}' +
    '.kv-person,.kv-topic,.kv-termin,.kv-faq{margin-bottom:2rem}' +
    '.kv-foto{width:120px;height:120px;object-fit:cover;border-radius:50%;float:right;margin:0 0 1em 1em}' +
    '.kv-person:after{content:"";display:block;clear:both}' +
    '.kv-empty{color:#666;font-style:italic}.kv-error{color:#b33}' +
    '.kv-text ul{margin:0 0 1em 1.2em;list-style:disc}.kv-text li{margin-bottom:.4em;line-height:1.5}' +
    '.kv-thumb{position:relative;flex:0 0 120px;width:120px;height:160px;margin-right:20px;border-radius:4px;overflow:hidden;' +
    'background:#f3eef1;border:1px solid #e5dbe1;display:flex;align-items:center;justify-content:center;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
    '.kv-thumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
    '.kv-thumb img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}' +
    '.kv-thumb-type{font-weight:bold;color:#661d4d;font-size:1.1em;letter-spacing:.05em}' +
    '.kv-thumb-video:after{content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;' +
    'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/22px no-repeat}' +
    '.kv-pm{display:block;padding:1.5em 0;border-bottom:1px solid #eee}' +
    '.kv-pm summary{cursor:pointer;list-style:none}.kv-pm summary::-webkit-details-marker{display:none}' +
    '.kv-pm summary .news-title:after{content:" ▸";color:#661d4d}.kv-pm[open] summary .news-title:after{content:" ▾"}' +
    '.kv-pm-sub{font-weight:600;font-size:1.05em}' +
    '.kv-pm-key{background:#faf6f8;border-left:4px solid #661d4d;padding:.8em 1em .2em;margin:1em 0}' +
    '.kv-pm-key ul{margin:0 0 .6em 1.2em;list-style:disc}' +
    '#kv-presse-kontakt{margin-top:2.5em}' +
    '#kv-feed{margin-top:2em;padding-top:1em;border-top:1px solid #eee}#kv-feed h2{margin-top:1em}' +
    '.kv-text ul.kv-feed-list{list-style:none;margin:0 0 1em 0;padding:0}' +
    '.kv-feed-list li{padding:.7em 0;border-bottom:1px solid #f0f0f0}' +
    '.kv-feed-list .news-date{margin-bottom:.2em}' +
    '.kv-feed-list a{color:#661d4d;font-weight:600;text-decoration:none}.kv-feed-list a:hover{text-decoration:underline}' +
    '.kv-feed-note{font-size:.85em;color:#777}' +
    '.kv-feed-hinweis{background:#f3f3f3;border:1px solid #d5d5d5;border-left:5px solid #666;padding:.8em 1em;margin:0 0 1em 0;font-size:.95em;color:#333;line-height:1.5}' +
    '.pageMenu .kv-grp-btn{display:flex;justify-content:space-between;align-items:center;width:100%;padding:20px 0 10px;margin:0;background:none;border:0;' +
    'font:inherit;font-size:18px;font-weight:bold;color:#A0A0A0;text-align:left;cursor:pointer;transition:color .1s ease-in-out}' +
    '.pageMenu .kv-grp-btn:hover,.pageMenu .kv-grp.active .kv-grp-btn{color:#000}' +
    '.pageMenu .kv-caret{font-size:.8em;transition:transform .15s ease}.pageMenu .kv-grp-open .kv-caret{transform:rotate(180deg)}' +
    '.pageMenu .kv-sub{list-style:none;margin:0 0 .6em 0;padding:0 0 0 .9em;display:none}.pageMenu .kv-grp-open .kv-sub{display:block}' +
    '.pageMenu .kv-sub li{border-bottom:0}.pageMenu .kv-sub li a{padding:.45em 0;font-size:16px;font-weight:600}' +
    '.pageMenu .kv-sub li.active a{color:#661d4d}' +
    '.pageMenu .kv-grp-btn:focus-visible,.pageMenu a:focus-visible{outline:2px solid #661d4d;outline-offset:2px}' +
    '.kv-einstiege{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:15px;margin:1.5em 0}' +
    '.kv-einstieg{display:block;background:#661d4d;color:#fff!important;border-radius:4px;padding:1.1em 1.2em;text-decoration:none!important;transition:background-color .2s}' +
    '.kv-einstieg:hover{background:#4a1437}.kv-einstieg b{display:block;font-size:1.15em;margin-bottom:.2em}.kv-einstieg span{font-size:.92em;opacity:.92}' +
    '.kv-nh details{border-bottom:1px solid #eee;padding:.8em 0}.kv-nh summary{cursor:pointer;font-weight:bold;color:#661d4d;font-size:1.05em}' +
    '.kv-nh details p{margin:.7em 0 0}' +
    '#antraege,.kv-person{scroll-margin-top:90px}' +
    '.kv-termin{box-sizing:border-box;max-width:100%}' +
    '.kv-termine-h{margin:2.2rem 0 1.2rem}.kv-termine-h-alt{margin-top:3rem;padding-top:1.6rem;border-top:1px solid #d5d5d5}' +
    '#content h2,#content h3,#content p,#content li,#content summary{overflow-wrap:anywhere;hyphens:auto}h1{overflow-wrap:break-word;hyphens:auto}.col.stretch{min-width:0}' +
    '.pageMenu .kv-grp-btn,.pageMenu a{-webkit-tap-highlight-color:transparent}' +
    '.kv-nh summary{padding:.55em 0}.kv-news-toggle{padding:.7em 0}.kv-flyer span{padding:.3em 0}' +
    '.kv-mini{display:flex;align-items:center;gap:20px;margin:0 0 1.5rem 0;padding:1em 1.2em;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px}' +
    '.kv-mini h3{margin:0 0 .2em}.kv-mini p{margin:0 0 .4em}.kv-foto-mini{float:none;margin:0;flex:0 0 96px;width:96px;height:96px}' +
    '.kv-cal{background:none;border:1px solid #661d4d;color:#661d4d;border-radius:4px;padding:.45em .9em;font:inherit;font-size:.9em;font-weight:600;cursor:pointer;margin-top:.4em}' +
    '.kv-cal:hover{background:#661d4d;color:#fff}.kv-cal-alle{margin:0 0 1.5em 0}' +
    '@media (max-width:600px){.kv-thumb{width:100%;flex-basis:auto;height:220px;margin:0 0 15px 0}}';

  // Favicon (BSW-"B" wie beim Landesverband Hessen), Dateien liegen lokal in /assets/icons/
  function favicons() {
    if (document.querySelector('link[rel~="icon"]')) return;
    [['icon', '/assets/icons/favicon-32.png', '32x32'],
     ['icon', '/assets/icons/favicon-192.png', '192x192'],
     ['apple-touch-icon', '/assets/icons/apple-touch-icon.png', '180x180']
    ].forEach(function (f) {
      var l = document.createElement('link');
      l.rel = f[0]; l.href = f[1]; l.sizes = f[2];
      if (f[0] === 'icon') l.type = 'image/png';
      document.head.appendChild(l);
    });
  }

  function init(page) {
    favicons();
    var st = document.createElement('style');
    st.textContent = STYLE;
    document.head.appendChild(st);
    buildMenu(page === 'start' ? 'kreisverband' : page);
    // Fußbereich: Impressum-Link führt auf die eigene Seite des Kreisverbands
    Array.prototype.forEach.call(document.querySelectorAll('a[href="https://he.bsw-vg.de/impressum/"]'), function (a) {
      a.setAttribute('href', '/Impressum/');
    });
    spendenLinks();
    footerKontaktLink();
    if (RENDER[page]) RENDER[page]();
  }

  // Ist der Spendenbereich ausgeschaltet, werden alle Links darauf ausgeblendet
  function spendenLinks() {
    load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (d) {
      if (!d || !d.spenden || d.spenden.anzeigen !== false) return;
      function hide() {
        Array.prototype.forEach.call(document.querySelectorAll('a[href*="spenden-section"]'), function (a) {
          var li = a.closest('li');
          (li || a).style.display = 'none';
        });
      }
      hide();
      window.addEventListener('load', function () { hide(); setTimeout(hide, 1500); });
    }).catch(function () {});
  }

  // ---------------------------------------------------------------------------
  // Downloadbereich mit Kategorien (überschreibt den Download-Renderer weiter oben)
  // Neue Struktur der JSON: { kategorien: [ { titel, eintraege: [ ... ] } ] }
  // Die alte flache Struktur { eintraege: [ ... ] } wird weiterhin dargestellt.
  // Überschriften-Design wie im Programm: BSW-Farbe, kleiner Abstand nach unten.
  // ---------------------------------------------------------------------------
  RENDER.downloads = function () {
    function itemHtml(d) {
      var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
      return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
        '<div class="download-title">' + esc(d.title) + '</div>' +
        '<div class="download-desc">' + esc(d.description) + '</div>' +
        (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
        '<div class="download-action">' + (/^https?:\/\//i.test(d.file || '')
          ? '<a href="' + esc(safeUrl(d.file)) + '" target="_blank" rel="noopener" class="btn-download">' + esc(d.knopf || 'Ansehen') + ' <span aria-hidden="true">↗</span></a>'
          : '<a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a>') + '</div></div>';
    }
    function listHtml(list) {
      return '<div class="download-list">' + list.map(itemHtml).join('') + '</div>';
    }
    return load('downloads.json').then(function (data) {
      header(data);
      var cats = (data && Array.isArray(data.kategorien)) ? data.kategorien : [];
      var html = '';
      cats.forEach(function (c) {
        var list = items(c);
        if (!list.length) return;
        html += '<div class="kv-kategorie" style="margin-bottom:2rem;padding-bottom:1rem;">' +
          '<h3 style="color:#661d4d;margin-bottom:0.5em;">' + esc(c.titel) + '</h3>' + listHtml(list) + '</div>';
      });
      if (!html) {
        var flat = items(data);
        if (flat.length) html = listHtml(flat);
      }
      setHtml('downloads-container', html || emptyNote('Materialien folgen in Kürze.'));
    }).catch(function (e) { showError('downloads-container', e); });
  };


  window.KV = { init: init, md: md };
})();
/*
 * kv.js – gemeinsame Logik für alle Seiten des BSW-Kreisverbands Wiesbaden
 *
 * - baut das Seitenmenü (links) an EINER Stelle auf (MENU unten anpassen)
 * - lädt die Inhalte jeder Seite aus ihrer JSON-Datei
 * - wandelt Texte mit einfacher Formatierung in HTML um (Absätze, Listen,
 *   **fett**, *kursiv*, [Linktext](https://…), ### Zwischenüberschrift, > Zitat)
 *
 * Die Texte selbst werden über das CMS unter /admin/ gepflegt.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Seitenmenü – Reihenfolge hier ändern, gilt dann für alle Seiten
  // ---------------------------------------------------------------------------
  // Ein Eintrag mit "children" ist ein aufklappbarer Bereich mit Untermenü,
  // ein Eintrag mit "path" ist ein direkter Link. "id" muss dem Namen in
  // KV.init('…') der jeweiligen Seite entsprechen. Social Media steht im Fuß.
  var MENU = [
    { label: 'Der Kreisverband', children: [
      { id: 'kreisverband', label: 'Über uns', path: '/Kreisverband_Wiesbaden/' },
      { id: 'vorstand', label: 'Menschen und Vorstand', path: '/Vorstand/' }
    ] },
    { label: 'Aktuelles', children: [
      { id: 'aktuelles', label: 'Nachrichten', path: '/Aktuelles/' },
      { id: 'presse', label: 'Pressemitteilungen', path: '/Presse/' },
      { id: 'artikel', label: 'Artikel und Meinungen', path: '/Artikel/' }
    ] },
    { label: 'Unsere Themen', children: [
      { id: 'program', label: 'Programm', path: '/Program/' },
      { id: 'antraege', label: 'Anträge der Fraktion', path: '/Fraktion/#antraege' }
    ] },
    { label: 'Vor Ort', children: [
      { id: 'fraktion', label: 'Fraktion im Rathaus', path: '/Fraktion/' }
    ] },
    { id: 'termine', label: 'Termine', path: '/Termine/' },
    { label: 'Mitmachen', children: [
      { id: 'mitreden', label: 'Mitreden und mitgestalten', path: '/Mitreden/' },
      { id: 'downloads', label: 'Downloadbereich', path: '/Downloadbereich/' },
      { id: 'social', label: 'Social Media', path: '/Social_Media/' },
      { id: 'kontakt', label: 'Kontakt', path: '/Kontakt/' }
    ] }
  ];

  // ---------------------------------------------------------------------------
  // Hilfsfunktionen
  // ---------------------------------------------------------------------------
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    var u = String(url || '').trim();
    if (/^(https?:|mailto:|tel:|\/|\.\.?\/|#)/i.test(u)) return u;
    if (/^[\w.\-]+$/.test(u)) return u; // reiner Dateiname
    return '#';
  }

  // Inline-Formatierung: **fett**, *kursiv*, [Text](URL)
  function inline(text) {
    var s = esc(text);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      var href = safeUrl(url.replace(/&amp;/g, '&'));
      var external = /^https?:/i.test(href);
      return '<a href="' + esc(href) + '"' + (external ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
    return s;
  }

  // Block-Formatierung: jede Zeile ein Absatz; "- " Liste; "### " Überschrift; "> " Zitat
  function md(text) {
    if (!text) return '';
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var html = '';
    var list = null;
    function closeList() {
      if (list) { html += '<ul>' + list.join('') + '</ul>'; list = null; }
    }
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) { closeList(); return; }
      if (/^[-•]\s+/.test(line)) {
        list = list || [];
        list.push('<li>' + inline(line.replace(/^[-•]\s+/, '')) + '</li>');
        return;
      }
      closeList();
      if (/^###\s+/.test(line)) html += '<h3>' + inline(line.replace(/^###\s+/, '')) + '</h3>';
      else if (/^>\s?/.test(line)) html += '<blockquote class="kv-quote"><p>' + inline(line.replace(/^>\s?/, '')) + '</p></blockquote>';
      else html += '<p>' + inline(line) + '</p>';
    });
    closeList();
    return html;
  }

  function el(id) { return document.getElementById(id); }

  function setHtml(id, html) {
    var node = el(id);
    if (node) node.innerHTML = html;
  }

  function load(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' für ' + url);
      return r.json();
    });
  }

  function items(data) {
    if (Array.isArray(data)) return data; // altes Format (reine Liste)
    return (data && Array.isArray(data.eintraege)) ? data.eintraege : [];
  }

  function showError(containerId, err) {
    console.error(err);
    setHtml(containerId, '<p class="kv-error">Die Inhalte konnten gerade nicht geladen werden. Bitte laden Sie die Seite neu.</p>');
  }

  // Überschrift und Einleitung (für alle Seiten gleich)
  function header(data) {
    if (!data || Array.isArray(data)) return;
    if (data.ueberschrift && el('kv-heading')) el('kv-heading').textContent = data.ueberschrift;
    setHtml('kv-intro', md(data.einleitung));
  }

  function emptyNote(text) {
    return '<p class="kv-empty">' + esc(text) + '</p>';
  }

  // ---------------------------------------------------------------------------
  // Menü
  // ---------------------------------------------------------------------------
  function buildMenu(activeId) {
    var ul = el('kv-menu');
    if (!ul) return;
    function link(m) {
      return '<li' + (m.id === activeId ? ' class="active"' : '') + '><a href="' + m.path + '" class="noUnderline"' +
        (m.id === activeId ? ' aria-current="page"' : '') + '>' + esc(m.label) + '</a></li>';
    }
    ul.innerHTML = MENU.map(function (m, i) {
      if (!m.children) return link(m);
      var has = m.children.some(function (c) { return c.id === activeId; });
      return '<li class="kv-grp' + (has ? ' active kv-grp-open' : '') + '">' +
        '<button type="button" class="kv-grp-btn" aria-expanded="' + (has ? 'true' : 'false') + '" aria-controls="kv-sub-' + i + '">' +
        '<span>' + esc(m.label) + '</span><span class="kv-caret" aria-hidden="true">▾</span></button>' +
        '<ul class="kv-sub" id="kv-sub-' + i + '">' + m.children.map(link).join('') + '</ul></li>';
    }).join('');
    Array.prototype.forEach.call(ul.querySelectorAll('.kv-grp-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var li = btn.parentNode;
        var open = li.classList.toggle('kv-grp-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  }

  // Fußbereich: „Social Media“ entfällt (steht unter Mitmachen); „Kontakt“ als letzter Punkt hinter „Datenschutz“
  function footerKontaktLink() {
    var ul = document.querySelector('footer .footerMenu ul.menu');
    if (!ul) return;
    Array.prototype.forEach.call(ul.querySelectorAll('a[href="/Social_Media/"]'), function (a) { a.parentNode.parentNode.removeChild(a.parentNode); });
    if (ul.querySelector('a[href="/Kontakt/"]')) return;
    var li = document.createElement('li');
    li.innerHTML = '<a href="/Kontakt/">Kontakt</a>';
    ul.appendChild(li);
  }

  // ---------------------------------------------------------------------------
  // Renderer je Seite
  // ---------------------------------------------------------------------------
  function personCards(list) {
    return list.map(function (p) {
      var foto = p.foto ? '<img class="kv-foto" src="' + esc(safeUrl(p.foto)) + '" alt="' + esc(p.name) + '">' : '';
      return '<div class="kv-person"' + (p.id ? ' id="' + esc(p.id) + '"' : '') + '>' + foto +
        '<h3 style="margin-bottom:0.2em;">' + esc(p.name) + '</h3>' +
        '<p style="margin-bottom:0.8em;"><b>' + esc(p.role) + '</b></p>' +
        md(p.bio) + '</div>';
    }).join('');
  }

  // Liste im Pressemitteilungs-Format (Vorschaubild, Titel, Zusammenfassung); für Presse und Artikel
  function pmPage(file, containerId, emptyText) {
      return load(file).then(function (data) {
        header(data);
        // Nur freigegebene Mitteilungen zeigen (Feld "veroeffentlicht" im CMS)
        var list = items(data).filter(function (p) { return p.veroeffentlicht !== false; });
        if (!document.getElementById('kv-presse-style')) {
          var pst = document.createElement('style');
          pst.id = 'kv-presse-style';
          pst.textContent = '.kv-pmlist{display:flex;flex-direction:column;gap:15px;margin-top:20px}' +
            '.kv-pmrow{display:flex;align-items:center;gap:20px;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.kv-pmrow:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.kv-pmthumb{flex:0 0 120px;width:120px;aspect-ratio:3/4;display:block;overflow:hidden;border-radius:4px;background:#f3eef1;border:1px solid #e5dbe1;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
            '.kv-pmthumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
            '.kv-pmthumb img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}' +
            '.kv-pmthumb-video{position:relative}.kv-pmthumb-video:after{content:"";position:absolute;top:50%;left:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;' +
            'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/20px no-repeat}' +
            '.kv-pmrow-info{flex:1}' +
            '.kv-pmrow-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:6px;line-height:1.35}' +
            '.kv-pmrow-desc{font-size:.92em;color:#555;line-height:1.5;margin-bottom:8px}' +
            '.kv-pmrow-desc p{margin:0}' +
            '.kv-pmrow-desc a{color:#661d4d;font-weight:600;text-decoration:underline}' +
            '.kv-pmrow-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '@media (max-width:700px){.kv-pmrow{flex-direction:column;align-items:flex-start}.kv-pmthumb{flex-basis:auto;width:100%;max-width:200px}}';
          document.head.appendChild(pst);
        }
        setHtml(containerId, list.length
          ? '<div class="kv-pmlist">' + list.map(function (p, i) {
              if (!p.zusammenfassung) return pmItem(p, i === 0);
              var pdf = esc(safeUrl(p.pdf || p.ziel));
              var text = md(p.zusammenfassung).replace(/<a href="(\/[^"]*\.pdf)"/g, '<a href="$1" target="_blank" rel="noopener"');
              var bild = p.vorschau ? '<img src="' + esc(safeUrl(p.vorschau)) + '" alt="" loading="lazy">' : '';
              return '<div class="kv-pmrow" id="' + pmSlug(p) + '">' +
                '<a class="kv-pmthumb' + (p.video ? ' kv-pmthumb-video' : '') + '" href="' + pdf + '" target="_blank" rel="noopener" aria-label="' + esc(p.titel + (p.video ? ' (Video öffnen, externe Seite)' : ' (PDF öffnen)')) + '">' + bild + '</a>' +
                '<div class="kv-pmrow-info"><div class="kv-pmrow-title">' + esc(p.titel) + '</div>' +
                '<div class="kv-pmrow-desc">' + text + '</div>' +
                '<div class="kv-pmrow-meta">' + esc(p.meta || p.datum) + '</div></div></div>';
            }).join('') + '</div>' + (data.hinweis_extern ? '<div class="kv-feed-hinweis" role="note" style="margin-top:20px">' + md(data.hinweis_extern) + '</div>' : '')
          : emptyNote(emptyText));
        setHtml('kv-presse-kontakt', md(data.pressekontakt || ''));
        // Direktlink auf eine ältere Mitteilung: aufklappen und hinscrollen
        var target = location.hash && document.getElementById(location.hash.slice(1));
        if (target) { if (target.tagName === 'DETAILS') target.open = true; target.scrollIntoView(); }
      }).catch(function (e) { showError(containerId, e); });
  }

  // ---------------------------------------------------------------------------
  // Kalenderdatei (.ics) aus den Terminen: Datum und Uhrzeit werden aus den Textfeldern gelesen
  // ---------------------------------------------------------------------------
  var MONATE = { januar: 1, februar: 2, 'märz': 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };

  function parseTermin(t) {
    var d = /(\d{1,2})\.\s*([A-Za-zÄÖÜäöüß]+)\s+(\d{4})/.exec(t.datum || '');
    if (!d) return null;
    var m = MONATE[d[2].toLowerCase()];
    if (!m) return null;
    var tm = /(\d{1,2}):(\d{2})/.exec(t.uhrzeit || '');
    return { y: +d[3], m: m, d: +d[1], h: tm ? +tm[1] : null, min: tm ? +tm[2] : 0 };
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function icsText(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function icsFold(line) {
    var out = '';
    while (line.length > 74) { out += line.slice(0, 74) + '\r\n '; line = line.slice(74); }
    return out + line;
  }

  function makeIcs(pairs) {
    var stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
    var events = [];
    pairs.forEach(function (pr) {
      var t = pr[0], p = parseTermin(t);
      if (!p) return;
      var day = p.y + pad2(p.m) + pad2(p.d);
      var l = ['BEGIN:VEVENT', 'UID:' + day + '-' + pr[1] + '@bsw-wiesbaden-kv.de', 'DTSTAMP:' + stamp];
      if (p.h == null) l.push('DTSTART;VALUE=DATE:' + day);
      else { l.push('DTSTART:' + day + 'T' + pad2(p.h) + pad2(p.min) + '00'); l.push('DURATION:PT2H'); }
      l.push('SUMMARY:' + icsText(t.titel));
      if (t.ort) l.push('LOCATION:' + icsText(t.ort));
      l.push('DESCRIPTION:' + icsText('BSW Wiesbaden' + (t.uhrzeit ? ' – ' + t.uhrzeit : '') + '. Die Dauer ist nicht angegeben (hier: 2 Stunden). Mehr unter https://www.bsw-wiesbaden-kv.de/Termine/'));
      l.push('END:VEVENT');
      events.push(l.map(icsFold).join('\r\n'));
    });
    if (!events.length) return '';
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//BSW Wiesbaden//Termine//DE\r\nCALSCALE:GREGORIAN\r\n' + events.join('\r\n') + '\r\nEND:VCALENDAR\r\n';
  }

  function downloadFile(name, text) {
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  var RENDER = {
    start: function () {
      var kv = load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (data) {
        var s = data.startseite || {};
        var html = '';
        if (s.titel) html += '<h2 class="kv-hero">' + esc(s.titel) + '</h2>';
        html += md(s.text);
        html += '<div class="kv-einstiege">' +
          '<a class="kv-einstieg" href="/Aktuelles/"><b>Aktuelles</b><span>Nachrichten und Pressemitteilungen</span></a>' +
          '<a class="kv-einstieg" href="/Termine/"><b>Termine</b><span>Veranstaltungen und Sitzungen</span></a>' +
          '<a class="kv-einstieg" href="/Mitreden/"><b>Mitmachen</b><span>Anliegen schicken, Unterstützer werden</span></a></div>';
        if (Array.isArray(data.leitlinien) && data.leitlinien.length) {
          html += '<div class="kv-tiles">' + data.leitlinien.map(function (l) {
            return '<div class="kv-tile"><h3>' + esc(l.titel) + '</h3>' + md(l.text) + '</div>';
          }).join('') + '</div>';
        }
        setHtml('kv-start', html);
        // „Neu hier?“ – kurze Antworten für den Einstieg (Inhalt: kreisverband.json, Feld neu_hier)
        var nh = data.neu_hier;
        if (nh && Array.isArray(nh.fragen) && nh.fragen.length && !el('kv-neu-hier')) {
          var host = el('news-container');
          var wrap = host && host.closest('.kv-text');
          if (wrap) {
            var sec = document.createElement('section');
            sec.className = 'kv-section kv-nh';
            sec.id = 'kv-neu-hier';
            sec.innerHTML = '<h2>' + esc(nh.ueberschrift || 'Neu hier?') + '</h2>' + md(nh.einleitung) +
              nh.fragen.map(function (f) {
                return '<details><summary>' + esc(f.frage) + '</summary>' + md(f.antwort) + '</details>';
              }).join('');
            wrap.appendChild(sec);
          }
        }
      }).catch(function (e) { console.error(e); });

      var news = load('/Aktuelles/aktuelles.json').then(function (data) {
        var list = items(data).slice(0, 3);
        setHtml('news-container', list.length ? list.map(newsItem).join('') : emptyNote('Neue Meldungen folgen in Kürze.'));
      }).catch(function (e) { showError('news-container', e); });
      return Promise.all([kv, news]);
    },

    kreisverband: function () {
      return load('kreisverband.json').then(function (data) {
        header(data);
        var html = '';
        if (Array.isArray(data.leitlinien) && data.leitlinien.length) {
          html += '<div class="kv-tiles">' + data.leitlinien.map(function (l) {
            return '<div class="kv-tile"><h3>' + esc(l.titel) + '</h3>' + md(l.text) + '</div>';
          }).join('') + '</div>';
        }
        html += md(data.rathaus);
        setHtml('intro-container', html);
        var sp = data.spenden || {};
        var spSection = el('spenden-section');
        if (sp.anzeigen === false) {
          if (spSection) { spSection.hidden = true; spSection.style.display = 'none'; }
          setHtml('spenden-container', '');
        } else {
          if (spSection) { spSection.hidden = false; spSection.style.display = ''; }
          setHtml('spenden-container',
            md(sp.text) +
            '<p><b>Kontoinhaber:</b> ' + esc(sp.kontoinhaber) + '</p>' +
            '<p><b>IBAN:</b> ' + esc(sp.iban) + '</p>' +
            '<p><b>Verwendungszweck:</b> ' + esc(sp.verwendungszweck) + '</p>' +
            (sp.hinweis ? '<p class="kv-feed-note">' + esc(sp.hinweis) + '</p>' : ''));
          if (location.hash === '#spenden-section' && spSection) spSection.scrollIntoView();
        }
      }).catch(function (e) { showError('intro-container', e); });
    },

    vorstand: function () {
      return load('vorstand.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('vorstand-container', list.length ? personCards(list) : emptyNote('Die Vorstellung des Vorstands folgt in Kürze.'));
        setHtml('kv-outro', md(data.schlusswort));
        if (location.hash && el(location.hash.slice(1))) el(location.hash.slice(1)).scrollIntoView();
                var m = data.menschen || {};
        setHtml('kv-menschen', (m.ueberschrift ? '<h2>' + esc(m.ueberschrift) + '</h2>' : '') + md(m.einleitung) + (m.hinweis ? emptyNote(m.hinweis) : ''));
      }).catch(function (e) { showError('vorstand-container', e); });
    },

    fraktion: function () {
      // Personen stehen nur in Vorstand/vorstand.json; hier genügt {"person": "kennung", "role": "Funktion in der Fraktion"}.
      // Kontaktdaten der Fraktion stehen in Kontakt/kontakt.json (Eintrag mit "bereich": "fraktion").
      var people = load('/Vorstand/vorstand.json').then(function (d) { return items(d); }).catch(function () { return []; });
      var kontakte = load('/Kontakt/kontakt.json').then(function (d) { return items(d); }).catch(function () { return []; });
      return Promise.all([load('fraktion.json'), people, kontakte]).then(function (res) {
        var data = res[0], pool = res[1], kontaktListe = res[2];
        header(data);
        var list = items(data);
        var antr = (Array.isArray(data.antraege) ? data.antraege : []).map(function (d) {
          var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
          return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
            '<div class="download-title">' + esc(d.title) + '</div>' +
            '<div class="download-desc">' + esc(d.description) + '</div>' +
            (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
            '<div class="download-action"><a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a></div></div>';
        }).join('');
        if (antr && !document.getElementById('kv-antraege-style')) {
          var st = document.createElement('style');
          st.id = 'kv-antraege-style';
          st.textContent = '.download-list{margin-top:20px;display:flex;flex-direction:column;gap:15px}' +
            '.download-item{display:flex;justify-content:space-between;align-items:center;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.download-item:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.download-info{flex:1;padding-right:20px}' +
            '.download-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:5px}' +
            '.download-desc{font-size:.9em;color:#666;margin-bottom:10px}' +
            '.download-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '.btn-download{display:inline-block;background-color:#661d4d;color:#fff!important;padding:10px 20px;text-decoration:none!important;border-radius:4px;font-weight:bold;white-space:nowrap;transition:background-color .2s}' +
            '.btn-download:hover{background-color:#4a1437}' +
            '@media (max-width:600px){.download-item{flex-direction:column;align-items:flex-start}.download-info{margin-bottom:15px;padding-right:0}}';
          document.head.appendChild(st);
        }
        var kf = kontaktListe.filter(function (k) { return k.bereich === 'fraktion'; })[0];
        var kontaktHtml = kf
          ? md('**Kontakt zur Fraktion:** ' + [kf.anschrift,
              kf.email ? 'E-Mail: [' + kf.email + '](mailto:' + kf.email + ')' : '',
              kf.phone ? 'Telefon: [' + kf.phone + '](tel:' + String(kf.phone).replace(/\s/g, '') + ')' : ''].filter(Boolean).join(' · '))
          : md(data.kontakt);
        var cards = list.map(function (e) {
          var p = e.person && pool.filter(function (x) { return x.id === e.person; })[0];
          if (!p) return personCards([e]);
          var foto = p.foto ? '<img class="kv-foto kv-foto-mini" src="' + esc(safeUrl(p.foto)) + '" alt="' + esc(p.name) + '">' : '';
          return '<div class="kv-mini">' + foto + '<div><h3>' + esc(p.name) + '</h3><p><b>' + esc(e.role || p.role) + '</b></p>' +
            '<p><a href="/Vorstand/#' + esc(p.id) + '">Vorstellung und Lebenslauf ansehen</a></p></div></div>';
        }).join('');
        setHtml('fraktion-container', cards + md(data.arbeit) +
          (antr ? md('### ' + (data.antraege_titel || 'Unsere Anträge')).replace('<h3>', '<h3 id="antraege">') + '<div class="download-list">' + antr + '</div>' : '') +
          kontaktHtml);
        if (location.hash === '#antraege' && el('antraege')) el('antraege').scrollIntoView();
      }).catch(function (e) { showError('fraktion-container', e); });
    },

    menschen: function () {
      return load('menschen.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('menschen-container', list.length ? personCards(list) : emptyNote('Porträts unserer Mitglieder folgen in Kürze.'));
      }).catch(function (e) { showError('menschen-container', e); });
    },

    program: function () {
      return load('program.json').then(function (data) {
        header(data);
        setHtml('program-container', items(data).map(function (t) {
          return '<div class="kv-topic"><h3>' + esc(t.title) + '</h3>' + md(t.text) +
            (t.gut_zu_sagen ? '<blockquote class="kv-quote"><p><b>Gut zu sagen:</b> ' + inline(t.gut_zu_sagen) + '</p></blockquote>' : '') +
            '</div>';
        }).join(''));
      }).catch(function (e) { showError('program-container', e); });
    },

    termine: function () {
      return load('termine.json').then(function (data) {
        header(data);
        // Neueste bzw. zukünftige Termine oben, älteste unten (nach Datum sortiert, bei gleichem Tag bleibt die Reihenfolge der Datei)
        var list = items(data).map(function (t, i) { return { t: t, d: newsTime(t.datum), i: i }; })
          .sort(function (a, b) { return (b.d - a.d) || (a.i - b.i); })
          .map(function (x) { return x.t; });
        setHtml('termine-container', list.length ? (list.some(function (t) { return parseTermin(t); })
          ? '<button type="button" class="kv-cal kv-cal-alle" data-cal="alle">Alle Termine als Kalenderdatei (.ics)</button>' : '') +
          list.map(function (t, i) {
          return '<div class="kv-termin"><h3>' + esc(t.titel) + '</h3>' +
            '<div class="termin-meta"><b>Wann:</b> ' + esc(t.datum) + (t.uhrzeit ? ', ' + esc(t.uhrzeit) : '') + '<br>' +
            '<b>Wo:</b> ' + esc(t.ort) + '</div>' + md(t.beschreibung) +
            (parseTermin(t) ? '<button type="button" class="kv-cal" data-cal="' + i + '">In den Kalender eintragen (.ics)</button>' : '') + '</div>';
        }).join('') : emptyNote('Neue Termine werden in Kürze bekanntgegeben.'));
        var box = el('termine-container');
        if (box && !box.getAttribute('data-cal-init')) {
          box.setAttribute('data-cal-init', '1');
          box.addEventListener('click', function (ev) {
            var b = ev.target.closest && ev.target.closest('[data-cal]');
            if (!b) return;
            var which = b.getAttribute('data-cal');
            var sel = which === 'alle' ? list.map(function (t, i) { return [t, i]; }) : [[list[+which], +which]];
            var ics = makeIcs(sel);
            if (ics) downloadFile(which === 'alle' ? 'bsw-wiesbaden-termine.ics' : 'bsw-wiesbaden-termin.ics', ics);
          });
        }
      }).catch(function (e) { showError('termine-container', e); });
    },

    mitreden: function () {
      // Ist der Spendenbereich ausgeschaltet, entfällt auch die Karte, die darauf verweist
      var spenden = load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (d) {
        return !!(d && d.spenden && d.spenden.anzeigen === false);
      }).catch(function () { return false; });
      return Promise.all([load('mitreden.json'), spenden]).then(function (res) {
        var data = res[0], spendenAus = res[1];
        header(data);
        var cards = items(data).filter(function (m) {
          return !(spendenAus && /spenden-section/.test(m.link || ''));
        }).map(function (m) {
          return '<div><h3>' + esc(m.title) + '</h3>' + md(m.text) +
            (m.link ? '<a href="' + esc(safeUrl(m.link)) + '" class="btn-bsw">' + esc(m.action || 'Mehr') + '</a>' : '') + '</div>';
        }).join('');
        var faq = (data.fragen || []).map(function (f) {
          return '<div class="kv-faq"><h3>' + esc(f.frage) + '</h3>' + md(f.antwort) + '</div>';
        }).join('');
        setHtml('mitreden-container', cards);
        setHtml('kv-faq', faq ? '<h2>' + esc(data.fragen_ueberschrift || 'Häufige Fragen') + '</h2>' + faq : '');
      }).catch(function (e) { showError('mitreden-container', e); });
    },

    aktuelles: function () {
      load('aktuelles.json').then(function (data) {
        header(data);
        var list = items(data);
        if (!list.length) {
          setHtml('aktuelles-container', emptyNote('Neue Meldungen folgen in Kürze.'));
          return;
        }
        // Neueste zuerst; Meldungen, die älter als 3 Monate sind, kommen ins Archiv
        var dated = list.map(function (n, i) { return { n: n, t: newsTime(n.datum), i: i }; });
        dated.sort(function (a, b) { return (b.t - a.t) || (a.i - b.i); });
        var limit = new Date();
        limit.setMonth(limit.getMonth() - 3);
        var current = dated.filter(function (d) { return d.t >= limit.getTime(); });
        var archive = dated.filter(function (d) { return d.t < limit.getTime(); });
        function block(arr) { return arr.map(function (d) { return newsCollapsible(d.n); }).join(''); }
        setHtml('aktuelles-container',
          block(current) +
          (archive.length ? '<h2 class="kv-archiv-h">Nachrichten-Archiv</h2>' + block(archive) : ''));
        initNewsToggles(document.getElementById('aktuelles-container'));
      }).catch(function (e) { showError('aktuelles-container', e); });

      // Lesetipps: NachDenkSeiten (stündlich per GitHub Action aktualisiert)
      load('nachdenkseiten.json').then(function (feed) {
        var list = (feed && feed.eintraege) || [];
        if (!list.length) return;
        setHtml('kv-feed',
          '<h2>Externe Beiträge: ' + esc(feed.quelle || 'NachDenkSeiten') + '</h2>' +
          '<div class="kv-feed-hinweis" role="note"><b>Hinweis: Fremde Inhalte.</b> Die folgenden Artikel stammen von ' +
          '<a href="' + esc(safeUrl(feed.quelle_url)) + '" target="_blank" rel="noopener">nachdenkseiten.de</a>, nicht vom BSW Kreisverband Wiesbaden. ' +
          'Wir haben sie weder verfasst noch geprüft; die Anzeige wird automatisch aktualisiert.' +
          '</div>' +
          '<ul class="kv-feed-list">' + list.map(function (f) {
            return '<li><span class="news-date">' + esc(f.datum) + (f.autor ? ' · ' + esc(f.autor) : '') + '</span>' +
              '<a href="' + esc(safeUrl(f.link)) + '" target="_blank" rel="noopener">' + esc(f.titel) + '</a></li>';
          }).join('') + '</ul>' +
          '<p class="kv-feed-note">Für die Inhalte ist allein der jeweilige Anbieter verantwortlich. Die Links öffnen eine externe Seite.</p>');
      }).catch(function (e) { console.warn('Feed nicht geladen', e); });
    },

    presse: function () { return pmPage('presse.json', 'presse-container', 'Aktuelle Pressemitteilungen folgen in Kürze.'); },

    artikel: function () { return pmPage('artikel.json', 'artikel-container', 'Artikel und Meinungsbeiträge folgen in Kürze.'); },

    social: function () {
      return load('social_media.json').then(function (data) {
        header(data);
        var list = items(data).filter(function (s) { return s.url && s.url !== '#'; });
        var kanaele = list.map(function (s) {
          return '<a class="social-card" href="' + esc(safeUrl(s.url)) + '" target="_blank" rel="noopener" title="' + esc(s.platform) + ' (öffnet eine externe Seite)">' +
            '<div class="social-platform">' + esc(s.platform) + ' <span aria-hidden="true">↗</span></div>' +
            '<div class="social-desc">' + esc(s.description) + '</div></a>';
        }).join('');
        var videos = (Array.isArray(data.videos) ? data.videos : []).map(function (v) {
          var bild = v.vorschau ? '<img src="' + esc(safeUrl(v.vorschau)) + '" alt="' + esc(v.alt || '') + '" loading="lazy">' : '';
          return '<div class="kv-video">' +
            '<a class="kv-vthumb" href="' + esc(safeUrl(v.url)) + '" target="_blank" rel="noopener" aria-label="' + esc('Video ansehen: ' + v.title + ' (öffnet eine externe Seite)') + '">' + bild + '</a>' +
            '<div class="kv-video-info"><div class="kv-video-title">' + esc(v.title) + '</div>' +
            '<div class="kv-video-desc">' + esc(v.description) + '</div>' +
            '<div class="kv-video-meta">' + esc(v.meta || '') + '</div></div>' +
            '<div class="kv-video-action"><a class="kv-video-btn" href="' + esc(safeUrl(v.url)) + '" target="_blank" rel="noopener">Video ansehen <span aria-hidden="true">↗</span></a></div></div>';
        }).join('');
        if (!document.getElementById('kv-social-style')) {
          var st = document.createElement('style');
          st.id = 'kv-social-style';
          st.textContent = '.social-card{justify-content:flex-start!important}.social-desc{overflow-wrap:anywhere}' +
            '.kv-videos{display:flex;flex-direction:column;gap:15px;margin-top:20px}' +
            '.kv-video{display:flex;align-items:center;gap:20px;padding:20px;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px;transition:box-shadow .2s ease}' +
            '.kv-video:hover{box-shadow:0 4px 8px rgba(0,0,0,.05)}' +
            '.kv-vthumb{position:relative;flex:0 0 200px;width:200px;aspect-ratio:16/9;display:block;overflow:hidden;border-radius:4px;background:#f3eef1;border:1px solid #e5dbe1;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
            '.kv-vthumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
            '.kv-vthumb img{width:100%;height:100%;object-fit:cover;display:block}' +
            '.kv-vthumb:after{content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;' +
            'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/22px no-repeat}' +
            '.kv-video-info{flex:1}' +
            '.kv-video-title{font-size:1.1em;font-weight:bold;color:#333;margin-bottom:5px}' +
            '.kv-video-desc{font-size:.9em;color:#666;margin-bottom:10px;line-height:1.45}' +
            '.kv-video-meta{font-size:.8em;color:#999;text-transform:uppercase;font-weight:bold}' +
            '.kv-video-btn{display:inline-block;background-color:#661d4d;color:#fff!important;padding:10px 20px;text-decoration:none!important;border-radius:4px;font-weight:bold;white-space:nowrap;transition:background-color .2s}' +
            '.kv-video-btn:hover{background-color:#4a1437}' +
            '@media (max-width:700px){.kv-video{flex-direction:column;align-items:flex-start}.kv-vthumb{flex-basis:auto;width:100%}}';
          document.head.appendChild(st);
        }
        var h3 = 'style="color:#661d4d;margin:1.5em 0 .5em;"';
        setHtml('social-container',
          '<h3 ' + h3 + '>' + esc(data.kanaele_titel || 'Unsere Kanäle') + '</h3>' +
          '<div class="social-grid">' + kanaele + '</div>' +
          (videos ? '<h3 ' + h3 + '>' + esc(data.videos_titel || 'Videos') + '</h3>' +
            '<div class="kv-videos">' + videos + '</div>' : '') +
          (data.hinweis_extern ? '<div class="kv-feed-hinweis" role="note" style="margin-top:20px">' + md(data.hinweis_extern) + '</div>' : ''));
      }).catch(function (e) { showError('social-container', e); });
    },

    kontakt: function () {
      return load('kontakt.json').then(function (data) {
        header(data);
        if (!document.getElementById('kv-kontakt-style')) {
          var kst = document.createElement('style'); kst.id = 'kv-kontakt-style';
          kst.textContent = '@supports (grid-template-rows: subgrid){.contact-grid{grid-auto-rows:auto}' +
            '.contact-grid .contact-card{display:grid;grid-row:span 5;grid-template-rows:subgrid;row-gap:0}' +
            '.contact-grid .kv-leer{margin:0;min-height:0}}';
          document.head.appendChild(kst);
        }
        var leer = '<div class="kv-leer"></div>';
        setHtml('kontakt-container', '<div class="contact-grid">' + items(data).map(function (p) {
          var phone = p.phone ? '<div class="contact-detail"><span>📞</span> <a href="tel:' + esc(String(p.phone).replace(/\s/g, '')) + '">' + esc(p.phone) + '</a></div>' : '';
          var mail = !p.email ? '' : (/@/.test(p.email)
            ? '<div class="contact-detail"><span>✉️</span> <a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a></div>'
            : '<div class="contact-detail"><span>✉️</span> ' + esc(p.email) + '</div>');
          return '<div class="contact-card"><div class="contact-role">' + esc(p.role) + '</div>' +
            '<h3 class="contact-name">' + esc(p.name) + '</h3>' + (p.anschrift ? '<div class="contact-detail"><span>📍</span> ' + esc(p.anschrift) + '</div>' : leer) + (mail || leer) + (phone || leer) + '</div>';
        }).join('') + '</div>' + md(data.hinweis));
      }).catch(function (e) { showError('kontakt-container', e); });
    },

    downloads: function () {
      return load('downloads.json').then(function (data) {
        header(data);
        var list = items(data);
        setHtml('downloads-container', list.length ? '<div class="download-list">' + list.map(function (d) {
          var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
          return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
            '<div class="download-title">' + esc(d.title) + '</div>' +
            '<div class="download-desc">' + esc(d.description) + '</div>' +
            (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
            '<div class="download-action"><a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a></div></div>';
        }).join('') + '</div>' : emptyNote('Materialien folgen in Kürze.'));
      }).catch(function (e) { showError('downloads-container', e); });
    }
  };

  // Vorschaubild für den Downloadbereich: anklickbar, öffnet die Datei in neuem Tab.
  // Reihenfolge: eigenes Vorschaubild (Feld "vorschau") > Bilddatei selbst > Symbol mit Dateityp
  function downloadThumb(d) {
    var file = safeUrl(d.file);
    var isImage = /\.(jpe?g|png|gif|webp|svg)$/i.test(file);
    var isVideo = /\.(mp4|webm|mov|m4v)$/i.test(file);
    var src = d.vorschau ? safeUrl(d.vorschau) : (isImage ? file : '');
    var label = 'Vorschau öffnen: ' + (d.title || file);
    var inner = src
      ? '<img src="' + esc(src) + '" alt="' + esc(label) + '" loading="lazy">'
      : '<span class="kv-thumb-type">' + esc((file.split('.').pop() || 'Datei').toUpperCase()) + '</span>';
    return '<a class="kv-thumb' + (isVideo ? ' kv-thumb-video' : '') + '" href="' + esc(file) + '" target="_blank" rel="noopener" title="' + esc(label) + '">' + inner + '</a>';
  }

    // Pressemitteilung: neueste ausgeklappt, ältere zum Aufklappen; Anker für Direktlinks (#pm-…)
  function pmSlug(p) {
    return 'pm-' + String(p.titel || '').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }

  function pmBody(p) {
    return (p.untertitel ? '<p class="kv-pm-sub">' + esc(p.untertitel) + '</p>' : '') +
      (p.kernpunkte ? '<div class="kv-pm-key">' + md(p.kernpunkte) + '</div>' : '') +
      md(p.text) +
      (p.pdf ? '<p><a class="btn-bsw" href="' + esc(safeUrl(p.pdf)) + '" target="_blank" rel="noopener" download>PDF herunterladen</a></p>' : '');
  }

  function pmItem(p, open) {
    var head = '<span class="news-date">Wiesbaden, ' + esc(p.datum) + '</span><h3 class="news-title">' + esc(p.titel) + '</h3>';
    var id = pmSlug(p);
    if (open) return '<article class="kv-pm" id="' + id + '">' + head + pmBody(p) + '</article>';
    return '<details class="kv-pm" id="' + id + '"><summary>' + head + '</summary>' + pmBody(p) + '</details>';
  }

  function newsItem(n) {
    // Optional: Link (z. B. PDF) mit kleinem Vorschaubild unter dem Text
    var flyer = '';
    if (n.link) {
      var linkText = n.link_text || 'Als PDF ansehen';
      flyer = '<a class="kv-flyer" href="' + esc(safeUrl(n.link)) + '" target="_blank" rel="noopener">' +
        (n.bild ? '<img src="' + esc(safeUrl(n.bild)) + '" alt="' + esc(linkText) + '" loading="lazy">' : '') +
        '<span>' + esc(linkText) + '</span></a>';
    }
    return '<div class="news-item"><span class="news-date">' + esc(n.datum) + '</span>' +
      '<h3 class="news-title">' + esc(n.titel) + '</h3>' + md(n.text) + flyer + '</div>';
  }

  // Datum einer Meldung als Zahl (z. B. "3. und 4. Dezember 2026" oder "Mai 2026"); unlesbar = aktuell
  function newsTime(text) {
    var months = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
    var m = String(text || '').toLowerCase().match(/(?:(\d{1,2})\.\s*(?:und\s*\d{1,2}\.\s*)?)?([a-zäöü]+)\s+(\d{4})/);
    if (m) {
      var mi = months.indexOf(m[2]);
      if (mi > -1) return new Date(+m[3], mi, m[1] ? +m[1] : 1).getTime();
    }
    return Date.now();
  }

  // Meldung zum Aufklappen: zunächst Überschrift + 2 Zeilen, nach Klick der ganze Text
  function newsCollapsible(n) {
    var flyer = '';
    if (n.link) {
      var linkText = n.link_text || 'Als PDF ansehen';
      flyer = '<a class="kv-flyer" href="' + esc(safeUrl(n.link)) + '" target="_blank" rel="noopener">' +
        (n.bild ? '<img src="' + esc(safeUrl(n.bild)) + '" alt="' + esc(linkText) + '" loading="lazy">' : '') +
        '<span>' + esc(linkText) + '</span></a>';
    }
    return '<div class="news-item kv-collapsible"><span class="news-date">' + esc(n.datum) + '</span>' +
      '<h3 class="news-title">' + esc(n.titel) + '</h3>' +
      '<div class="kv-news-body">' + md(n.text) + flyer + '</div>' +
      '<button type="button" class="kv-news-toggle" aria-expanded="false">Weiterlesen ▾</button></div>';
  }

  function initNewsToggles(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.kv-collapsible'), function (box) {
      var body = box.querySelector('.kv-news-body');
      var btn = box.querySelector('.kv-news-toggle');
      var title = box.querySelector('.news-title');
      function toggle() {
        var open = box.classList.toggle('kv-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Weniger anzeigen ▴' : 'Weiterlesen ▾';
        // Beim Einklappen zurück zur Meldung springen, falls ihr Anfang nicht mehr im Bild ist
        if (!open && box.getBoundingClientRect().top < 0) {
          box.scrollIntoView({ block: 'start' });
        }
      }
      // Ist die Meldung ohnehin kurz, braucht sie keinen Knopf
      if (body.scrollHeight <= body.clientHeight + 4 && !body.querySelector('.kv-flyer')) {
        box.classList.add('kv-short');
        return;
      }
      btn.addEventListener('click', toggle);
      title.addEventListener('click', toggle);
    });
  }

  (function () {
    var s = document.createElement('style');
    s.textContent = '.kv-collapsible .kv-news-body{max-height:3.3em;overflow:hidden;position:relative}' +
      '.kv-collapsible .kv-news-body:after{content:"";position:absolute;left:0;right:0;bottom:0;height:1.2em;background:linear-gradient(rgba(255,255,255,0),#fff)}' +
      '.kv-collapsible .kv-news-body>*:first-child{margin-top:0}' +
      '.kv-collapsible.kv-open .kv-news-body{max-height:none;overflow:visible}' +
      '.kv-collapsible.kv-open .kv-news-body:after,.kv-collapsible.kv-short .kv-news-body:after{display:none}' +
      '.kv-collapsible .news-title{cursor:pointer}.kv-collapsible.kv-short .news-title{cursor:default}' +
      '.kv-news-toggle{background:none;border:0;padding:.4em 0;margin-top:.3em;color:#661d4d;font-weight:600;font-size:.9em;cursor:pointer;font-family:inherit}' +
      '.kv-news-toggle:hover{text-decoration:underline}.kv-collapsible.kv-short .kv-news-toggle{display:none}' +
      '.kv-archiv-h{margin-top:2em}.kv-collapsible{scroll-margin-top:90px}';
    document.head.appendChild(s);
  })();

  // Darstellung des Flyer-Links (kleines Vorschaubild, in der Hausfarbe beschriftet)
  (function () {
    var s = document.createElement('style');
    s.textContent = '.kv-flyer{display:inline-flex;flex-direction:column;align-items:flex-start;gap:.5em;margin-top:.5em;text-decoration:none!important}' +
      '.kv-flyer img{width:170px;height:auto;border:1px solid #e5dbe1;border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,.12);transition:transform .2s ease,box-shadow .2s ease}' +
      '.kv-flyer:hover img{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.2)}' +
      '.kv-flyer span{color:#661d4d;font-weight:600;font-size:.9em}' +
      '.kv-flyer:hover span{text-decoration:underline}';
    document.head.appendChild(s);
  })();


  // ---------------------------------------------------------------------------
  // Einstieg: KV.init('program') im HTML der jeweiligen Seite
  // ---------------------------------------------------------------------------
  var STYLE = '.kv-quote{border-left:4px solid #661d4d;margin:1em 0;padding:.5em 1em;background:#faf6f8}' +
    '.kv-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;margin:1.5em 0}' +
    '.kv-tile{background:#fcfcfc;border:1px solid #eee;border-top:4px solid #661d4d;border-radius:4px;padding:1.2em}' +
    '.kv-tile h3{margin-top:0;color:#661d4d}.kv-hero{color:#661d4d}' +
    '.kv-person,.kv-topic,.kv-termin,.kv-faq{margin-bottom:2rem}' +
    '.kv-foto{width:120px;height:120px;object-fit:cover;border-radius:50%;float:right;margin:0 0 1em 1em}' +
    '.kv-person:after{content:"";display:block;clear:both}' +
    '.kv-empty{color:#666;font-style:italic}.kv-error{color:#b33}' +
    '.kv-text ul{margin:0 0 1em 1.2em;list-style:disc}.kv-text li{margin-bottom:.4em;line-height:1.5}' +
    '.kv-thumb{position:relative;flex:0 0 120px;width:120px;height:160px;margin-right:20px;border-radius:4px;overflow:hidden;' +
    'background:#f3eef1;border:1px solid #e5dbe1;display:flex;align-items:center;justify-content:center;text-decoration:none!important;transition:transform .2s ease,box-shadow .2s ease}' +
    '.kv-thumb:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(0,0,0,.15)}' +
    '.kv-thumb img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}' +
    '.kv-thumb-type{font-weight:bold;color:#661d4d;font-size:1.1em;letter-spacing:.05em}' +
    '.kv-thumb-video:after{content:"";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;' +
    'background:rgba(102,29,77,.85) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27white%27 d=%27M8 5v14l11-7z%27/%3E%3C/svg%3E") center/22px no-repeat}' +
    '.kv-pm{display:block;padding:1.5em 0;border-bottom:1px solid #eee}' +
    '.kv-pm summary{cursor:pointer;list-style:none}.kv-pm summary::-webkit-details-marker{display:none}' +
    '.kv-pm summary .news-title:after{content:" ▸";color:#661d4d}.kv-pm[open] summary .news-title:after{content:" ▾"}' +
    '.kv-pm-sub{font-weight:600;font-size:1.05em}' +
    '.kv-pm-key{background:#faf6f8;border-left:4px solid #661d4d;padding:.8em 1em .2em;margin:1em 0}' +
    '.kv-pm-key ul{margin:0 0 .6em 1.2em;list-style:disc}' +
    '#kv-presse-kontakt{margin-top:2.5em}' +
    '#kv-feed{margin-top:2em;padding-top:1em;border-top:1px solid #eee}#kv-feed h2{margin-top:1em}' +
    '.kv-text ul.kv-feed-list{list-style:none;margin:0 0 1em 0;padding:0}' +
    '.kv-feed-list li{padding:.7em 0;border-bottom:1px solid #f0f0f0}' +
    '.kv-feed-list .news-date{margin-bottom:.2em}' +
    '.kv-feed-list a{color:#661d4d;font-weight:600;text-decoration:none}.kv-feed-list a:hover{text-decoration:underline}' +
    '.kv-feed-note{font-size:.85em;color:#777}' +
    '.kv-feed-hinweis{background:#f3f3f3;border:1px solid #d5d5d5;border-left:5px solid #666;padding:.8em 1em;margin:0 0 1em 0;font-size:.95em;color:#333;line-height:1.5}' +
    '.pageMenu .kv-grp-btn{display:flex;justify-content:space-between;align-items:center;width:100%;padding:20px 0 10px;margin:0;background:none;border:0;' +
    'font:inherit;font-size:18px;font-weight:bold;color:#A0A0A0;text-align:left;cursor:pointer;transition:color .1s ease-in-out}' +
    '.pageMenu .kv-grp-btn:hover,.pageMenu .kv-grp.active .kv-grp-btn{color:#000}' +
    '.pageMenu .kv-caret{font-size:.8em;transition:transform .15s ease}.pageMenu .kv-grp-open .kv-caret{transform:rotate(180deg)}' +
    '.pageMenu .kv-sub{list-style:none;margin:0 0 .6em 0;padding:0 0 0 .9em;display:none}.pageMenu .kv-grp-open .kv-sub{display:block}' +
    '.pageMenu .kv-sub li{border-bottom:0}.pageMenu .kv-sub li a{padding:.45em 0;font-size:16px;font-weight:600}' +
    '.pageMenu .kv-sub li.active a{color:#661d4d}' +
    '.pageMenu .kv-grp-btn:focus-visible,.pageMenu a:focus-visible{outline:2px solid #661d4d;outline-offset:2px}' +
    '.kv-einstiege{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:15px;margin:1.5em 0}' +
    '.kv-einstieg{display:block;background:#661d4d;color:#fff!important;border-radius:4px;padding:1.1em 1.2em;text-decoration:none!important;transition:background-color .2s}' +
    '.kv-einstieg:hover{background:#4a1437}.kv-einstieg b{display:block;font-size:1.15em;margin-bottom:.2em}.kv-einstieg span{font-size:.92em;opacity:.92}' +
    '.kv-nh details{border-bottom:1px solid #eee;padding:.8em 0}.kv-nh summary{cursor:pointer;font-weight:bold;color:#661d4d;font-size:1.05em}' +
    '.kv-nh details p{margin:.7em 0 0}' +
    '#antraege,.kv-person{scroll-margin-top:90px}' +
    '.kv-termin{box-sizing:border-box;max-width:100%}' +
    '#content h2,#content h3,#content p,#content li,#content summary{overflow-wrap:anywhere;hyphens:auto}h1{overflow-wrap:break-word;hyphens:auto}.col.stretch{min-width:0}' +
    '.pageMenu .kv-grp-btn,.pageMenu a{-webkit-tap-highlight-color:transparent}' +
    '.kv-nh summary{padding:.55em 0}.kv-news-toggle{padding:.7em 0}.kv-flyer span{padding:.3em 0}' +
    '.kv-mini{display:flex;align-items:center;gap:20px;margin:0 0 1.5rem 0;padding:1em 1.2em;background:#fcfcfc;border:1px solid #eee;border-left:4px solid #661d4d;border-radius:4px}' +
    '.kv-mini h3{margin:0 0 .2em}.kv-mini p{margin:0 0 .4em}.kv-foto-mini{float:none;margin:0;flex:0 0 96px;width:96px;height:96px}' +
    '.kv-cal{background:none;border:1px solid #661d4d;color:#661d4d;border-radius:4px;padding:.45em .9em;font:inherit;font-size:.9em;font-weight:600;cursor:pointer;margin-top:.4em}' +
    '.kv-cal:hover{background:#661d4d;color:#fff}.kv-cal-alle{margin:0 0 1.5em 0}' +
    '@media (max-width:600px){.kv-thumb{width:100%;flex-basis:auto;height:220px;margin:0 0 15px 0}}';

  // Favicon (BSW-"B" wie beim Landesverband Hessen), Dateien liegen lokal in /assets/icons/
  function favicons() {
    if (document.querySelector('link[rel~="icon"]')) return;
    [['icon', '/assets/icons/favicon-32.png', '32x32'],
     ['icon', '/assets/icons/favicon-192.png', '192x192'],
     ['apple-touch-icon', '/assets/icons/apple-touch-icon.png', '180x180']
    ].forEach(function (f) {
      var l = document.createElement('link');
      l.rel = f[0]; l.href = f[1]; l.sizes = f[2];
      if (f[0] === 'icon') l.type = 'image/png';
      document.head.appendChild(l);
    });
  }

  function init(page) {
    favicons();
    var st = document.createElement('style');
    st.textContent = STYLE;
    document.head.appendChild(st);
    buildMenu(page === 'start' ? 'kreisverband' : page);
    // Fußbereich: Impressum-Link führt auf die eigene Seite des Kreisverbands
    Array.prototype.forEach.call(document.querySelectorAll('a[href="https://he.bsw-vg.de/impressum/"]'), function (a) {
      a.setAttribute('href', '/Impressum/');
    });
    spendenLinks();
    footerKontaktLink();
    if (RENDER[page]) RENDER[page]();
  }

  // Ist der Spendenbereich ausgeschaltet, werden alle Links darauf ausgeblendet
  function spendenLinks() {
    load('/Kreisverband_Wiesbaden/kreisverband.json').then(function (d) {
      if (!d || !d.spenden || d.spenden.anzeigen !== false) return;
      function hide() {
        Array.prototype.forEach.call(document.querySelectorAll('a[href*="spenden-section"]'), function (a) {
          var li = a.closest('li');
          (li || a).style.display = 'none';
        });
      }
      hide();
      window.addEventListener('load', function () { hide(); setTimeout(hide, 1500); });
    }).catch(function () {});
  }

  // ---------------------------------------------------------------------------
  // Downloadbereich mit Kategorien (überschreibt den Download-Renderer weiter oben)
  // Neue Struktur der JSON: { kategorien: [ { titel, eintraege: [ ... ] } ] }
  // Die alte flache Struktur { eintraege: [ ... ] } wird weiterhin dargestellt.
  // Überschriften-Design wie im Programm: BSW-Farbe, kleiner Abstand nach unten.
  // ---------------------------------------------------------------------------
  RENDER.downloads = function () {
    function itemHtml(d) {
      var meta = [d.type, d.size].filter(Boolean).map(esc).join(' • ');
      return '<div class="download-item">' + downloadThumb(d) + '<div class="download-info">' +
        '<div class="download-title">' + esc(d.title) + '</div>' +
        '<div class="download-desc">' + esc(d.description) + '</div>' +
        (meta ? '<div class="download-meta">' + meta + '</div>' : '') + '</div>' +
        '<div class="download-action">' + (/^https?:\/\//i.test(d.file || '')
          ? '<a href="' + esc(safeUrl(d.file)) + '" target="_blank" rel="noopener" class="btn-download">' + esc(d.knopf || 'Ansehen') + ' <span aria-hidden="true">↗</span></a>'
          : '<a href="' + esc(safeUrl(d.file)) + '" target="_blank" class="btn-download" download>Herunterladen</a>') + '</div></div>';
    }
    function listHtml(list) {
      return '<div class="download-list">' + list.map(itemHtml).join('') + '</div>';
    }
    return load('downloads.json').then(function (data) {
      header(data);
      var cats = (data && Array.isArray(data.kategorien)) ? data.kategorien : [];
      var html = '';
      cats.forEach(function (c) {
        var list = items(c);
        if (!list.length) return;
        html += '<div class="kv-kategorie" style="margin-bottom:2rem;padding-bottom:1rem;">' +
          '<h3 style="color:#661d4d;margin-bottom:0.5em;">' + esc(c.titel) + '</h3>' + listHtml(list) + '</div>';
      });
      if (!html) {
        var flat = items(data);
        if (flat.length) html = listHtml(flat);
      }
      setHtml('downloads-container', html || emptyNote('Materialien folgen in Kürze.'));
    }).catch(function (e) { showError('downloads-container', e); });
  };


  window.KV = { init: init, md: md };
})();
