// ============================================================
//  IMPERIO CRM · La pestaña «Chats» (v1.4): estilos, HTML y JS
//  torre.ts los pega dentro de la página. El JS corre en el mismo
//  bloque que el resto de la Torre, así que usa sus ayudas:
//  $, api, post, esc, aviso, hoja, cerrarHoja, rel, parseUTC, TZ…
//  Importante: nada de backticks ni de ${ } dentro del JS.
// ============================================================

export const CHATS_CSS = String.raw`
  /* ---------- chats (v1.4) ---------- */
  .head-acc{display:flex;align-items:center;gap:10px;}
  .en-chats .foot{display:none;}
  .en-chats .main{padding-bottom:22px;}
  .chats{display:grid;grid-template-columns:310px minmax(0,1fr);gap:12px;height:calc(100vh - 124px);height:calc(100dvh - 124px);min-height:420px;}
  .clist,.cthread{background:linear-gradient(180deg,var(--card),var(--card2));border:1px solid var(--line);border-radius:14px;min-width:0;display:flex;flex-direction:column;overflow:hidden;}
  .ctools{padding:10px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:8px;}
  .ctools input{width:100%;padding:9px 11px;border-radius:9px;border:1px solid rgba(255,255,255,0.13);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:13px;outline:none;}
  .ctools input:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .seg{display:flex;gap:4px;flex-wrap:wrap;}
  .seg button{padding:5px 9px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--ink2);font-family:'Archivo',sans-serif;font-size:11.5px;font-weight:600;cursor:pointer;}
  .seg button.on{background:var(--gold-soft);border-color:rgba(var(--gold-rgb),0.4);color:var(--ink);}
  .convs{overflow-y:auto;flex:1;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.18) transparent;}
  .conv{display:grid;grid-template-columns:38px minmax(0,1fr);gap:10px;padding:11px 12px;border-bottom:1px solid var(--line);cursor:pointer;align-items:start;}
  .conv:hover{background:rgba(255,255,255,0.03);}
  .conv.on{background:var(--gold-soft);}
  .av{width:38px;height:38px;border-radius:50%;background:#1d1d22;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;color:var(--gold);}
  .conv .min,.thead .min{min-width:0;}
  .conv .nm{font-weight:700;font-size:13.5px;display:flex;align-items:center;gap:7px;min-width:0;}
  .conv .nm .tx{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .conv .pv{font-size:12px;color:var(--muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .conv .pv b{color:var(--ink2);font-weight:600;}
  .conv .chip{margin-top:5px;font-size:10.5px;padding:2px 8px 3px;}
  .conv .tm{margin-left:auto;flex:none;font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:400;color:var(--muted);white-space:nowrap;}
  .pend{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;background:#e07a7a;box-shadow:0 0 0 3px rgba(224,122,122,0.2);}
  .convs .mas{padding:12px;text-align:center;}
  .cbar{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap;margin-bottom:10px;padding:10px 14px;border-radius:12px;border:1px solid rgba(232,184,107,0.4);background:rgba(232,184,107,0.08);font-size:13px;color:var(--ink2);}
  .thead{padding:11px 14px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
  .thead .nm{font-weight:800;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .thead .meta{font-size:11.5px;color:var(--muted);margin-top:2px;}
  .thead .sp{flex:1;}
  .thead .btn{padding:8px 12px;font-size:12.5px;}
  .thead .back{display:none;}
  .hilo{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;background:radial-gradient(circle at 50% 0%,rgba(var(--gold-rgb),0.05),transparent 60%);scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.18) transparent;}
  .hilo .msg{max-width:min(78%,620px);margin:4px 0;}
  .hilo .msg.user{align-self:flex-start;}
  .hilo .msg.assistant{align-self:flex-end;}
  .hilo .msg a{color:inherit;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;}
  .hilo .msg .t{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:5px;}
  .hilo .msg.user .t{justify-content:flex-start;}
  .hilo .msg .tk{letter-spacing:-1px;}
  .hilo .msg .tk.leido{color:#6fb7f0;}
  .hilo .msg .falla{display:block;font-size:11.5px;color:#f0a3a3;margin-top:5px;line-height:1.4;}
  .hilo .msg.mal{border-color:rgba(224,122,122,0.5);background:rgba(224,122,122,0.10);}
  .dia{align-self:center;font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);margin:12px auto 6px;}
  .sysm{align-self:center;font-size:11.5px;color:var(--muted);background:rgba(255,255,255,0.04);border:1px dashed var(--line);padding:5px 11px;border-radius:12px;text-align:center;max-width:92%;margin:6px auto;line-height:1.4;}
  .med{margin-bottom:4px;}
  .med img{display:block;max-width:100%;max-height:300px;border-radius:9px;cursor:zoom-in;}
  .med.sticker img{max-height:120px;}
  .med video{display:block;max-width:100%;max-height:300px;border-radius:9px;}
  .med audio{display:block;width:250px;max-width:100%;}
  .tfoot{padding:10px 12px;border-top:1px solid var(--line);}
  .tfoot form{display:flex;gap:8px;align-items:flex-end;}
  .tfoot textarea{flex:1;min-width:0;max-height:140px;padding:11px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;line-height:1.4;outline:none;resize:none;}
  .tfoot textarea:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .tfoot .note{font-size:11.5px;color:var(--muted);margin-top:6px;line-height:1.45;}
  .tfoot .note.err{color:#f0a3a3;}
  .tfoot .cerrada{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:12.5px;color:var(--ink2);line-height:1.45;}
  .tfoot .cerrada span{flex:1;min-width:200px;}
  /* conectar WhatsApp */
  .wcon{max-width:760px;}
  .wcon h3{margin:0 0 6px;font-size:17px;}
  .wcon>p{margin:0 0 14px;font-size:13.5px;color:var(--ink2);line-height:1.55;}
  .wpasos{list-style:none;margin:0 0 16px;padding:0;counter-reset:p;}
  .wpasos li{counter-increment:p;position:relative;padding:11px 0 11px 42px;border-bottom:1px solid rgba(255,255,255,0.06);font-size:13.5px;color:var(--ink2);line-height:1.55;}
  .wpasos li::before{content:counter(p);position:absolute;left:0;top:11px;width:27px;height:27px;border-radius:50%;border:1px solid rgba(var(--gold-rgb),0.45);color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;}
  .wpasos li b{color:var(--ink);}
  .wpasos a{color:var(--gold);}
  .wpasos code,.wcon code{background:rgba(255,255,255,0.07);padding:2px 7px;border-radius:6px;font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--gold);overflow-wrap:anywhere;}
  .wnum{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;border:1px solid var(--line);border-radius:12px;margin-bottom:8px;}
  .wnum .q{flex:1;min-width:160px;}
  .wnum .q b{display:block;font-size:14.5px;}
  .wnum .q span{font-size:12px;color:var(--muted);}
  .wopt{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--ink2);line-height:1.5;margin:12px 0;cursor:pointer;}
  .wopt input{margin-top:3px;accent-color:var(--gold);}
  .sheet .fila{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);font-size:13px;}
  .sheet .sec{margin:16px 0 6px;}
`;

