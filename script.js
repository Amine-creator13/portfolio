(function () {
  'use strict';

  var root = document.documentElement;
  var osReduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var hasIO = 'IntersectionObserver' in window;

  /* ── ANIMATIONS : réglage du système, sauf choix explicite avec le bouton « Animations » ──
     reducedMQ imite un MediaQueryList (matches + addEventListener) pour les scènes 3D. */
  var reducedMQ = {
    matches: false,
    _fns: [],
    addEventListener: function (type, fn) { this._fns.push(fn); },
    removeEventListener: function () { }
  };
  var forced = null; // si le navigateur refuse localStorage, le choix vaut pour cette visite
  function storedMotion() { try { return localStorage.getItem('motion') || forced; } catch (e) { return forced; } }
  function computeReduced() { var p = storedMotion(); return p ? p === 'off' : osReduceMQ.matches; }
  var motionBtn = document.querySelector('.motion-toggle');
  function applyMotion() {
    var r = computeReduced();
    var changed = r !== reducedMQ.matches;
    reducedMQ.matches = r;
    root.classList.toggle('reduce-motion', r);
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', String(!r));
      motionBtn.title = r ? 'Activer les animations' : 'Couper les animations';
    }
    if (changed) reducedMQ._fns.forEach(function (fn) { fn({ matches: r }); });
  }
  reducedMQ.matches = computeReduced();
  applyMotion();
  if (osReduceMQ.addEventListener) osReduceMQ.addEventListener('change', applyMotion);
  if (motionBtn) {
    motionBtn.addEventListener('click', function () {
      var next = reducedMQ.matches ? 'on' : 'off';
      try { localStorage.setItem('motion', next); } catch (e) { forced = next; }
      applyMotion();
    });
  }
  var playBtn = document.querySelector('[data-motion-on]');
  if (playBtn) playBtn.addEventListener('click', function () {
    try { localStorage.setItem('motion', 'on'); } catch (e) { forced = 'on'; }
    applyMotion();
    if (!film) return;
    film.setAttribute('tabindex', '-1');
    film.focus({ preventScroll: true });
    window.scrollTo(0, film.getBoundingClientRect().top + window.scrollY - 54);
  });
  function animOK() { return !reducedMQ.matches; }

  /* ── DATE D'ÉDITION DU RAPPORT ── */
  var today = document.getElementById('today');
  if (today) {
    var d = new Date();
    today.textContent = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    today.setAttribute('datetime', d.toISOString().slice(0, 10));
  }

  /* ── FORMULAIRE : ouvre le logiciel de messagerie, vers l'adresse du lien « Email » de la page ── */
  var mailForm = document.getElementById('mail-form');
  if (mailForm) mailForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var link = document.querySelector('.contact-lines a[href^="mailto:"]');
    if (!link) return;
    var to = link.getAttribute('href').split('?')[0];
    var email = document.getElementById('contact-email').value;
    var subj = document.getElementById('contact-subject').value || 'Prise de contact, portfolio';
    var msg = document.getElementById('contact-msg').value || '';
    var body = email ? 'De : ' + email + '\n\nMessage :\n' + msg : msg;
    window.location.href = to + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
  });

  /* ── RECONNAISSANCE : uniquement des valeurs lues dans le navigateur, rien n'est envoyé ── */
  function addRow(box, key, value, ok) {
    var row = document.createElement('div');
    row.className = 'row';
    var k = document.createElement('span'); k.className = 'k'; k.textContent = key;
    var dots = document.createElement('span'); dots.className = 'dots'; dots.setAttribute('aria-hidden', 'true');
    var v = document.createElement('span'); v.className = ok ? 'v v--ok' : 'v'; v.textContent = value;
    row.appendChild(k); row.appendChild(dots); row.appendChild(v);
    box.appendChild(row);
    return v;
  }
  var printout = document.getElementById('printout');
  if (printout) {
    var ua = navigator.userAgent;
    var os = /Windows NT 10/.test(ua) ? 'Windows 10 ou 11' : /Windows/.test(ua) ? 'Windows'
      : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android'
        : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'non identifié';
    var br = navigator.brave ? 'Brave' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
      : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'non identifié';
    var ver = (ua.match(/(?:Edg|OPR|Firefox|Chrome)\/(\d+)/) || ua.match(/Version\/(\d+)/) || [])[1];
    var mq = function (q) { return window.matchMedia(q).matches; };
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
    var ref = 'accès direct';
    try { if (document.referrer) ref = new URL(document.referrer).hostname; } catch (e) { }
    var rows = [
      ['Fuseau horaire', tz || 'non communiqué'],
      ['Heure locale', new Date().toLocaleTimeString('fr-FR')],
      ['Langue', navigator.language || 'non communiquée'],
      ['Système', os],
      ['Navigateur', br + (ver ? ' ' + ver : '')],
      ['Écran', screen.width + ' × ' + screen.height + ' px'],
      ['Processeur', navigator.hardwareConcurrency ? navigator.hardwareConcurrency + ' cœurs logiques' : 'non communiqué'],
      ['Saisie', mq('(pointer: coarse)') ? 'écran tactile' : 'souris ou pavé tactile'],
      ['Thème préféré', mq('(prefers-color-scheme: dark)') ? 'sombre' : 'clair'],
      ['Animations', osReduceMQ.matches ? 'réduites par le système' : 'autorisées par le système'],
      ['Provenance', ref]
    ];
    rows.forEach(function (r) { addRow(printout, r[0], r[1]); });
  }

  /* ── CONTRE-AUDIT : ce que fait ce site, mesuré dans la page ── */
  var selfcheck = document.getElementById('selfcheck');
  if (selfcheck) {
    var blocked = 0;
    var thirdParty = function () {
      return performance.getEntriesByType('resource').filter(function (e) {
        return /^https?:/.test(e.name) && new URL(e.name).origin !== location.origin;
      }).length;
    };
    var cookies = document.cookie ? document.cookie.split(';').length : 0;
    var csp = !!document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    var vThird = addRow(selfcheck, 'Requêtes vers un tiers', '…', true);
    addRow(selfcheck, 'Cookies', cookies ? String(cookies) : 'aucun', !cookies);
    addRow(selfcheck, 'Politique CSP', csp ? 'tout interdit par défaut' : 'absente');
    addRow(selfcheck, 'Scripts autorisés', 'ce site seulement');
    addRow(selfcheck, 'Envoi de données par la page', 'bloqué');
    var vBlocked = addRow(selfcheck, 'Violations de la CSP', '0', true);
    addRow(selfcheck, 'Référent transmis aux liens', 'jamais');
    addRow(selfcheck, 'Polices et Three.js', 'hébergés ici');
    addRow(selfcheck, 'Transport', location.protocol === 'https:' ? 'HTTPS' : 'HTTP (aperçu local)');
    var refresh = function () {
      var n = thirdParty();
      vThird.textContent = n ? String(n) : 'aucune';
      vThird.className = n ? 'v' : 'v v--ok';
      vBlocked.textContent = String(blocked);
      vBlocked.className = blocked ? 'v' : 'v v--ok';
    };
    document.addEventListener('securitypolicyviolation', function () { blocked++; refresh(); });
    window.addEventListener('load', refresh);
    refresh();
  }

  /* ── APPARITIONS À LA LECTURE (caviardage retiré des titres, surligneur, tampon, relevés) ── */
  function show(el) {
    if (!el.classList.contains('printout')) { el.classList.add('on'); return; }
    el.querySelectorAll('.row').forEach(function (r, i) {
      setTimeout(function () { r.classList.add('on'); }, animOK() ? 90 * i : 0);
    });
  }
  var watched = document.querySelectorAll('.dc, mark, .stamp, .printout');
  if (!hasIO) {
    watched.forEach(show);
  } else {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        show(e.target);
        ro.unobserve(e.target);
      });
    }, { threshold: 0.25, rootMargin: '0px 0px -8% 0px' });
    watched.forEach(function (el) { ro.observe(el); });
  }

  /* ── RUBRIQUE EN COURS DANS L'EN-TÊTE ── */
  var pages = document.querySelectorAll('[data-pg]');
  var navLinks = document.querySelectorAll('.rh-nav a');
  var current = null;
  function updatePage() {
    var mark = window.innerHeight * 0.45, id = null;
    pages.forEach(function (s) { if (s.getBoundingClientRect().top < mark) id = s.id === 'film' ? 'projects' : s.id; });
    if (id === current) return;
    current = id;
    navLinks.forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  /* ── SOMMAIRE MOBILE : se referme après un choix, avec Échap ou un clic ailleurs ── */
  var toc = document.querySelector('.toc');
  if (toc) {
    document.addEventListener('click', function (e) {
      if (toc.open && (!toc.contains(e.target) || e.target.closest('a'))) toc.open = false;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toc.open) { toc.open = false; toc.querySelector('summary').focus(); }
    });
  }

  /* ── CARTE DES COMPÉTENCES (uniquement ce qui figure dans les CV et les projets) ── */
  var BG = '#06090f', INK = '#f0ece3', RED = '#ff5364', ACID = '#c8ff00', FAINT = 'rgba(240,236,227,0.24)';
  var skillData = {
    pentest: {
      label: 'Pentest', icon: 'PT', x: 170, y: 250, red: true,
      tools: 'Nmap · Nessus · OpenVAS · Metasploit · Burp Suite · Kali',
      detail: 'Audit en boîte grise, en binôme : 15 vulnérabilités critiques relevées par Nessus, puis MS08-067 et la porte dérobée de vsftpd 2.3.4 exploitées avec Metasploit jusqu\'à SYSTEM et root. Rapport de 33 pages.'
    },
    ctf: {
      label: 'CTF · OSINT', icon: 'CTF', x: 120, y: 390, red: true,
      tools: 'TryHackMe · Root-Me · OSINT',
      detail: 'Pratique des CTF en dehors des cours : reconnaissance, exploitation web, Hydra, SQLmap, John the Ripper. Veille du CERT-FR et de l\'ANSSI.'
    },
    firewall: {
      label: 'Pare-feu', icon: 'FW', x: 110, y: 120,
      tools: 'pfSense · VLAN · DMZ',
      detail: 'Segmentation en VLAN ADMIN, USERS et SERVERS, huit règles de filtrage et cinq tests de validation (R409). Zones DMZ, réseau interne et Wi-Fi invité (JurisNova).'
    },
    soc: {
      label: 'IDS / SOC', icon: 'IDS', x: 300, y: 110,
      tools: 'Suricata · Snort · SIEM · EDR · honeypot · Wireshark · TCPdump',
      detail: 'Suricata avec les signatures ETOpen, éprouvé par un scan Nmap, puis lecture des alertes et des journaux (R409). En stage : déploiement d\'un réseau honeypot et remise en service de la sonde de détection d\'intrusion de la collectivité. Threat Hunting, réponse à incident (DFIR), forensics, analyse PCAP.'
    },
    grc: {
      label: 'GRC', icon: 'GRC', x: 440, y: 230,
      tools: 'EBIOS RM · ISO 27001 · ISO 27005 · PSSI · RGPD · NIS2 · DORA',
      detail: 'Matrice de risques et plan de remédiation en quatre échéances dans le rapport d\'audit, documentation SSI rédigée en stage. EBIOS RM étudié en BUT.'
    },
    crypto: {
      label: 'Crypto', icon: 'RSA', x: 330, y: 380,
      tools: 'RSA · PKI · cryptanalyse',
      detail: 'Génération de clés et chiffrement RSA, cryptanalyse du chiffrement affine par analyse de fréquence, attaque de l\'homme du milieu (R410). PKI étudiée en BUT.'
    },
    reseau: {
      label: 'Réseaux', icon: 'NET', x: 600, y: 120,
      tools: 'VLAN · STP · VPN · DMZ · PKI · OSPF · BGP · MPLS · RIP · EIGRP · MP-BGP · VRF',
      detail: 'Réseau segmenté en VLAN avec liens redondants par STP (JurisNova). Services DNS, DHCP, FTP, Samba et NFS.'
    },
    systemes: {
      label: 'Systèmes', icon: 'SYS', x: 640, y: 330,
      tools: 'Windows Server · Active Directory · LDAP · Linux Debian · GLPI',
      detail: 'Configuration de serveurs virtualisés et d\'un NAS en stage, gestion de parc avec GLPI. MySQL, MariaDB, Apache.'
    },
    python: {
      label: 'Python', icon: 'PY', x: 810, y: 220,
      tools: 'Python · Flask · API REST · TCP/UDP · SQLite',
      detail: 'Tirelire connectée : application client-serveur avec authentification multi-profils, livrée en avance.'
    },
    bash: {
      label: 'Bash', icon: 'SH', x: 860, y: 380,
      tools: 'Bash · PowerShell · cron · SSH · rsync',
      detail: 'Automatisation de tâches système (R405).'
    },
    telco: {
      label: 'Télécom', icon: 'RF', x: 780, y: 70,
      tools: 'GSM · OFDM · QAM · MATLAB · Radio Mobile Online',
      detail: 'Simulations de couverture radio GSM (R404), modulations ASK, BPSK et QAM-16 sur appareils Rohde & Schwarz, analyses MATLAB.'
    },
    web: {
      label: 'Web', icon: 'WEB', x: 1010, y: 300,
      tools: 'HTML · CSS · JavaScript · PHP · MySQL · Apache',
      detail: 'Développement web et interfaces client-serveur. Arduino.'
    },
    projet: {
      label: 'Gestion de projet', icon: 'PM', x: 980, y: 140,
      tools: 'Méthode agile · Trello · GitHub · revues de code',
      detail: 'Chef d\'une équipe de 5 sur la Tirelire connectée, documentation technique et rapports d\'audit.'
    }
  };
  var edges = [
    ['pentest', 'ctf'], ['pentest', 'firewall'], ['pentest', 'soc'], ['pentest', 'grc'], ['pentest', 'crypto'],
    ['firewall', 'soc'], ['firewall', 'reseau'], ['soc', 'grc'], ['soc', 'reseau'], ['grc', 'crypto'],
    ['crypto', 'python'], ['reseau', 'systemes'], ['reseau', 'python'], ['systemes', 'bash'],
    ['python', 'bash'], ['python', 'projet'], ['grc', 'systemes'], ['ctf', 'crypto'],
    ['reseau', 'telco'], ['python', 'web'], ['systemes', 'web'], ['projet', 'web']
  ];

  var svgEl = document.getElementById('topo-svg');
  if (svgEl) {
    var NS = 'http://www.w3.org/2000/svg';
    var mk = function (tag, attrs) {
      var el = document.createElementNS(NS, tag);
      for (var a in attrs) el.setAttribute(a, attrs[a]);
      return el;
    };
    // Fond : quadrillage
    var grid = mk('g', { stroke: 'rgba(240,236,227,0.07)', 'stroke-width': '1' });
    for (var gx = 50; gx < 1100; gx += 50) grid.appendChild(mk('line', { x1: gx, y1: 0, x2: gx, y2: 470 }));
    for (var gy = 50; gy < 470; gy += 50) grid.appendChild(mk('line', { x1: 0, y1: gy, x2: 1100, y2: gy }));
    svgEl.appendChild(grid);

    var gEdges = mk('g', {});
    var edgeEls = edges.map(function (pair) {
      var na = skillData[pair[0]], nb = skillData[pair[1]];
      var line = mk('line', { x1: na.x, y1: na.y, x2: nb.x, y2: nb.y, stroke: FAINT, 'stroke-width': '1' });
      line.dataset.a = pair[0]; line.dataset.b = pair[1];
      gEdges.appendChild(line);
      return line;
    });
    svgEl.appendChild(gEdges);

    // Paquets : petits carrés d'encre qui circulent sur les liens
    var gPackets = mk('g', { class: 'topo-packets' });
    svgEl.appendChild(gPackets);
    var packets = [];
    var selectedKey = null;
    var pickEdge = function (p) {
      var pool = [];
      if (selectedKey) edges.forEach(function (e, i) { if (e[0] === selectedKey || e[1] === selectedKey) pool.push(i); });
      p.e = pool.length ? pool[(Math.random() * pool.length) | 0] : (Math.random() * edges.length) | 0;
      p.dir = selectedKey ? (edges[p.e][0] === selectedKey ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1);
      p.t = 0;
      p.sp = 0.5 + Math.random() * 0.6;
    };
    for (var pi = 0; pi < 12; pi++) {
      var pr = mk('rect', { width: '5', height: '5', x: '-2.5', y: '-2.5', fill: INK, opacity: '0' });
      gPackets.appendChild(pr);
      var pkt = { el: pr };
      pickEdge(pkt);
      pkt.t = Math.random();
      packets.push(pkt);
    }
    var movePackets = function (dt) {
      packets.forEach(function (p) {
        p.t += dt * p.sp * 0.5;
        if (p.t >= 1) pickEdge(p);
        var e = edges[p.e];
        var a = skillData[p.dir > 0 ? e[0] : e[1]], b = skillData[p.dir > 0 ? e[1] : e[0]];
        var x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
        p.el.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
        p.el.setAttribute('fill', selectedKey && skillData[selectedKey].red ? RED : INK);
        p.el.setAttribute('opacity', Math.sin(Math.PI * p.t).toFixed(2));
      });
    };

    var nodeEls = [];
    var det = document.getElementById('skill-detail');
    var selectNode = function (key) {
      var s = skillData[key];
      selectedKey = key;
      packets.forEach(function (p) { pickEdge(p); p.t = Math.random() * 0.5; });
      edgeEls.forEach(function (e) {
        var active = e.dataset.a === key || e.dataset.b === key;
        e.setAttribute('stroke', active ? (s.red ? RED : INK) : FAINT);
        e.setAttribute('stroke-width', active ? '2' : '1');
      });
      var related = {}; related[key] = true;
      edges.forEach(function (p) { if (p[0] === key) related[p[1]] = true; if (p[1] === key) related[p[0]] = true; });
      nodeEls.forEach(function (ng) {
        var k = ng.dataset.key;
        ng.style.opacity = related[k] ? '1' : '0.45';
        ng.setAttribute('aria-pressed', k === key ? 'true' : 'false');
        ng.querySelector('.node-circle').setAttribute('fill', k === key ? ACID : BG);
        ng.querySelector('.node-icon').setAttribute('fill', k === key ? BG : (skillData[k].red ? RED : INK));
      });
      var tools = document.createElement('strong');
      tools.textContent = s.tools;
      det.replaceChildren(tools, s.detail);
      det.classList.add('active');
    };

    Object.keys(skillData).forEach(function (key) {
      var s = skillData[key];
      var col = s.red ? RED : INK;
      var g = mk('g', {
        class: 'node-group', transform: 'translate(' + s.x + ',' + s.y + ')', tabindex: '0',
        role: 'button', 'aria-pressed': 'false', 'aria-label': s.label
      });
      g.dataset.key = key;
      g.appendChild(mk('circle', { r: '30', fill: 'none', stroke: col, 'stroke-width': '1', 'stroke-dasharray': '2 4', opacity: '0.45' }));
      g.appendChild(mk('circle', { r: '22', fill: BG, stroke: col, 'stroke-width': '1.4', class: 'node-circle' }));
      var ico = mk('text', { y: '1', class: 'node-icon', fill: col }); ico.textContent = s.icon;
      var lbl = mk('text', { y: '48', class: 'node-label' }); lbl.textContent = s.label;
      g.appendChild(ico); g.appendChild(lbl);
      svgEl.appendChild(g);
      nodeEls.push(g);
      g.addEventListener('click', function () { selectNode(key); });
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(key); }
      });
    });

    // Les paquets ne circulent que si la carte est visible et si les animations sont permises
    var topoVisible = false, topoRaf = 0, lastT = 0;
    var animNodes = function (now) {
      var dt = lastT ? Math.min((now - lastT) / 1000, 0.05) : 0.016;
      lastT = now;
      movePackets(dt);
      topoRaf = requestAnimationFrame(animNodes);
    };
    var updateTopoLoop = function () {
      cancelAnimationFrame(topoRaf);
      lastT = 0;
      gPackets.style.display = animOK() ? '' : 'none';
      if (topoVisible && animOK() && !document.hidden) topoRaf = requestAnimationFrame(animNodes);
    };
    if (hasIO) {
      new IntersectionObserver(function (entries) {
        topoVisible = entries[0].isIntersecting; updateTopoLoop();
      }).observe(svgEl);
    }
    document.addEventListener('visibilitychange', updateTopoLoop);
    reducedMQ.addEventListener('change', updateTopoLoop);
    updateTopoLoop();
  }

  /* ── SIMULATEUR DU PARE-FEU : les règles du compte rendu R409, lues de haut en bas, la première qui correspond décide ── */
  var fw = document.getElementById('fw');
  var fwScene = null, fwLast = null;
  // proto : null = tous ; port : null = tous ; to : null = Any
  var FW_RULES = {
    USERS: [
      { ok: false, to: 'ADMIN' },
      { ok: true, to: 'SERVERS', proto: 'tcp', port: '80' },
      { ok: true, to: 'SERVERS', proto: 'tcp', port: '443' },
      { ok: false, to: 'SERVERS' },
      { ok: true }
    ],
    SERVERS: [
      { ok: true, proto: 'tcp', port: '53' }, // TCP et UDP
      { ok: true, proto: 'tcp', port: '443' },
      { ok: false }
    ]
  };
  // Tests réellement menés, avec leur résultat dans le compte rendu
  var FW_TESTS = {
    'USERS,Internet,icmp': 'Vérifié dans le compte rendu : ping 8.8.8.8, aucune perte.',
    'USERS,ADMIN,icmp': 'Vérifié dans le compte rendu : ping 192.168.10.1, 100 % de paquets perdus.',
    'USERS,SERVERS,icmp': 'Vérifié dans le compte rendu : ping 192.168.30.1, 100 % de paquets perdus.',
    'USERS,SERVERS,80': 'Vérifié dans le compte rendu : nc -zv 192.168.30.1 80, le pare-feu laisse passer la connexion.',
    'USERS,Internet,443': 'Vérifié dans le compte rendu : curl -I sur un site HTTPS, réponse HTTP/2 200.'
  };
  function setupFirewall() {
    if (!fw) return;
    var ctl = document.getElementById('fw-ctl');
    var verdict = document.getElementById('fw-verdict'), why = document.getElementById('fw-why');
    var get = function (n) { return ctl.querySelector('input[name="' + n + '"]:checked').value; };
    var pick = function (n, v) { ctl.querySelector('input[name="' + n + '"][value="' + v + '"]').checked = true; };
    var run = function () {
      var src = get('src');
      // Deux machines du même VLAN se parlent sans passer par le pare-feu : ce choix n'est pas proposé
      ctl.querySelectorAll('input[name="dst"]').forEach(function (i) { i.parentNode.hidden = i.value === src; });
      if (get('dst') === src) pick('dst', src === 'USERS' ? 'SERVERS' : 'USERS');
      var dst = get('dst'), svc = get('svc'), key = [src, dst, svc].join(',');
      var rules = FW_RULES[src], hit = 0;
      while (!((!rules[hit].to || rules[hit].to === dst) && (!rules[hit].port || rules[hit].port === svc))) hit++;
      var ok = rules[hit].ok;

      var b = document.createElement('b');
      b.className = ok ? 'ok' : 'ko';
      b.textContent = ok ? 'Autorisé' : 'Bloqué';
      verdict.replaceChildren(b, ' par la règle ' + (hit + 1) + ' du VLAN ' + src + '.');
      why.textContent = FW_TESTS[key]
        || (ok && src === 'SERVERS' && dst !== 'Internet'
          ? 'Point à corriger : cette règle vise « Any », donc un serveur compromis pourrait joindre le VLAN ' + dst + ' sur ce port.'
          : 'Combinaison absente de mes tests : résultat déduit des règles.');

      fw.querySelectorAll('.fw-rules').forEach(function (ol) {
        var on = ol.getAttribute('data-src') === src;
        ol.classList.toggle('on', on);
        if (on) ol.querySelectorAll('li').forEach(function (li, i) {
          li.className = i < hit ? 'past' : i > hit ? 'skip' : ok ? 'hit' : 'hit ko';
          if (i === hit) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
        });
      });
      fw.querySelectorAll('[data-t]').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-t') === key); });
      fwLast = { rules: rules.length, index: hit, ok: ok, source: src, dest: dst };
      if (fwScene) fwScene.play(fwLast);
    };
    ctl.addEventListener('change', run);
    ctl.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    fw.querySelectorAll('[data-t]').forEach(function (t) {
      t.addEventListener('click', function () {
        var p = t.getAttribute('data-t').split(',');
        pick('src', p[0]); pick('dst', p[1]); pick('svc', p[2]);
        run();
      });
    });
    run();
  }
  setupFirewall();

  /* ── CHRONOLOGIE : la ligne avance au défilement ── */
  var timeline = document.querySelector('.timeline');
  var tlItems = timeline ? timeline.querySelectorAll('.tl-item') : [];
  function syncTimelineClass() { root.classList.toggle('tl-anim', animOK()); }
  syncTimelineClass();
  reducedMQ.addEventListener('change', syncTimelineClass);
  function updateTimeline() {
    if (!timeline) return;
    var b = timeline.getBoundingClientRect(), mark = window.innerHeight * 0.65;
    timeline.style.setProperty('--tl', Math.min(1, Math.max(0, (mark - b.top) / b.height)).toFixed(3));
    tlItems.forEach(function (it) { it.classList.toggle('lit', it.getBoundingClientRect().top < mark); });
  }

  var scrollTick = false;
  window.addEventListener('scroll', function () {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(function () { scrollTick = false; updatePage(); updateTimeline(); });
  }, { passive: true });
  updatePage();
  updateTimeline();

  /* ── SCÈNES 3D (Three.js), chargées après le contenu ── */
  var webgl2 = null;
  function canUseWebGL2() {
    if (webgl2 === null) {
      try {
        var c = document.createElement('canvas');
        var test = window.WebGL2RenderingContext && c.getContext('webgl2');
        webgl2 = !!test;
        var lose = test && test.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext(); // rend sa place : les navigateurs limitent le nombre de contextes
      } catch (e) { webgl2 = false; }
    }
    return webgl2;
  }
  function lowBandwidth() {
    var c = navigator.connection;
    return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')));
  }
  function scenesAllowed() { return canUseWebGL2() && !lowBandwidth(); }
  function warn(err) { if (window.console) console.warn('Scène 3D indisponible, repli statique :', err); }

  // 1. Le globe de la page de garde
  function startGlobe() {
    var container = document.getElementById('hero-visual');
    var canvas = document.getElementById('globe-canvas');
    if (!container || !canvas || !scenesAllowed()) return Promise.resolve(); // le globe SVG reste affiché
    var pins = {};
    container.querySelectorAll('[data-pin]').forEach(function (el) { pins[el.getAttribute('data-pin')] = el; });
    return import('./js/hero-globe.js')
      .then(function (m) { return m.start({ container: container, canvas: canvas, reducedMotion: reducedMQ, pins: pins }); })
      .then(function () { root.classList.add('webgl-on'); })
      .catch(warn);
  }

  // 2. Film de l'audit. La hauteur est réservée tout de suite, pour que la page ne saute pas ;
  //    la scène se charge à l'approche. Sans animation ou sans WebGL, les étapes restent en liste.
  var film = document.getElementById('film');
  var FILM = [[-1, 0.13], [0.17, 0.51], [0.52, 0.596], [0.592, 0.782], [0.835, 2]]; // apparition de chaque texte
  var CHAP = [0, 0.15, 0.5, 0.64, 0.77, 1];                                         // bornes des chapitres
  var CHAP_GO = [0, 0.47, 0.56, 0.7, 1];                                            // image visée par chaque bouton
  var filmApi = null, filmAsked = false, filmDead = false;
  function setupFilm() {
    if (!film) return;
    var stage = film.querySelector('.film-stage');
    var steps = film.querySelectorAll('.fs'), chaps = film.querySelectorAll('.film-chap button');
    var nCount = document.getElementById('film-count'), nPages = document.getElementById('film-pages');
    var off = function () {
      film.classList.remove('film--live');
      film.removeAttribute('data-scene');
      steps.forEach(function (el) { el.style.cssText = ''; });
      nCount.textContent = '15'; nPages.textContent = '33';
      if (filmApi) filmApi.setActive(false);
    };
    var draw = function (t, st) {
      if (!film.classList.contains('film--live')) return;
      steps.forEach(function (el, i) {
        var a = FILM[i][0], b = FILM[i][1];
        var o = Math.max(0, Math.min(1, (t - a) / 0.022, (b - t) / 0.022));
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        el.style.transform = i === 3 ? '' : 'translateY(' + ((t < a + 0.022 ? 1 - o : o - 1) * 26).toFixed(1) + 'px)';
      });
      var sc = t < 0.594 ? 1 : t < 0.785 ? 4 : 5;
      if (film.dataset.scene !== String(sc)) film.dataset.scene = sc;
      chaps.forEach(function (c, i) {
        c.style.setProperty('--p', Math.max(0, Math.min(1, (t - CHAP[i]) / (CHAP[i + 1] - CHAP[i]))).toFixed(3));
      });
      if (t < 0.7) nCount.textContent = st.count; else nPages.textContent = st.pages;
    };
    var load = function () {
      if (filmAsked) return;
      filmAsked = true;
      import('./js/audit-film.js').then(function (m) {
        return m.start({ section: film, stage: stage, canvas: document.getElementById('film-canvas'), onUpdate: draw });
      }).then(function (api) {
        filmApi = api;
        api.setActive(animOK());
        api.onLost(function () { filmDead = true; off(); });
      }).catch(function (e) { filmDead = true; off(); warn(e); });
    };
    // Mouvement réduit par le système ou coupé ici : la page propose de lancer le film quand même
    var invite = film.querySelector('.film-play');
    var sync = function () {
      invite.hidden = filmDead || animOK() || !scenesAllowed();
      invite.lastChild.textContent = storedMotion() ? 'Les animations sont coupées.' : 'Votre système demande moins d\'animations, donc le film est à l\'arrêt.';
      if (filmDead || !animOK() || !scenesAllowed()) { off(); return; }
      film.classList.add('film--live');
      if (filmApi) filmApi.setActive(true);
      else draw(0, { count: 0, pages: 0 }); // premier texte lisible avant l'arrivée de la scène
    };
    if (hasIO) {
      new IntersectionObserver(function (e, io) {
        if (e[0].isIntersecting && film.classList.contains('film--live')) { io.disconnect(); load(); }
      }, { rootMargin: '1500px 0px' }).observe(film);
    }
    chaps.forEach(function (c, i) {
      c.addEventListener('click', function () {
        var top = film.getBoundingClientRect().top + window.scrollY - 54;
        window.scrollTo({ top: top + CHAP_GO[i] * (film.offsetHeight - stage.offsetHeight), behavior: 'smooth' });
      });
    });
    reducedMQ.addEventListener('change', function () { sync(); if (film.classList.contains('film--live')) load(); });
    sync();
  }
  setupFilm();

  // 3. Cadenas ASCII de la fin du rapport, chargé à l'approche de la section
  function startLock() {
    var wrap = document.getElementById('lock-wrap');
    var canvas = document.getElementById('lock-canvas');
    if (!wrap || !canvas || !scenesAllowed()) return;
    var go = function () {
      import('./js/ascii-lock.js')
        .then(function (m) {
          return m.start({ container: wrap, canvas: canvas, form: document.querySelector('.mail-form'), reducedMotion: reducedMQ });
        })
        .then(function () { wrap.classList.add('lock-on'); })
        .catch(warn);
    };
    if (!hasIO) { go(); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { io.disconnect(); go(); }
    }, { rootMargin: '600px 0px' });
    io.observe(wrap);
  }

  // 4. Le paquet devant les règles du pare-feu
  function startFirewall() {
    if (!fw || !scenesAllowed()) return; // la liste des règles et le verdict suffisent
    var go = function () {
      // La place est réservée pendant le chargement ; au-delà de 12 s, la liste des règles suffit
      fw.classList.add('fw--wait');
      var late = setTimeout(function () { fw.classList.remove('fw--wait'); }, 12000);
      import('./js/firewall.js').then(function (m) {
        return m.start({ stage: document.getElementById('fw-stage'), canvas: document.getElementById('fw-canvas'), reducedMotion: reducedMQ });
      }).then(function (api) {
        clearTimeout(late);
        fw.classList.remove('fw--wait');
        fw.classList.add('fw--gl');
        fwScene = api;
        api.onLost(function () { fwScene = null; fw.classList.remove('fw--gl'); });
        api.play(fwLast);
      }).catch(function (e) { clearTimeout(late); fw.classList.remove('fw--wait', 'fw--gl'); warn(e); });
    };
    if (!hasIO) { go(); return; }
    new IntersectionObserver(function (e, io) {
      if (e[0].isIntersecting) { io.disconnect(); go(); }
    }, { rootMargin: '900px 0px' }).observe(fw);
  }

  function whenIdle(cb) {
    if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 1500 });
    else setTimeout(cb, 200);
  }
  function boot() {
    whenIdle(function () {
      startGlobe();
      startLock();
      startFirewall();
    });
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
