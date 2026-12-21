(function () {
  'use strict';

  var root = document.documentElement;
  var osReduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ── ANIMATIONS : réglage du système, sauf choix explicite avec le bouton « Animations » ──
     reducedMQ imite un MediaQueryList (matches + addEventListener) pour les scènes 3D. */
  var reducedMQ = {
    matches: false,
    _fns: [],
    addEventListener: function (type, fn) { this._fns.push(fn); },
    removeEventListener: function () {}
  };
  function storedMotion() { try { return localStorage.getItem('motion'); } catch (e) { return null; } }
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
      try { localStorage.setItem('motion', reducedMQ.matches ? 'on' : 'off'); } catch (e) { }
      applyMotion();
    });
  }
  var finePointerMQ = window.matchMedia('(hover: hover) and (pointer: fine)');

  /* ── CURSEUR (souris uniquement, désactivé si « réduire les animations ») ── */
  var cur = document.getElementById('cursor');
  var ring = document.getElementById('cursor-ring');
  function setupCursor() {
    var on = finePointerMQ.matches && !reducedMQ.matches;
    root.classList.toggle('has-cursor', on);
  }
  setupCursor();
  reducedMQ.addEventListener('change', setupCursor);
  if (finePointerMQ.addEventListener) finePointerMQ.addEventListener('change', setupCursor);
  document.addEventListener('mousemove', function (e) {
    if (!root.classList.contains('has-cursor')) return;
    root.classList.add('cursor-live');
    cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px';
    ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
  }, { passive: true });
  document.addEventListener('mouseover', function (e) {
    var hit = e.target.closest && e.target.closest('a,button,.proj-card,.node-group,input,textarea');
    ring.style.transform = hit ? 'translate(-50%,-50%) scale(2.5)' : 'translate(-50%,-50%) scale(1)';
    cur.style.background = hit ? 'transparent' : 'var(--acid)';
  });

  /* ── FORMULAIRE : ouvre le logiciel de messagerie ── */
  window.sendMail = function (ev) {
    if (ev) ev.preventDefault();
    var email = document.getElementById('contact-email').value;
    var subj = document.getElementById('contact-subject').value || 'Prise de contact — Portfolio';
    var msg = document.getElementById('contact-msg').value || '';
    var body = email ? 'De : ' + email + '\n\nMessage :\n' + msg : msg;
    window.location.href = 'mailto:aminechahid.mohamedelamine@gmail.com?subject=' +
      encodeURIComponent(subj) + '&body=' + encodeURIComponent(body);
  };

  /* ── CARTE DES COMPÉTENCES (uniquement ce qui figure dans les CV et les projets) ── */
  var skillData = {
    pentest: {
      label: 'Pentest', icon: 'PT', x: 170, y: 250, color: '#ff2d55',
      detail: '<strong>Nmap · Nessus · OpenVAS · Metasploit · Burp Suite · Kali</strong> — Audit grey-box en binôme : 15 vulnérabilités critiques (CVSS 10.0) identifiées, exploitation d\'EternalBlue et de MS08-067 jusqu\'à SYSTEM, root et persistance. Rapport de 33 pages. Tests boîte grise et boîte noire, PTES, OWASP Top 10.'
    },
    ctf: {
      label: 'CTF · OSINT', icon: 'CTF', x: 120, y: 390, color: '#ff2d55',
      detail: '<strong>TryHackMe · Root-Me · OSINT</strong> — Pratique des CTF en dehors des cours : reconnaissance, exploitation web, Hydra, SQLmap, John the Ripper. Veille du CERT-FR et de l\'ANSSI.'
    },
    firewall: {
      label: 'Pare-feu', icon: 'FW', x: 110, y: 120, color: '#c8ff00',
      detail: '<strong>pfSense · VLAN · DMZ</strong> — Segmentation en VLAN ADMIN, USERS et SERVERS, politique de filtrage en refus par défaut (R409), flux critiques sécurisés selon une approche Zero Trust (JurisNova).'
    },
    soc: {
      label: 'IDS / SOC', icon: 'IDS', x: 300, y: 110, color: '#0a84ff',
      detail: '<strong>Suricata · Snort · SIEM · EDR · honeypot · Wireshark · TCPdump</strong> — Suricata avec les règles Emerging Threats et analyse des journaux (R409). En stage : déploiement d\'un réseau honeypot et remise en service de la sonde de détection d\'intrusion de la collectivité. Threat Hunting, réponse à incident (DFIR), forensics, analyse PCAP.'
    },
    grc: {
      label: 'GRC', icon: 'GRC', x: 440, y: 230, color: '#c8ff00',
      detail: '<strong>EBIOS RM · ISO 27001 · ISO 27005 · PSSI · RGPD · NIS2 · DORA</strong> — Analyse de risques EBIOS RM et plan de remédiation priorisé dans le rapport d\'audit, documentation SSI rédigée en stage.'
    },
    crypto: {
      label: 'Crypto', icon: 'RSA', x: 330, y: 380, color: '#0a84ff',
      detail: '<strong>RSA · PKI · cryptanalyse</strong> — Génération de clés et chiffrement RSA, cryptanalyse du chiffrement affine par analyse de fréquence, attaque de l\'homme du milieu (R410). PKI interne (JurisNova).'
    },
    reseau: {
      label: 'Réseaux', icon: 'NET', x: 600, y: 120, color: '#bf5fff',
      detail: '<strong>VLAN · STP · VPN · DMZ · PKI · OSPF · BGP · MPLS · RIP · EIGRP · MP-BGP · VRF</strong> — Architecture multi-sites avec routage inter-VLAN et STP redondant (JurisNova). Services DNS, DHCP, FTP, Samba et NFS.'
    },
    systemes: {
      label: 'Systèmes', icon: 'SYS', x: 640, y: 330, color: '#f0ece3',
      detail: '<strong>Windows Server · Active Directory · LDAP · Linux Debian · GLPI</strong> — Configuration de serveurs virtualisés et d\'un NAS en stage, gestion de parc avec GLPI. MySQL, MariaDB, Apache.'
    },
    python: {
      label: 'Python', icon: 'PY', x: 810, y: 220, color: '#c8ff00',
      detail: '<strong>Python · Flask · API REST · TCP/UDP · SQLite</strong> — Tirelire connectée : application client-serveur avec authentification multi-profils, livrée en avance.'
    },
    bash: {
      label: 'Bash', icon: 'SH', x: 860, y: 380, color: '#f0ece3',
      detail: '<strong>Bash · PowerShell · cron · SSH · rsync</strong> — Automatisation de tâches système (R405).'
    },
    telco: {
      label: 'Télécom', icon: 'RF', x: 780, y: 70, color: '#0a84ff',
      detail: '<strong>GSM · OFDM · QAM · MATLAB · Radio Mobile Online</strong> — Simulations de couverture radio GSM (R404), modulations ASK, BPSK et QAM-16 sur appareils Rohde & Schwarz, analyses MATLAB.'
    },
    web: {
      label: 'Web', icon: 'WEB', x: 1010, y: 300, color: '#f0ece3',
      detail: '<strong>HTML · CSS · JavaScript · PHP · MySQL · Apache</strong> — Développement web et interfaces client-serveur. Arduino.'
    },
    projet: {
      label: 'Gestion de projet', icon: 'PM', x: 980, y: 140, color: '#f0ece3',
      detail: '<strong>Méthode agile · Trello · GitHub · revues de code</strong> — Chef d\'une équipe de 5 sur la Tirelire connectée, documentation technique et rapports d\'audit.'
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
    var gEdges = document.createElementNS(NS, 'g');
    var edgeEls = [];
    edges.forEach(function (pair) {
      var na = skillData[pair[0]], nb = skillData[pair[1]];
      var line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', na.x); line.setAttribute('y1', na.y);
      line.setAttribute('x2', nb.x); line.setAttribute('y2', nb.y);
      line.setAttribute('stroke', 'rgba(240,236,227,0.1)'); line.setAttribute('stroke-width', '1');
      line.dataset.a = pair[0]; line.dataset.b = pair[1];
      gEdges.appendChild(line); edgeEls.push(line);
    });
    svgEl.appendChild(gEdges);

    // Paquets qui circulent sur les liens (au-dessus des liens, sous les nœuds)
    var gPackets = document.createElementNS(NS, 'g');
    gPackets.setAttribute('class', 'topo-packets');
    svgEl.appendChild(gPackets);
    var packets = [];
    var selectedKey = null;
    function pickEdge(p) {
      var pool = [];
      if (selectedKey) {
        edges.forEach(function (e, i) { if (e[0] === selectedKey || e[1] === selectedKey) pool.push(i); });
      }
      p.e = pool.length ? pool[(Math.random() * pool.length) | 0] : (Math.random() * edges.length) | 0;
      p.dir = selectedKey ? (edges[p.e][0] === selectedKey ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1);
      p.t = 0;
      p.sp = 0.5 + Math.random() * 0.6;
    }
    for (var pi = 0; pi < 14; pi++) {
      var pc = document.createElementNS(NS, 'circle');
      pc.setAttribute('r', '2.6');
      pc.setAttribute('opacity', '0');
      gPackets.appendChild(pc);
      var pkt = { el: pc };
      pickEdge(pkt);
      pkt.t = Math.random();
      packets.push(pkt);
    }
    function movePackets(dt) {
      packets.forEach(function (p) {
        p.t += dt * p.sp * 0.55;
        if (p.t >= 1) pickEdge(p);
        var e = edges[p.e];
        var a = skillData[p.dir > 0 ? e[0] : e[1]], b = skillData[p.dir > 0 ? e[1] : e[0]];
        p.el.setAttribute('cx', (a.x + (b.x - a.x) * p.t).toFixed(1));
        p.el.setAttribute('cy', (a.y + (b.y - a.y) * p.t).toFixed(1));
        p.el.setAttribute('fill', selectedKey ? skillData[selectedKey].color : a.color);
        p.el.setAttribute('opacity', Math.sin(Math.PI * p.t).toFixed(2));
      });
    }

    var nodeEls = [];
    var rings = [];
    var det = document.getElementById('skill-detail');

    function selectNode(key) {
      var s = skillData[key];
      selectedKey = key;
      packets.forEach(function (p) { pickEdge(p); p.t = Math.random() * 0.5; });
      edgeEls.forEach(function (e) {
        var active = e.dataset.a === key || e.dataset.b === key;
        e.setAttribute('stroke', active ? s.color : 'rgba(240,236,227,0.1)');
        e.setAttribute('stroke-width', active ? '2' : '1');
      });
      var related = {}; related[key] = true;
      edges.forEach(function (p) { if (p[0] === key) related[p[1]] = true; if (p[1] === key) related[p[0]] = true; });
      nodeEls.forEach(function (ng) {
        ng.style.opacity = related[ng.dataset.key] ? '1' : '0.3';
        ng.setAttribute('aria-pressed', ng.dataset.key === key ? 'true' : 'false');
      });
      det.innerHTML = s.detail; det.classList.add('active');
    }

    Object.keys(skillData).forEach(function (key) {
      var s = skillData[key];
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'node-group');
      g.setAttribute('transform', 'translate(' + s.x + ',' + s.y + ')');
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-pressed', 'false');
      g.setAttribute('aria-label', s.label);
      g.dataset.key = key;
      var outerRing = document.createElementNS(NS, 'circle');
      outerRing.setAttribute('r', '30'); outerRing.setAttribute('fill', 'transparent');
      outerRing.setAttribute('stroke', s.color); outerRing.setAttribute('stroke-width', '1'); outerRing.setAttribute('opacity', '0.25');
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('r', '22'); c.setAttribute('fill', '#0d1220');
      c.setAttribute('stroke', s.color); c.setAttribute('stroke-width', '1.5');
      c.setAttribute('class', 'node-circle');
      var ico = document.createElementNS(NS, 'text');
      ico.setAttribute('y', '1'); ico.textContent = s.icon; ico.setAttribute('class', 'node-icon');
      ico.setAttribute('fill', s.color);
      var lbl = document.createElementNS(NS, 'text');
      lbl.setAttribute('y', '46'); lbl.textContent = s.label; lbl.setAttribute('class', 'node-label');
      g.appendChild(outerRing); g.appendChild(c); g.appendChild(ico); g.appendChild(lbl);
      svgEl.appendChild(g);
      nodeEls.push(g); rings.push(outerRing);
      g.addEventListener('click', function () { selectNode(key); });
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(key); }
      });
    });

    // Pulsation des anneaux : seulement quand la carte est visible et si les animations sont permises
    var pt = 0, topoVisible = false, topoRaf = 0;
    var lastNodeT = 0;
    function animNodes(now) {
      var dt = lastNodeT ? Math.min((now - lastNodeT) / 1000, 0.05) : 0.016;
      lastNodeT = now;
      movePackets(dt);
      pt += 0.018;
      for (var i = 0; i < rings.length; i++) {
        rings[i].setAttribute('opacity', (0.15 + 0.12 * Math.sin(pt + i * 0.7)).toFixed(3));
        rings[i].setAttribute('r', (27 + 3 * Math.sin(pt + i * 0.5)).toFixed(2));
      }
      topoRaf = requestAnimationFrame(animNodes);
    }
    function updateTopoLoop() {
      cancelAnimationFrame(topoRaf);
      lastNodeT = 0;
      var run = topoVisible && !reducedMQ.matches && !document.hidden;
      gPackets.style.display = reducedMQ.matches ? 'none' : '';
      if (run) topoRaf = requestAnimationFrame(animNodes);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        topoVisible = entries[0].isIntersecting; updateTopoLoop();
      }).observe(svgEl);
    }
    document.addEventListener('visibilitychange', updateTopoLoop);
    if (reducedMQ.addEventListener) reducedMQ.addEventListener('change', updateTopoLoop);
  }

  function animOK() { return !reducedMQ.matches; }

  /* ── TEXTE « DÉCHIFFRÉ » (étiquettes en police mono) ──
     Le texte réel reste dans la page (lu par les lecteurs d'écran et les ATS) ;
     seule une copie décorative, masquée aux technologies d'assistance, défile. */
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&$@<>/=+*';
  function scramble(el, delay) {
    if (!animOK() || !el || el.dataset.scr) return;
    el.dataset.scr = '1';
    setTimeout(function () {
      var text = el.textContent.replace(/\s+/g, ' ').trim();
      var over = document.createElement('span');
      over.className = 'scr-over';
      over.setAttribute('aria-hidden', 'true');
      over.style.color = getComputedStyle(el).color;
      el.classList.add('scr-run');
      el.appendChild(over);
      var t0 = performance.now(), dur = Math.min(900, 280 + text.length * 22);
      (function step(now) {
        var p = Math.min(1, (now - t0) / dur);
        var n = Math.floor(p * text.length), out = '';
        for (var i = 0; i < text.length; i++) {
          var ch = text.charAt(i);
          out += i < n || ch === ' ' || ch === '·' || ch === '—' ? ch : GLYPHS.charAt((Math.random() * GLYPHS.length) | 0);
        }
        over.textContent = out;
        if (p < 1) requestAnimationFrame(step);
        else { el.classList.remove('scr-run'); over.remove(); }
      })(t0);
    }, delay || 0);
  }

  /* ── TITRES : barre de « déclassification » qui balaie puis révèle le texte ── */
  if (animOK() && 'IntersectionObserver' in window) {
    document.querySelectorAll('.sec-h.reveal').forEach(function (h) {
      var inner = document.createElement('span');
      inner.className = 'redact-txt';
      while (h.firstChild) inner.appendChild(h.firstChild);
      h.appendChild(inner);
      h.classList.add('redact');
    });
  }

  /* ── APPARITION AU DÉFILEMENT ── */
  function onReveal(el) {
    if (el.classList.contains('sec-tag')) scramble(el);
    el.querySelectorAll('.proj-num, .tl-date, .avail-title').forEach(function (s, i) { scramble(s, 120 + i * 90); });
  }
  var reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || !animOK()) {
    reveals.forEach(function (el) { el.classList.add('on'); });
  } else {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('on');
        onReveal(e.target);
        ro.unobserve(e.target);
      });
    }, { threshold: 0.1 });
    reveals.forEach(function (el) { ro.observe(el); });
    var availBox = document.querySelector('.avail-box');
    if (availBox) {
      var ao = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { onReveal(availBox); ao.disconnect(); }
      }, { threshold: 0.2 });
      ao.observe(availBox);
    }
  }
  scramble(document.querySelector('.hero-eyebrow'), 250);

  /* ── CARTES PROJETS : lumière qui suit la souris et légère inclinaison ── */
  if (finePointerMQ.matches) {
    document.querySelectorAll('.proj-card').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        if (!animOK()) return;
        var b = card.getBoundingClientRect();
        var x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        card.style.setProperty('--rx', ((0.5 - y) * 4).toFixed(2) + 'deg');
        card.style.setProperty('--ry', ((x - 0.5) * 5).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ── PARCOURS : la ligne se remplit au défilement ── */
  var timeline = document.querySelector('.timeline');
  if (timeline) {
    var syncTimelineClass = function () { root.classList.toggle('tl-anim', animOK()); };
    syncTimelineClass();
    reducedMQ.addEventListener('change', syncTimelineClass);
    var tlItems = timeline.querySelectorAll('.tl-item');
    var tlTick = false;
    var updateTimeline = function () {
      tlTick = false;
      var b = timeline.getBoundingClientRect(), mark = window.innerHeight * 0.65;
      timeline.style.setProperty('--tl', Math.min(1, Math.max(0, (mark - b.top) / b.height)).toFixed(3));
      tlItems.forEach(function (it) { it.classList.toggle('lit', it.getBoundingClientRect().top < mark); });
    };
    window.addEventListener('scroll', function () {
      if (!tlTick) { tlTick = true; requestAnimationFrame(updateTimeline); }
    }, { passive: true });
    updateTimeline();
  }

  /* ── SCÈNES 3D (Three.js), chargées après le contenu ── */
  var webgl2 = null;
  function canUseWebGL2() {
    if (webgl2 === null) {
      try {
        var c = document.createElement('canvas');
        webgl2 = !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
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

  // 1. Globe du hero
  function startGlobe() {
    var container = document.getElementById('hero-visual');
    var canvas = document.getElementById('globe-canvas');
    if (!container || !canvas || !scenesAllowed()) return Promise.resolve(); // le repli SVG reste affiché
    var hud = {};
    container.querySelectorAll('[data-hud]').forEach(function (el) { hud[el.getAttribute('data-hud')] = el; });
    return import('./js/hero-globe.js')
      .then(function (m) { return m.start({ container: container, canvas: canvas, reducedMotion: reducedMQ, hud: hud }); })
      .then(function () {
        root.classList.add('webgl-on');
        scramble(container.querySelector('.hero-r-tag'), 600);
      })
      .catch(warn);
  }

  // 2. Fond en réseau derrière les sections (grands écrans, animations permises)
  var fieldStarted = false;
  reducedMQ.addEventListener('change', function () { if (animOK()) startField(); });
  function startField() {
    var canvas = document.getElementById('bg-canvas');
    var wide = window.matchMedia('(min-width: 901px)').matches;
    if (fieldStarted || !canvas || !wide || !animOK() || !scenesAllowed()) return;
    fieldStarted = true;
    var watch = ['about', 'skills', 'projects', 'parcours'].map(function (id) { return document.getElementById(id); })
      .filter(Boolean);
    import('./js/bg-field.js')
      .then(function (m) { return m.start({ canvas: canvas, reducedMotion: reducedMQ, watch: watch }); })
      .then(function () { root.classList.add('field-on'); })
      .catch(warn);
  }

  // 3. Cadenas ASCII de la section Contact, chargé à l'approche de la section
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
    if (!('IntersectionObserver' in window)) { go(); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { io.disconnect(); go(); }
    }, { rootMargin: '600px 0px' });
    io.observe(wrap);
  }

  function whenIdle(cb) {
    if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 1500 });
    else setTimeout(cb, 200);
  }
  function boot() {
    whenIdle(function () {
      startGlobe().then(function () { whenIdle(startField); });
      startLock();
    });
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