export const CHATS_CSS_MOVIL = String.raw`
    .en-chats .main{padding-bottom:76px;}
    .chats{grid-template-columns:1fr;height:calc(100vh - 210px);height:calc(100dvh - 210px);min-height:360px;}
    .chats.open{height:calc(100vh - 100px);height:calc(100dvh - 100px);}
    .chats.open .clist{display:none;}
    .chats:not(.open) .cthread{display:none;}
    .enhilo .head,.enhilo .cbar{display:none;}
    .thead{padding:9px 10px;flex-wrap:nowrap;}
    .thead .min{flex:1;}
    .thead .sp{display:none;}
    .thead .back{display:inline-flex;}
    .thead .btn{padding:7px 10px;font-size:12px;white-space:nowrap;}
    .thead .solo-pc{display:none;}
    .hilo{padding:10px;}
    .hilo .msg{max-width:88%;}
    .ctools input,.tfoot textarea{font-size:16px;}
`;

export const CHATS_HTML = String.raw`
  <!-- CHATS (v1.4): tus conversaciones de WhatsApp -->
  <section class="tab" id="tab-chats" hidden>
    <div class="head">
      <div><h2>Chats</h2><p>Tus conversaciones de WhatsApp. El punto rojo quiere decir que te escribió y nadie le ha respondido.</p></div>
      <div class="head-acc"><span class="info" id="chatsInfo"></span><button class="btn ghost mini" type="button" id="chatsCfg" hidden>⚙️ Conexión</button></div>
    </div>
    <div class="cbar" id="chatsBar" hidden><span>Tu WhatsApp está desconectado: no están entrando mensajes nuevos.</span><button class="btn mini" type="button" id="chatsReconectar">Conectar</button></div>
    <div class="card wcon" id="waConectar" hidden></div>
    <div class="chats" id="chats" hidden>
      <div class="clist">
        <div class="ctools">
          <input id="chatBuscar" type="search" placeholder="Buscar por nombre o número…">
          <div class="seg" id="chatFiltro"><button type="button" data-f="todos" class="on">Todos</button><button type="button" data-f="sin_responder">Sin responder</button><button type="button" data-f="seguimiento">Seguimiento</button></div>
        </div>
        <div class="convs" id="convs"><div class="empty">Cargando…</div></div>
      </div>
      <div class="cthread" id="cthread"><div class="empty">Elige una conversación de la lista.</div></div>
    </div>
  </section>
`;

