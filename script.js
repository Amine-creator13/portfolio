(function () {
  'use strict';

  var root = document.documentElement;
  var reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointerMQ = window.matchMedia('(hover: hover) and (pointer: fine)');

  /* ── CURSEUR (souris uniquement, désactivé si « réduire les animations ») ── */
  var cur = document.getElementById('cursor');
  var ring = document.getElementById('cursor-ring');
  function setupCursor() {
    var on = finePointerMQ.matches && !reducedMQ.matches;
    root.classList.toggle('has-cursor', on);
  }
  setupCursor();
  if (reducedMQ.addEventListener) {
    reducedMQ.addEventListener('change', setupCursor);
    finePointerMQ.addEventListener('change', setupCursor);
  }
  document.addEventListener('mousemove', function (e) {
    if (!root.classList.contains('has-cursor')) return;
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

    var nodeEls = [];
    var rings = [];
    var det = document.getElementById('skill-detail');

    function selectNode(key) {
      var s = skillData[key];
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
    function animNodes() {
      pt += 0.018;
      for (var i = 0; i < rings.length; i++) {
        rings[i].setAttribute('opacity', (0.15 + 0.12 * Math.sin(pt + i * 0.7)).toFixed(3));
        rings[i].setAttribute('r', (27 + 3 * Math.sin(pt + i * 0.5)).toFixed(2));
      }
      topoRaf = requestAnimationFrame(animNodes);
    }
    function updateTopoLoop() {
      cancelAnimationFrame(topoRaf);
      if (topoVisible && !reducedMQ.matches && !document.hidden) topoRaf = requestAnimationFrame(animNodes);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        topoVisible = entries[0].isIntersecting; updateTopoLoop();
      }).observe(svgEl);
    }
    document.addEventListener('visibilitychange', updateTopoLoop);
    if (reducedMQ.addEventListener) reducedMQ.addEventListener('change', updateTopoLoop);
  }

  /* ── APPARITION AU DÉFILEMENT ── */
  var reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || reducedMQ.matches) {
    reveals.forEach(function (el) { el.classList.add('on'); });
  } else {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('on'); ro.unobserve(e.target); } });
    }, { threshold: 0.1 });
    reveals.forEach(function (el) { ro.observe(el); });
  }

  /* ── SCÈNE 3D (Three.js), chargée après le contenu ── */
  function canUseWebGL2() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
    } catch (e) { return false; }
  }
  function lowBandwidth() {
    var c = navigator.connection;
    return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')));
  }
  function startGlobe() {
    var container = document.getElementById('hero-visual');
    var canvas = document.getElementById('globe-canvas');
    if (!container || !canvas || !canUseWebGL2() || lowBandwidth()) return; // le repli SVG reste affiché
    import('./js/hero-globe.js')
      .then(function (m) { return m.start({ container: container, canvas: canvas, reducedMotion: reducedMQ }); })
      .then(function () { root.classList.add('webgl-on'); })
      .catch(function (err) { if (window.console) console.warn('Scène 3D indisponible, repli statique :', err); });
  }
  function whenIdle(cb) {
    if ('requestIdleCallback' in window) requestIdleCallback(cb, { timeout: 1500 });
    else setTimeout(cb, 200);
  }
  if (document.readyState === 'complete') whenIdle(startGlobe);
  else window.addEventListener('load', function () { whenIdle(startGlobe); });
})();