export const CHATS_JS = String.raw`
  /* ---------- CHATS (v1.4): tus conversaciones de WhatsApp ---------- */
  var WA = { conectado: false, hay: false };
  var chatFiltro = 'todos', chatPagina = 1, chatLista = [], chatId = null, chatDatos = null, chatMarca = '', chatCarga = 0;
  var TITULO = document.title;
  var SALTO = String.fromCharCode(10);
  var RE_LINK = new RegExp('https?://[^ <' + SALTO + ']+', 'g');

  function pintarBadge(n){
    var b = $('badgeChats'); b.textContent = n > 99 ? '99+' : n; b.hidden = !n;
    document.title = (n ? '(' + n + ') ' : '') + TITULO;
  }
  function iniciales(nombre){
    var p = String(nombre || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/ +/).filter(Boolean).slice(0, 2);
    return p.map(function(w){ return Array.from(w)[0].toUpperCase(); }).join('') || '?';
  }
  function nombreChat(c){ return c.name || c.phone || '(sin nombre)'; }
  /* Primero se escapa todo y después se vuelven clic los links. */
  function conLinks(t){
    return esc(t).replace(RE_LINK, function(u){
      var cola = ''; while(u && '.,;:!?)'.indexOf(u.charAt(u.length - 1)) >= 0){ cola = u.charAt(u.length - 1) + cola; u = u.slice(0, -1); }
      return '<a target="_blank" rel="noopener noreferrer" href="' + u + '">' + u + '</a>' + cola;
    });
  }
  function horaDe(s){ try { return parseUTC(s).toLocaleTimeString('es', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }); } catch(e){ return ''; } }
  function diaDe(s){ return parseUTC(s).toLocaleDateString('en-CA', { timeZone: TZ }); }
  function diaTxt(d){
    if(d === diaLocal(0)) return 'Hoy';
    if(d === diaLocal(1)) return 'Ayer';
    try { return new Date(d + 'T12:00:00Z').toLocaleDateString('es', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }); } catch(e){ return d; }
  }
  /* Doble toque para lo que no se puede deshacer. */
  function dobleToque(b, hacer){
    var armado = false, t = null, txt = b.textContent;
    b.addEventListener('click', function(){
      if(!armado){ armado = true; b.classList.add('confirmar'); b.textContent = '¿Seguro? Toca otra vez'; t = setTimeout(function(){ armado = false; b.classList.remove('confirmar'); b.textContent = txt; }, 4000); return; }
      clearTimeout(t); b.disabled = true; hacer(b);
    });
  }

  /* ---- la lista ---- */
  function cargarChats(mas){
    if(!mas) chatPagina = 1;
    var ps = new URLSearchParams(); ps.set('filtro', chatFiltro); ps.set('pagina', String(chatPagina));
    var q = $('chatBuscar').value.trim(); if(q) ps.set('q', q);
    var turno = ++chatCarga;
    return api('/torre/api/chats?' + ps.toString()).then(function(d){
      if(!d.ok || turno !== chatCarga) return;
      WA.conectado = d.conectado; WA.hay = d.hay_chats; WA.llave = d.llave; WA.numero = d.numero; WA.asistente = d.asistente || '';
      pintarBadge(d.sin_responder);
      var ver = d.conectado || d.hay_chats;
      $('chats').hidden = !ver; $('chatsCfg').hidden = !ver;
      $('chatsBar').hidden = d.conectado || !d.hay_chats;
      $('chatsInfo').textContent = d.conectado ? d.numero : '';
      if(!ver){ pintarConexion(); return; }
      $('waConectar').hidden = true;
      chatLista = mas ? chatLista.concat(d.conversaciones || []) : (d.conversaciones || []);
      pintarLista(d.hay_mas);
    }).catch(function(){ if(!chatLista.length) $('convs').innerHTML = '<div class="empty">No pude cargar tus chats. Revisa tu internet.</div>'; });
  }
  function pintarLista(hayMas){
    var vacio = $('chatBuscar').value.trim() ? 'Nadie con ese nombre o número.' : chatFiltro === 'sin_responder' ? 'Nadie espera respuesta: vas al día.' : chatFiltro === 'seguimiento' ? 'Nadie en seguimiento te ha escrito.' : 'Todavía no hay conversaciones. Pídele a alguien que te escriba a ' + (WA.numero || 'tu WhatsApp') + ' y aparece aquí.';
    $('convs').innerHTML = (chatLista.length ? chatLista.map(function(c){
      return '<div class="conv' + (c.id === chatId ? ' on' : '') + '" data-id="' + c.id + '"><div class="av">' + esc(iniciales(c.name)) + '</div>' +
        '<div class="min"><div class="nm"><span class="tx">' + esc(nombreChat(c)) + '</span>' + (c.sin_responder ? '<span class="pend" title="Te escribió y nadie le ha respondido"></span>' : '') + (c.avisar ? '<span class="cmp" title="' + esc(WA.asistente || 'Tu asistente') + ' te necesita aquí">🔔</span>' : '') +
        '<span class="tm" title="' + esc(fmtFecha(c.ult_at)) + '">' + esc(rel(c.ult_at)) + '</span></div>' +
        '<div class="pv">' + (c.ult_rol === 'user' ? '' : c.ult_via === 'asistente' ? '<b>🤖</b> ' : '<b>Tú:</b> ') + esc(c.ult_texto || '') + '</div>' +
        '<span class="chip st-' + esc(c.status) + '">' + esc(NOMBRES[c.status] || c.status) + '</span></div></div>';
    }).join('') : '<div class="empty">' + esc(vacio) + '</div>') + (hayMas ? '<div class="mas"><button class="btn ghost mini" type="button" id="chatMas">Ver más</button></div>' : '');
  }
  $('convs').addEventListener('click', function(e){
    if(e.target.closest('#chatMas')){ chatPagina++; cargarChats(true); return; }
    var c = e.target.closest('.conv'); if(c) abrirChat(Number(c.getAttribute('data-id')));
  });
  $('chatFiltro').addEventListener('click', function(e){
    var b = e.target.closest('[data-f]'); if(!b) return;
    chatFiltro = b.getAttribute('data-f');
    var bs = $('chatFiltro').querySelectorAll('button'); for(var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i] === b);
    cargarChats();
  });
  var chatTimer = null;
  $('chatBuscar').addEventListener('input', function(){ clearTimeout(chatTimer); chatTimer = setTimeout(function(){ cargarChats(); }, 350); });

  /* ---- el hilo ---- */
  function irAlChat(id){ cerrarFicha(); irA('chats'); abrirChat(id); }
  function cerrarHilo(){
    chatId = null; chatDatos = null;
    $('chats').classList.remove('open'); $('tab-chats').classList.remove('enhilo');
    $('cthread').innerHTML = '<div class="empty">Elige una conversación de la lista.</div>';
    var cs = $('convs').querySelectorAll('.conv.on'); for(var i = 0; i < cs.length; i++) cs[i].classList.remove('on');
  }
  function abrirChat(id){
    if(chatId !== id){ $('cthread').innerHTML = '<div class="empty">Cargando…</div>'; chatDatos = null; }
    chatId = id;
    var cs = $('convs').querySelectorAll('.conv');
    for(var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', Number(cs[i].getAttribute('data-id')) === id);
    $('chats').classList.add('open'); $('tab-chats').classList.add('enhilo');
    return api('/torre/api/chat/' + id).then(function(d){
      if(chatId !== id) return;
      if(!d.ok){ cerrarHilo(); cargarChats(); return; }
      var nuevo = !chatDatos;
      if(!nuevo){
        /* Conserva los mensajes anteriores que ya habías cargado. */
        var minimo = d.mensajes.reduce(function(x, m){ return Math.min(x, m.id); }, Infinity);
        var viejos = chatDatos.mensajes.filter(function(m){ return m.id < minimo; });
        if(viejos.length){ d.mensajes = viejos.concat(d.mensajes); d.hay_mas = chatDatos.hay_mas; }
      }
      chatDatos = d;
      if(nuevo) pintarHilo(); else { pintarCabeza(); pintarMensajes(false); pintarPie(); }
    }).catch(function(){ if(chatId === id && !chatDatos) $('cthread').innerHTML = '<div class="empty">No pude abrir el chat. Revisa tu internet.</div>'; });
  }
  function pintarHilo(){
    $('cthread').innerHTML = '<div class="thead" id="chatCab"></div><div id="chatAs"></div><div class="hilo" id="chatHilo"></div><div class="tfoot" id="chatPie"></div>';
    pintarCabeza(); pintarPie(); pintarMensajes(true);
  }
  function pintarCabeza(){
    var d = chatDatos, L = d.lead;
    $('chatCab').innerHTML = '<button class="btn ghost back" type="button" data-a="volver" aria-label="Volver a la lista">←</button>' +
      '<div class="min"><div class="nm">' + esc(nombreChat(L)) + '</div><div class="meta">' + esc(d.whatsapp || L.phone || '') + ' · ' + esc(NOMBRES[L.status] || L.status) + '</div></div><span class="sp"></span>' +
      (d.sin_responder ? '<button class="btn ghost solo-pc" type="button" data-a="atendido">✓ Atendido</button>' : '') +
      '<button class="btn ghost" type="button" data-a="ficha">Ver ficha</button>' +
      '<button class="btn ghost" type="button" data-a="mas" aria-label="Más opciones">⋯</button>';
    $('chatAs').innerHTML = franjaAs(d);
  }
  var VIA = { celular: 'desde tu celular', api: 'desde YCloud' };
  function viaTxt(m){ return m.via === 'asistente' ? '🤖 ' + esc((chatDatos.asistente && chatDatos.asistente.nombre) || WA.asistente || 'Asistente') : VIA[m.via] || ''; }
  function marcaEnvio(m){
    if(m.estado === 'read') return '<span class="tk leido" title="Lo leyó">✓✓</span>';
    if(m.estado === 'delivered') return '<span class="tk" title="Le llegó">✓✓</span>';
    if(m.estado === 'sent' || m.estado === 'accepted') return '<span class="tk" title="Enviado">✓</span>';
    if(m.estado === 'enviando') return '<span title="Enviando">🕓</span>';
    return '';
  }
  function htmlMedia(m){
    var x = m.media; if(!x) return '';
    var abre = '<div class="med ' + esc(x.clase) + '" data-media="' + x.id + '" data-clase="' + esc(x.clase) + '" data-nombre="' + esc(x.nombre || '') + '">';
    if(medCache[x.id]) return abre + medCache[x.id] + '</div>';
    var txt = x.clase === 'image' || x.clase === 'sticker' ? 'Cargando foto…' : x.clase === 'audio' ? '▶ Escuchar audio' : x.clase === 'video' ? '▶ Ver video' : '⬇ Descargar ' + esc(x.nombre || 'documento');
    return abre + '<button class="btn ghost mini" type="button" data-ver="' + x.id + '">' + txt + '</button></div>';
  }
  function pintarMensajes(alFinal){
    var h = $('chatHilo'); if(!h || !chatDatos) return;
    var abajo = alFinal || h.scrollHeight - h.scrollTop - h.clientHeight < 80, altoAntes = h.scrollHeight, topAntes = h.scrollTop;
    var ms = chatDatos.mensajes.slice().sort(function(a, b){ return a.at === b.at ? a.id - b.id : (a.at < b.at ? -1 : 1); });
    var out = chatDatos.hay_mas ? '<div style="text-align:center;"><button class="btn ghost mini" type="button" data-a="antes">Ver mensajes anteriores</button></div>' : '', dia = '';
    ms.forEach(function(m){
      var dd = diaDe(m.at);
      if(dd !== dia){ dia = dd; out += '<div class="dia">' + esc(diaTxt(dd)) + '</div>'; }
      if(m.tipo === 'reaction' || m.tipo === 'unsupported' || m.tipo === 'borrado'){ out += '<div class="sysm">' + esc(m.texto) + ' · ' + esc(horaDe(m.at)) + '</div>'; return; }
      var mio = m.rol !== 'user';
      var viejo = m.estado === 'enviando' && Date.now() - parseUTC(m.at).getTime() > 120000;
      var falla = m.estado === 'failed' ? 'No le llegó. ' + (m.error || '') : (m.estado === 'dudoso' || viejo) ? (m.error || 'No supe si alcanzó a salir. Revisa en tu celular antes de repetirlo.') : '';
      var txt = m.media ? (m.media.pie || '') : m.texto;
      out += '<div class="msg ' + (mio ? 'assistant' : 'user') + (falla ? ' mal' : '') + '">' + htmlMedia(m) + (txt ? conLinks(txt) : '') +
        (falla ? '<span class="falla">⚠️ ' + esc(falla) + '</span>' : '') +
        '<span class="t"><span>' + esc(horaDe(m.at)) + (mio && viaTxt(m) ? ' · ' + viaTxt(m) : '') + (m.canal && m.canal !== 'whatsapp' ? ' · ' + esc(m.canal) : '') + '</span>' + (mio && !falla ? marcaEnvio(m) : '') + '</span></div>';
    });
    h.innerHTML = out || '<div class="empty">Sin mensajes todavía.</div>';
    h.scrollTop = abajo ? h.scrollHeight : (alFinal === null ? topAntes + (h.scrollHeight - altoAntes) : topAntes);
    cargarFotos();
  }
  function pintarPie(){
    var d = chatDatos, p = $('chatPie'); if(!p) return;
    var modo = !d.conectado ? 'off' : d.ventana_hasta ? 'si' : 'no';
    var nota = d.ventana_hasta ? 'Le puedes responder desde aquí hasta ' + esc(hastaTxt(d.ventana_hasta)) + '. WhatsApp da 24 horas desde su último mensaje.' : '';
    if(p.getAttribute('data-modo') === modo){ var n = p.querySelector('.note'); if(n && !n.classList.contains('err')) n.innerHTML = nota; return; }
    p.setAttribute('data-modo', modo);
    var wa = d.whatsapp ? '<a class="btn mini wa" target="_blank" rel="noopener" style="text-decoration:none;" href="https://wa.me/' + esc(d.whatsapp.slice(1)) + '">Abrir en WhatsApp</a>' : '';
    if(modo === 'si'){
      p.innerHTML = '<form id="chatForm"><textarea id="chatTexto" rows="1" maxlength="4096" placeholder="Escribe tu respuesta…"></textarea><button class="btn" type="submit">Enviar</button></form><div class="note">' + nota + '</div>';
      var ta = p.querySelector('#chatTexto');
      var crecer = function(){ ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight + 2) + 'px'; };
      ta.addEventListener('input', crecer);
      /* En computador Enter envía (Mayús + Enter baja de línea); en el celular Enter baja de línea. */
      ta.addEventListener('keydown', function(e){ if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && !window.matchMedia('(pointer: coarse)').matches){ e.preventDefault(); enviarChat(); } });
      p.querySelector('#chatForm').addEventListener('submit', function(e){ e.preventDefault(); enviarChat(); });
      crecer();
      if(!window.matchMedia('(pointer: coarse)').matches) ta.focus();
    } else {
      var t = modo === 'off' ? 'Tu WhatsApp está desconectado.' : d.escribio ? 'Pasaron más de 24 horas desde su último mensaje: WhatsApp solo deja escribirle desde tu celular.' : 'Esta persona no te ha escrito por WhatsApp: para empezar tú, escríbele desde tu celular.';
      p.innerHTML = '<div class="cerrada"><span>' + t + '</span>' + wa + '</div>';
    }
  }
  function hastaTxt(iso){
    try {
      var f = new Date(iso), d = f.toLocaleDateString('en-CA', { timeZone: TZ });
      var hora = f.toLocaleTimeString('es', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
      return d === diaLocal(0) ? 'las ' + hora + ' de hoy' : 'las ' + hora + ' de mañana';
    } catch(e){ return ''; }
  }
  /* Cada intento lleva una marca única: si se corta el internet y repites, no sale dos veces. */
  var envioPend = { txt: '', id: '' };
  function marcaNueva(){ return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'e' + Date.now() + '-' + Math.floor(Math.random() * 1e9); }
  function enviarChat(){
    var ta = $('chatTexto'), f = $('chatForm'); if(!ta || !f) return;
    var b = f.querySelector('button'), n = $('chatPie').querySelector('.note'), id = chatId, t = ta.value.trim();
    if(!t || b.disabled) return;
    var clave = id + '|' + t;
    if(envioPend.txt !== clave) envioPend = { txt: clave, id: marcaNueva() };
    b.disabled = true; b.textContent = 'Enviando…';
    var fin = function(){ b.disabled = false; b.textContent = 'Enviar'; };
    post('/torre/api/lead/' + id + '/whatsapp', { texto: t, envio: envioPend.id }).then(function(r){
      fin();
      if(!r.ok){ n.className = 'note err'; n.textContent = r.mensaje || 'No se pudo enviar.'; return; }
      envioPend = { txt: '', id: '' };
      if(r.mensaje) aviso(r.mensaje);
      n.className = 'note';
      if(chatId === id){ ta.value = ''; ta.style.height = 'auto'; abrirChat(id).then(function(){ var h = $('chatHilo'); if(h) h.scrollTop = h.scrollHeight; }); }
      cargarChats();
    }).catch(function(){ fin(); n.className = 'note err'; n.textContent = 'No pude conectar. Revisa tu internet y toca Enviar otra vez: no se repite.'; });
  }
  $('cthread').addEventListener('click', function(e){
    var ver = e.target.closest('[data-ver]'); if(ver){ verMedia(ver.closest('.med'), true); return; }
    var im = e.target.closest('.med img'); if(im){ window.open(im.src, '_blank', 'noopener'); return; }
    var fr = e.target.closest('[data-franja]'); if(fr){ franjaAccion(fr); return; }
    var a = e.target.closest('[data-a]'); if(!a) return;
    var que = a.getAttribute('data-a'), id = chatId;
    if(que === 'volver'){ cerrarHilo(); return; }
    if(que === 'ficha'){ abrirFicha(id); return; }
    if(que === 'atendido'){ a.disabled = true; atendido(id); return; }
    if(que === 'antes'){
      a.disabled = true; a.textContent = 'Cargando…';
      var primero = chatDatos.mensajes.reduce(function(x, m){ return Math.min(x, m.id); }, Infinity);
      api('/torre/api/chat/' + id + '?antes=' + primero).then(function(d){
        if(!d.ok || chatId !== id) return;
        chatDatos.mensajes = d.mensajes.concat(chatDatos.mensajes); chatDatos.hay_mas = d.hay_mas; pintarMensajes(null);
      }).catch(function(){ a.disabled = false; a.textContent = 'Ver mensajes anteriores'; });
      return;
    }
    if(que === 'mas') menuChat(id);
  });
  function atendido(id){
    post('/torre/api/chat/' + id + '/atendido').then(function(r){ aviso(r.mensaje || 'Listo.'); if(chatId === id) abrirChat(id); cargarChats(); }).catch(function(){ aviso('No pude conectar. Revisa tu internet.'); });
  }
  function menuChat(id){
    var d = chatDatos, L = d.lead, op = '';
    if(d.sin_responder) op += '<button class="btn ghost" type="button" data-m="atendido">✓ Marcar como atendido</button>';
    if(d.whatsapp) op += '<a class="btn ghost" style="text-decoration:none;" target="_blank" rel="noopener" href="https://wa.me/' + esc(d.whatsapp.slice(1)) + '">Abrir en WhatsApp</a>';
    if(L.channel === 'whatsapp') op += '<button class="btn ghost" type="button" data-m="personal">Es personal: quitarlo del CRM</button>';
    hoja('<h3>' + esc(nombreChat(L)) + '</h3><div class="opts">' + op + '</div>' + (L.channel === 'whatsapp' ? '<p style="margin:12px 0 0;">«Es personal» borra su ficha y su chat de tu CRM, y sus próximos mensajes ya no entran. En tu WhatsApp todo sigue igual.</p>' : '') + '<div class="row"><button class="btn ghost" type="button" data-m="no">Cerrar</button></div>', function(s){
      var no = s.querySelector('[data-m=no]'), at = s.querySelector('[data-m=atendido]'), pe = s.querySelector('[data-m=personal]');
      no.addEventListener('click', cerrarHoja);
      if(at) at.addEventListener('click', function(){ cerrarHoja(); atendido(id); });
      if(pe) dobleToque(pe, function(b){
        post('/torre/api/chat/' + id + '/personal').then(function(r){
          aviso(r.mensaje || (r.ok ? 'Listo.' : 'No se pudo.'));
          if(!r.ok){ b.disabled = false; return; }
          cerrarHoja(); cerrarHilo(); cargarChats();
        }).catch(function(){ b.disabled = false; aviso('No pude conectar. Revisa tu internet.'); });
      });
    });
  }

  /* ---- fotos, audios y documentos: se piden con tu clave, uno por uno ---- */
  var medCache = {}, medPidiendo = {};
  var mira = window.IntersectionObserver ? new IntersectionObserver(function(es){
    es.forEach(function(x){ if(x.isIntersecting){ mira.unobserve(x.target); verMedia(x.target, false); } });
  }, { rootMargin: '200px' }) : null;
  function cargarFotos(){
    var l = $('chatHilo').querySelectorAll('.med');
    for(var i = 0; i < l.length; i++){
      var c = l[i].getAttribute('data-clase');
      if((c === 'image' || c === 'sticker') && l[i].querySelector('[data-ver]')){ if(mira) mira.observe(l[i]); else verMedia(l[i], false); }
    }
  }
  function verMedia(el, tocado){
    var id = el.getAttribute('data-media'), clase = el.getAttribute('data-clase'), b = el.querySelector('[data-ver]');
    if(medPidiendo[id]) return;
    medPidiendo[id] = true; if(b && tocado){ b.disabled = true; b.textContent = 'Cargando…'; }
    fetch('/torre/api/media/' + id, { headers: { 'x-torre-key': getKey() } }).then(function(r){
      if(r.status === 401 && (r.headers.get('content-type') || '').indexOf('json') >= 0){ showLogin('Clave incorrecta o vencida.'); throw new Error('401'); }
      if(!r.ok) return r.json().then(function(j){ var e = new Error(j.mensaje || 'No se pudo abrir.'); e.final = r.status === 404; e.motivo = j.mensaje || ''; throw e; });
      return r.blob();
    }).then(function(bl){
      delete medPidiendo[id];
      var url = URL.createObjectURL(bl), tipo = String(bl.type || '');
      var ver = clase !== 'document' && (tipo.indexOf('image/') === 0 || tipo.indexOf('audio/') === 0 || tipo.indexOf('video/') === 0) && tipo.indexOf('svg') < 0;
      if(!ver){
        var a = document.createElement('a'); a.href = url; a.download = el.getAttribute('data-nombre') || 'archivo'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
        if(b){ b.disabled = false; b.textContent = '⬇ Descargar otra vez'; }
        return;
      }
      var h = tipo.indexOf('image/') === 0 ? '<img alt="Foto del chat" src="' + url + '">' : tipo.indexOf('audio/') === 0 ? '<audio controls src="' + url + '"></audio>' : '<video controls playsinline src="' + url + '"></video>';
      medCache[id] = h;
      var hilo = $('chatHilo'), abajo = hilo && hilo.scrollHeight - hilo.scrollTop - hilo.clientHeight < 80;
      var vivo = hilo && hilo.querySelector('[data-media="' + id + '"]'); if(!vivo) return;
      vivo.innerHTML = h;
      var im = vivo.querySelector('img'); if(im && abajo) im.addEventListener('load', function(){ hilo.scrollTop = hilo.scrollHeight; });
      var au = vivo.querySelector('audio,video'); if(au && tocado){ var pr = au.play(); if(pr && pr.catch) pr.catch(function(){}); }
    }).catch(function(err){
      delete medPidiendo[id];
      if(String(err.message) === '401') return;
      var hilo2 = $('chatHilo'), donde = (hilo2 && hilo2.querySelector('[data-media="' + id + '"]')) || el;
      /* Ya no existe en YCloud: se recuerda para no pedirlo otra vez. Si fue el internet, se puede reintentar. */
      if(err.final){ medCache[id] = '<span class="falla">' + esc(err.message) + '</span>'; donde.innerHTML = medCache[id]; return; }
      donde.innerHTML = (err.motivo ? '<span class="falla">' + esc(err.motivo) + '</span>' : '') + '<button class="btn ghost mini" type="button" data-ver="' + id + '">' + (err.motivo ? 'Reintentar' : 'No pude traerlo. Tocar para reintentar') + '</button>';
    });
  }

  /* ---- conectar ---- */
  var YC_PASOS = '<ol class="wpasos">' +
    '<li><b>Ten WhatsApp Business en tu celular.</b> Es la app gratis de WhatsApp para negocios (versión 2.24.17 o más nueva). Con el WhatsApp normal no funciona. Si tu número está en el normal, instala WhatsApp Business: te pasa los chats.</li>' +
    '<li><b>Crea tu cuenta gratis en YCloud</b>, la empresa que une tu WhatsApp con el CRM: <a target="_blank" rel="noopener" href="https://www.ycloud.com">ycloud.com ↗</a></li>' +
    '<li><b>Conecta tu número en YCloud.</b> Entra a WhatsApp → WhatsApp accounts → Create Channel → <b>WhatsApp Business APP Coexistence</b> → <b>Connect by QR code</b>. Escribe el nombre legal de tu negocio: Meta puede pedirte papeles para verificarlo. Si no tienes página web, marca «My business does not have a website or profile page». Luego escanea el código con tu celular.</li>' +
    '<li><b>Copia tu llave.</b> En YCloud: Developers → API key. Toca el ojo para verla (te pide activar la verificación en dos pasos).</li>' +
    '<li><b>Guárdala en Cloudflare.</b> Entra a dash.cloudflare.com → Workers y Pages → tu CRM → Settings (Configuración) → Variables and Secrets (Variables y secretos) → Add (Agregar). Tipo <b>Secret</b>, nombre <code>YCLOUD_API_KEY</code>, valor tu llave. Toca Deploy. No se la mandes a nadie ni la subas a GitHub.</li></ol>';
  function pintarConexion(){
    var w = $('waConectar'); w.hidden = false; $('chats').hidden = true; $('chatsBar').hidden = true;
    w.innerHTML = '<h3>Conecta tu WhatsApp y responde desde aquí</h3><p>Con tu mismo número. Tu celular sigue funcionando igual y lo que respondas allá también aparece aquí. Se hace una sola vez.</p><div></div>';
    guiaWhatsApp(w.lastChild, function(){ w.hidden = true; cargarChats(); });
  }
  /* La guía completa dentro de «p»; al conectar llama a «listo». También la usa el paso 1 del asistente. */
  function guiaWhatsApp(p, listo){
    p.innerHTML = '<div class="empty">Revisando…</div>';
    api('/torre/api/whatsapp').then(function(d){ if(d.ok) pintarPaso(p, listo, d); }).catch(function(){ p.innerHTML = '<div class="empty">No pude conectar. Revisa tu internet y toca Actualizar.</div>'; });
  }
  function pintarPaso(p, listo, d){
    if(!d.llave){
      p.innerHTML = YC_PASOS + '<button class="btn" type="button" data-wa="seguir">Ya la guardé, seguir</button><p class="mail-msg" style="margin:12px 0 0;">Meta regala 1.000 respuestas al mes por número y después cobra por cada una. Lo que respondes desde tu celular no tiene costo.</p>';
      p.querySelector('[data-wa=seguir]').addEventListener('click', function(){
        var b = this; b.disabled = true; b.textContent = 'Revisando…';
        api('/torre/api/whatsapp').then(function(r){ if(r.ok && !r.llave) aviso('Todavía no veo la llave. Revisa que se llame YCLOUD_API_KEY y que hayas tocado Deploy en Cloudflare.'); pintarPaso(p, listo, r); }).catch(function(){ b.disabled = false; b.textContent = 'Ya la guardé, seguir'; });
      });
      return;
    }
    var nums = d.numeros || [];
    if(d.error || !nums.length){
      p.innerHTML = '<p class="mail-msg' + (d.error ? ' err' : '') + '" style="font-size:13.5px;">' + esc(d.error || 'Tu llave funciona, pero en tu cuenta de YCloud todavía no hay un WhatsApp conectado. Haz el paso 3 y vuelve.') + '</p>' + YC_PASOS + '<button class="btn" type="button" data-wa="otra">Revisar otra vez</button>';
      p.querySelector('[data-wa=otra]').addEventListener('click', function(){ guiaWhatsApp(p, listo); });
      return;
    }
    p.innerHTML = '<p style="margin:0 0 10px;font-size:13.5px;color:var(--ink2);">Tu llave funciona. Elige el número que quieres ver aquí:</p>' + nums.map(function(n){
      return '<div class="wnum"><div class="q"><b>' + esc(n.numero) + '</b><span>' + esc(n.nombre || '') + (n.estado && n.estado !== 'CONNECTED' ? ' · en YCloud aparece ' + esc(n.estado) : '') + '</span></div><button class="btn mini" type="button" data-num="' + esc(n.numero) + '">Conectar</button></div>';
    }).join('') + '<label class="wopt"><input type="checkbox" data-wa="todos" checked><span><b>Guardar como lead a quien me escriba por primera vez.</b> Quítale la marca si con ese número también hablas con familia y amigos: así solo se guardan los chats de quienes ya están en tu CRM.</span></label><div class="mail-msg" data-wa="msg"></div>';
    p.onclick = function(e){
      var b = e.target.closest('[data-num]'); if(!b || b.disabled) return;
      b.disabled = true; b.textContent = 'Conectando…';
      var no = function(t){ b.disabled = false; b.textContent = 'Conectar'; var m = p.querySelector('[data-wa=msg]'); m.className = 'mail-msg err'; m.textContent = t; };
      post('/torre/api/whatsapp/conectar', { numero: b.getAttribute('data-num'), leads_nuevos: p.querySelector('[data-wa=todos]').checked }).then(function(r){
        if(!r.ok){ no(r.mensaje || 'No se pudo conectar.'); return; }
        aviso(r.mensaje); listo();
      }).catch(function(){ no('No pude conectar. Revisa tu internet y vuelve a intentar.'); });
    };
  }
  $('chatsReconectar').addEventListener('click', pintarConexion);
  $('chatsCfg').addEventListener('click', function(){
    if(!WA.conectado){ pintarConexion(); return; }
    hoja('<h3>Tu conexión de WhatsApp</h3><div id="cfgW"><p>Revisando…</p></div><div class="row"><button class="btn ghost" type="button" id="cfgNo">Cerrar</button></div>', function(s){
      s.querySelector('#cfgNo').addEventListener('click', cerrarHoja);
      api('/torre/api/whatsapp').then(function(d){ if(d.ok) pintarCfg(s, d); }).catch(function(){ s.querySelector('#cfgW').innerHTML = '<p>No pude conectar. Revisa tu internet.</p>'; });
    });
  });
  function pintarCfg(s, d){
    var c = s.querySelector('#cfgW'); if(!c) return;
    var bien = d.aviso === 'active';
    var est = !d.llave ? 'Falta tu llave de YCloud en Cloudflare: no puedes responder desde aquí.' : d.error ? d.error : bien ? 'Funcionando: los mensajes entran solos.' : d.aviso === 'borrado' ? 'La conexión ya no existe en YCloud: no están entrando mensajes.' : 'YCloud pausó la conexión: no están entrando mensajes.';
    var ig = d.ignorados || [];
    c.innerHTML = '<div class="fila"><b>' + esc(d.numero) + '</b><span style="color:var(--muted);">' + esc(d.nombre || '') + '</span></div>' +
      '<p style="margin:10px 0;color:' + (bien && d.llave ? '#9fd8ab' : '#f0a3a3') + ';">' + (bien && d.llave ? '● ' : '⚠️ ') + esc(est) + '</p>' +
      (!bien && d.llave ? '<button class="btn mini" type="button" id="cfgRe">Volver a conectar</button>' : '') +
      '<label class="wopt"><input type="checkbox" id="cfgTodos"' + (d.leads_nuevos ? ' checked' : '') + '><span>Guardar como lead a quien me escriba por primera vez.</span></label>' +
      '<div class="sec">Contactos que quitaste · ' + ig.length + '</div>' + (ig.length ? ig.map(function(x){ return '<div class="fila"><span>' + esc(x.nombre || x.telefono) + '</span><button class="mini" type="button" data-vuelve="' + esc(x.telefono) + '">Volver a guardar</button></div>'; }).join('') : '<p style="margin:0;">Ninguno. Si te escribe alguien personal, abre su chat, toca ⋯ y «Es personal».</p>') +
      '<div style="margin-top:16px;"><button class="mini" type="button" id="cfgOff">Desconectar este WhatsApp</button></div>';
    c.querySelector('#cfgTodos').addEventListener('change', function(){ post('/torre/api/whatsapp/leads-nuevos', { activo: this.checked }).then(function(r){ aviso(r.mensaje || 'Listo.'); }).catch(function(){}); });
    var re = c.querySelector('#cfgRe');
    if(re) re.addEventListener('click', function(){ re.disabled = true; re.textContent = 'Conectando…'; post('/torre/api/whatsapp/conectar', { numero: d.numero }).then(function(r){ aviso(r.mensaje || 'No se pudo.'); if(r.ok) cerrarHoja(); else { re.disabled = false; re.textContent = 'Volver a conectar'; } }).catch(function(){ re.disabled = false; }); });
    dobleToque(c.querySelector('#cfgOff'), function(){ post('/torre/api/whatsapp/desconectar').then(function(r){ aviso(r.mensaje || 'Listo.'); cerrarHoja(); cerrarHilo(); cargarChats(); }).catch(function(){}); });
    c.addEventListener('click', function(e){ var b = e.target.closest('[data-vuelve]'); if(!b) return; b.disabled = true; post('/torre/api/whatsapp/ignorados/quitar', { telefono: b.getAttribute('data-vuelve') }).then(function(r){ aviso(r.mensaje || 'Listo.'); b.parentNode.remove(); }).catch(function(){ b.disabled = false; }); });
  }

  /* ---- lo nuevo llega solo: con Chats abierto pregunta cada 20 s; en las otras pestañas, cada 2 min (solo el número rojo) ---- */
  var pulsoVuelta = 0, pulsando = false;
  function pulso(primero){
    if(pulsando || document.hidden || !getKey() || $('app').hidden || !(primero || WA.conectado || WA.hay)) return;
    pulsando = true;
    var id = tabActual === 'chats' && chatDatos ? chatId : 0;
    api('/torre/api/chats/pulso' + (id ? '?lead=' + id : '')).then(function(d){
      pulsando = false;
      if(!d.ok) return;
      WA.conectado = d.conectado; WA.hay = !!d.marca;
      pintarBadge(d.sin_responder);
      if(tabActual !== 'chats'){ chatMarca = d.marca; return; }
      if(d.marca !== chatMarca){ if(chatMarca && chatPagina === 1) cargarChats(); chatMarca = d.marca; }
      if(!id || chatId !== id || !d.chat || !chatDatos) return;
      if(d.chat.ult_id !== chatDatos.ult_id || d.chat.sin_responder !== chatDatos.sin_responder || (d.chat.marca_as || '') !== (chatDatos.marca_as || '')){ abrirChat(id); return; }
      var cambio = false, por = {};
      (d.chat.estados || []).forEach(function(e){ por[e.id] = e; });
      chatDatos.mensajes.forEach(function(m){ var e = por[m.id]; if(e && (e.estado !== m.estado || e.error !== m.error)){ m.estado = e.estado; m.error = e.error; cambio = true; } });
      if(cambio) pintarMensajes(false);
    }).catch(function(){ pulsando = false; });
  }
  setInterval(function(){ pulsoVuelta++; if(tabActual === 'chats' || pulsoVuelta % 6 === 0) pulso(); }, 20000);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) pulso(); });
`;
