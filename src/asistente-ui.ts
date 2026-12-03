// ============================================================
//  IMPERIO CRM · La pestaña «Asistente» (v1.5): estilos, HTML y JS
//  torre.ts los pega dentro de la página. El JS corre en el mismo
//  bloque que el resto de la Torre, así que usa sus ayudas:
//  $, api, post, esc, aviso, hoja, cerrarHoja, rel, fmtFecha, num, TZ…
//  Importante: nada de backticks ni de ${ } dentro del JS.
// ============================================================

export const ASIS_CSS = String.raw`
  /* ---------- asistente (v1.5) ---------- */
  .aswrap{max-width:880px;display:grid;gap:12px;}
  .asq{display:flex;gap:14px;align-items:center;flex-wrap:wrap;}
  .ascara{width:46px;height:46px;border-radius:14px;background:var(--gold-soft);border:1px solid rgba(var(--gold-rgb),0.35);display:flex;align-items:center;justify-content:center;font-size:23px;flex:none;}
  .astop.prendido .ascara{background:rgba(127,196,143,0.14);border-color:rgba(127,196,143,0.5);}
  .asq .q{flex:1;min-width:200px;}
  .asq .q b{display:block;font-size:17px;}
  .asq .q span{display:block;margin-top:2px;font-size:13px;color:var(--ink2);line-height:1.5;}
  .asbarra{height:8px;border-radius:4px;background:rgba(255,255,255,0.07);overflow:hidden;margin-top:14px;}
  .asbarra i{display:block;height:100%;background:var(--gold);border-radius:4px;}
  .asnums{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px;}
  .asnums>div{background:rgba(255,255,255,0.03);border:1px solid var(--line);border-radius:10px;padding:10px 12px;}
  .asnums .k{font-size:11.5px;color:var(--muted);line-height:1.35;}
  .asnums .v{font-size:18px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;}
  .asalerta{border:1px solid rgba(224,122,122,0.5);background:rgba(224,122,122,0.09);border-radius:12px;padding:12px 14px;font-size:13.5px;line-height:1.5;color:var(--ink);}
  .paso{border:1px solid var(--line);border-radius:14px;background:linear-gradient(180deg,var(--card),var(--card2));}
  .paso.abierto{border-color:rgba(var(--gold-rgb),0.45);}
  .paso-h{display:flex;gap:12px;align-items:center;width:100%;padding:14px 16px;background:none;border:0;color:var(--ink);font-family:'Archivo',sans-serif;text-align:left;cursor:pointer;border-radius:14px;}
  .paso-h:focus-visible{outline:2px solid var(--gold);outline-offset:-2px;}
  .paso-h .n{width:30px;height:30px;border-radius:50%;border:1px solid rgba(var(--gold-rgb),0.45);color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex:none;}
  .paso.hecho .paso-h .n{background:#7fc48f;border-color:#7fc48f;color:#0b0b0c;}
  .paso-h .q{flex:1;min-width:0;}
  .paso-h .q b{display:block;font-size:15px;}
  .paso-h .q span{display:block;font-size:12.5px;color:var(--muted);margin-top:1px;line-height:1.4;}
  .paso-h .fl{color:var(--muted);font-size:20px;transition:transform 0.15s;}
  .paso.abierto .paso-h .fl{transform:rotate(90deg);}
  .paso-c{padding:0 16px 18px;}
  .paso-c p,.asnota{margin:0 0 12px;font-size:13.5px;color:var(--ink2);line-height:1.55;}
  .paso-c a,.asnota a{color:var(--gold);}
  .asnota{font-size:12.5px;color:var(--muted);}
  .asnota b{color:var(--ink2);}
  .asl{display:block;font-weight:700;font-size:14px;margin:18px 0 6px;color:var(--ink);}
  .asl small{display:block;font-weight:400;font-size:12.5px;color:var(--muted);margin-top:2px;line-height:1.45;}
  .paso-c .asl:first-child{margin-top:0;}
  .asin,.paso-c textarea,.paso-c select,.asform textarea,.sheet .asin{width:100%;padding:11px 13px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:#0d0d10;color:var(--ink);font-family:'Archivo',sans-serif;font-size:14px;line-height:1.5;outline:none;}
  .paso-c textarea,.asform textarea{resize:vertical;min-height:74px;display:block;}
  .paso-c select{width:auto;max-width:100%;padding:9px 11px;}
  .asin:focus,.paso-c textarea:focus,.paso-c select:focus,.asform textarea:focus{border-color:rgba(var(--gold-rgb),0.6);}
  .asin.corto{width:96px;}
  .as2{display:grid;grid-template-columns:1fr 1fr;gap:0 14px;margin-top:18px;}
  .as2:first-child{margin-top:0;}
  .ocards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin:6px 0 4px;}
  .ocard{position:relative;display:block;border:1px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;font-size:12.5px;color:var(--ink2);line-height:1.45;}
  .ocard:hover{border-color:rgba(var(--gold-rgb),0.4);}
  .ocard input{position:absolute;opacity:0;pointer-events:none;}
  .ocard b{display:block;color:var(--ink);font-size:14px;margin-bottom:2px;}
  .ocard.on{border-color:var(--gold);background:var(--gold-soft);}
  .ocard:focus-within{box-shadow:0 0 0 2px rgba(var(--gold-rgb),0.5);}
  .asacc{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:18px;}
  .asacc .mail-msg{margin:0;flex:1;min-width:160px;}
  .mail-msg.err{color:#f0a3a3;}
  .asfila{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:13.5px;color:var(--ink2);}
  .astoque{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:8px 0;font-size:13px;color:var(--ink2);line-height:1.5;}
  .astoque b{color:var(--ink);}
  .astoque select{display:block;width:100%;margin-top:8px;}
  .astoque .pv{margin-top:6px;font-size:12.5px;color:var(--muted);white-space:pre-wrap;}
  .aspreg{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:8px 0;}
  .aspreg b{display:block;font-size:14px;line-height:1.4;}
  .aspreg .d{font-size:12px;color:var(--muted);margin:2px 0 8px;}
  .asqa{border-bottom:1px solid rgba(255,255,255,0.06);padding:10px 0;}
  .asqa .asin{margin-bottom:6px;}
  .assim{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:radial-gradient(circle at 50% 0%,rgba(var(--gold-rgb),0.05),transparent 60%);}
  .assim .caja{height:340px;overflow-y:auto;padding:14px;display:flex;flex-direction:column;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.18) transparent;}
  .assim .msg{max-width:82%;}
  .assim .msg.user{align-self:flex-end;background:rgba(var(--gold-rgb),0.13);border:1px solid rgba(var(--gold-rgb),0.2);color:var(--ink);}
  .assim .msg.assistant{align-self:flex-start;margin-left:0;background:rgba(255,255,255,0.06);border-color:transparent;}
  .assim form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line);align-items:flex-end;}
  .assim form textarea{flex:1;min-height:42px;max-height:120px;resize:none;}
  .aschips{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 0;}
  .aschips button{padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--ink2);font-family:'Archivo',sans-serif;font-size:12px;cursor:pointer;}
  .aschips button:hover{border-color:rgba(var(--gold-rgb),0.5);color:var(--ink);}
  /* la franja del asistente dentro de un chat */
  .asbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 14px;border-bottom:1px solid var(--line);font-size:12.5px;color:var(--ink2);line-height:1.45;background:rgba(255,255,255,0.02);}
  .asbar.alerta{background:rgba(224,122,122,0.09);color:var(--ink);}
  .asbar .tx{flex:1;min-width:180px;}
  .asbar .tx small{display:block;color:var(--muted);font-size:11.5px;margin-top:1px;}
  .conv .cmp{flex:none;font-size:12px;}
`;

export const ASIS_CSS_MOVIL = String.raw`
    .asnums{grid-template-columns:1fr 1fr;}
    .as2{grid-template-columns:1fr;gap:18px;}
    .paso-c{padding:0 12px 16px;}
    .paso-h{padding:13px 12px;}
    .asin,.paso-c textarea,.paso-c select,.asform textarea{font-size:16px;}
    .assim .caja{height:300px;}
    .asbar{padding:7px 10px;}
    .asbar .tx{min-width:100%;}
    .asbar .tx small{display:none;}
    .nav button{padding:6px 2px;font-size:9.5px;}
    .side .sfoot .btn{padding:8px 8px;}
`;

export const ASIS_HTML = String.raw`
  <!-- ASISTENTE (v1.5): responde tus WhatsApp por ti -->
  <section class="tab" id="tab-asistente" hidden>
    <div class="head">
      <div><h2>Tu asistente</h2><p>Responde tus WhatsApp por ti, con lo que tú le enseñes, y te avisa cuando te necesita. Lo montas en 7 pasos y lo apagas cuando quieras.</p></div>
    </div>
    <div class="aswrap">
      <div id="asTop"></div>
      <div id="asPreg"></div>
      <div id="asPasos" style="display:grid;gap:10px;"></div>
    </div>
  </section>
`;

export const ASIS_JS = String.raw`
  /* ---------- ASISTENTE (v1.5): responde tus WhatsApp por ti ---------- */
  var AS = null, asPaso = 0, asSucio = false, asCharla = [], asResumen = '', asPl = null, asTraerQas = null;
  var AS_PASOS = [
    { k: 'whatsapp', t: 'Conecta tu WhatsApp' },
    { k: 'ia', t: 'Dale inteligencia' },
    { k: 'perfil', t: 'Preséntalo' },
    { k: 'memoria', t: 'Llénale la memoria' },
    { k: 'ritmo', t: '¿A quién le escribe y cada cuánto?' },
    { k: 'prueba', t: 'Pruébalo' },
    { k: 'encendido', t: 'Enciéndelo' }
  ];
  function asNombre(){ return (AS && AS.perfil.nombre) || 'Tu asistente'; }
  function usd(n){ n = Number(n || 0); return n > 0 && n < 0.01 ? 'menos de US$0,01' : 'US$' + n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function cuanto(min){
    if(min < 60) return min + ' minutos';
    if(min < 1440){ var h = Math.round(min / 6) / 10; return h === 1 ? '1 hora' : num(h) + ' horas'; }
    var d = Math.round(min / 144) / 10; return d === 1 ? '1 día' : num(d) + ' días';
  }
  /* «a los 30 minutos», «a la hora», «a las 3 horas», «al día», «a los 3 días» */
  function aLos(min){ var t = cuanto(min); return t === '1 hora' ? 'a la hora' : t === '1 día' ? 'al día' : (t.indexOf('hora') > 0 ? 'a las ' : 'a los ') + t; }
  function horaCorta(h){ return h === 0 || h === 24 ? '12 de la noche' : h === 12 ? '12 del día' : h < 12 ? h + ' a. m.' : (h - 12) + ' p. m.'; }
  function asMsg(c, txt, mal){ var m = c.querySelector('.mail-msg[data-msg]'); if(m){ m.className = 'mail-msg' + (mal ? ' err' : ''); m.textContent = txt || ''; } }
  var SIN_RED = 'No pude conectar. Revisa tu internet y vuelve a intentar.';

  function cargarAsistente(){
    if(!AS) $('asPasos').innerHTML = '<div class="empty">Cargando…</div>';
    return api('/torre/api/asistente').then(function(d){ if(d.ok) asPintar(d); }).catch(function(){ if(!AS) $('asPasos').innerHTML = '<div class="empty">No pude cargar tu asistente. Revisa tu internet.</div>'; });
  }
  /* Llega el estado: se repinta todo, menos el paso que estás escribiendo. */
  function asPintar(d){
    var primera = !AS;
    AS = d;
    if(primera){
      $('asPasos').innerHTML = AS_PASOS.map(function(p, i){
        return '<div class="paso" data-paso="' + (i + 1) + '"><button class="paso-h" type="button" aria-expanded="false"><span class="n"></span><span class="q"><b>' + esc(p.t) + '</b><span class="s"></span></span><span class="fl">›</span></button><div class="paso-c" hidden></div></div>';
      }).join('');
    }
    asTop(); asPreguntas(); asCabezas();
    if(primera) asAbrir(asFalta());
    else if(asPaso && !asSinGuardar()) asCuerpo(asPaso);
    else if(asPaso === 4 && asTraerQas) asTraerQas();
  }
  /* ¿Hay algo escrito en el paso abierto que todavía no se guarda? */
  function asSinGuardar(){
    if(!asPaso) return false;
    if(asSucio) return true;
    var l = asEl(asPaso).querySelectorAll('.aspreg textarea');
    for(var i = 0; i < l.length; i++) if(l[i].value.trim()) return true;
    return false;
  }
  function asFalta(){ for(var i = 0; i < AS_PASOS.length; i++) if(!AS.pasos[AS_PASOS[i].k]) return i + 1; return 0; }
  function asEl(n){ return $('asPasos').querySelector('[data-paso="' + n + '"]'); }
  function asCabezas(){
    AS_PASOS.forEach(function(p, i){
      var el = asEl(i + 1), listo = !!AS.pasos[p.k], s = '';
      el.classList.toggle('hecho', listo);
      el.querySelector('.n').textContent = listo ? '✓' : String(i + 1);
      el.querySelector('.q b').textContent = (listo ? (i + 1) + '. ' : '') + p.t;
      if(p.k === 'whatsapp') s = listo ? 'Conectado: ' + AS.whatsapp.numero : 'Para que tus mensajes lleguen aquí';
      if(p.k === 'ia'){ var m = AS.modelos.filter(function(x){ return x.id === AS.modelo; })[0]; s = listo ? m.nombre + ' · gasta máximo ' + usd(AS.tope) + ' al día' : 'Con tu propia cuenta de Claude'; }
      if(p.k === 'perfil') s = listo ? AS.perfil.nombre + ', de ' + AS.perfil.negocio : 'Su nombre y qué debe lograr';
      if(p.k === 'memoria') s = listo ? num(AS.memoria.letras) + ' letras guardadas' : 'Lo que debe saber de tu negocio';
      if(p.k === 'ritmo') s = listo ? (AS.ritmo.quien === 'todos' ? 'Le responde a todos' : 'Le responde a los que elegiste') + ' · ' + (AS.ritmo.pasos.length ? (AS.ritmo.pasos.length === 1 ? '1 mensaje' : AS.ritmo.pasos.length + ' mensajes') + ' si no contestan' : 'no vuelve a escribir') : 'Tú decides';
      if(p.k === 'prueba') s = listo ? 'Ya lo probaste. Puedes volver cuando quieras' : 'Habla con él antes que tus clientes';
      if(p.k === 'encendido') s = listo ? 'Está atendiendo' : 'Cuando los otros pasos estén listos';
      el.querySelector('.s').textContent = s;
    });
  }
  function asAbrir(n, perder){
    if(asSinGuardar() && !perder){
      var de = asPaso;
      hoja('<h3>No has guardado este paso</h3><p>Si sales ahora, se pierde lo que cambiaste en «' + esc(AS_PASOS[de - 1].t) + '».</p><div class="row"><button class="btn ghost" type="button" id="asSalir">Salir sin guardar</button><button class="btn" type="button" id="asQuedar">Volver y guardar</button></div>', function(s){
        s.querySelector('#asQuedar').addEventListener('click', cerrarHoja);
        s.querySelector('#asSalir').addEventListener('click', function(){ cerrarHoja(); asAbrir(n, true); });
      });
      return;
    }
    asPaso = asPaso === n ? 0 : n; asSucio = false;
    for(var i = 1; i <= AS_PASOS.length; i++){
      var el = asEl(i), si = i === asPaso;
      el.classList.toggle('abierto', si);
      el.querySelector('.paso-h').setAttribute('aria-expanded', si ? 'true' : 'false');
      el.querySelector('.paso-c').hidden = !si;
      if(!si) el.querySelector('.paso-c').innerHTML = '';
    }
    if(asPaso) asCuerpo(asPaso);
  }
  function asCuerpo(n){ var c = asEl(n).querySelector('.paso-c'); AS_CUERPO[AS_PASOS[n - 1].k](c); }
  /* Después de guardar: pasa al siguiente paso que falte. */
  function asListo(r, n){
    asSucio = false; asPintar(r);
    if(r.mensaje) aviso(r.mensaje);
    if(asPaso !== n) return;
    var f = asFalta();
    if(f && f !== n){ asAbrir(f); asEl(f).scrollIntoView({ behavior: 'smooth', block: 'start' }); } else asCuerpo(n);
  }
  function asGuardar(c, n, parte, datos, b){
    var txt = b.textContent; b.disabled = true; b.textContent = 'Guardando…'; asMsg(c, '');
    post('/torre/api/asistente/guardar', { parte: parte, datos: datos }).then(function(r){
      b.disabled = false; b.textContent = txt;
      if(!r.ok){ asMsg(c, r.mensaje || 'No se pudo guardar.', true); return; }
      asListo(r, n);
    }).catch(function(){ b.disabled = false; b.textContent = txt; asMsg(c, SIN_RED, true); });
  }
  $('asPasos').addEventListener('click', function(e){
    var h = e.target.closest('.paso-h'); if(!h) return;
    asAbrir(Number(h.parentNode.getAttribute('data-paso')));
  });
  $('asPasos').addEventListener('input', function(e){ if(!e.target.closest('.assim') && !e.target.closest('.aspreg') && !e.target.closest('[data-paso="1"]')) asSucio = true; });
  window.addEventListener('beforeunload', function(e){ if(asSinGuardar()){ e.preventDefault(); e.returnValue = ''; } });
  $('asPasos').addEventListener('change', function(e){
    var r = e.target.closest('.ocard input'); if(!r) return;
    var l = $('asPasos').querySelectorAll('input[name="' + r.name + '"]');
    for(var i = 0; i < l.length; i++) l[i].parentNode.classList.toggle('on', l[i].checked);
  });
  function ocards(nombre, valor, lista){
    return '<div class="ocards">' + lista.map(function(x){
      return '<label class="ocard' + (x.v === valor ? ' on' : '') + '"><input type="radio" name="' + nombre + '" value="' + esc(x.v) + '"' + (x.v === valor ? ' checked' : '') + '><b>' + esc(x.t) + '</b>' + esc(x.d || '') + '</label>';
    }).join('') + '</div>';
  }
  function elegido(c, nombre){ var r = c.querySelector('input[name="' + nombre + '"]:checked'); return r ? r.value : ''; }

  /* ---- arriba: cómo va ---- */
  function asTop(){
    var t = $('asTop'), n = asNombre(), h = '', u = AS.uso.hoy || {}, m = AS.uso.mes || {}, falta = asFalta();
    if(AS.error && AS.encendido) h += '<div class="asalerta" style="margin-bottom:12px;">⚠️ ' + esc(AS.error.mensaje) + '</div>';
    if(AS.reloj_parado) h += '<div class="asalerta" style="margin-bottom:12px;">⚠️ El reloj de ' + esc(n) + ' no está corriendo. Responde lo que llega en el momento, pero no escucha notas de voz largas, no responde lo que dejó para después y no vuelve a escribirle a quien no contesta. Casi siempre es porque tu cuenta de Cloudflare ya usa 5 relojes (el máximo gratis) o falta actualizar el CRM.</div>';
    if(AS.encendido){
      h += '<div class="card astop prendido"><div class="asq"><span class="ascara">🤖</span><div class="q"><b>' + esc(n) + ' está atendiendo</b><span>' +
        (AS.avisar ? '🔔 Te necesita en ' + (AS.avisar === 1 ? '1 chat' : AS.avisar + ' chats') + '. ' : '') + (AS.programados ? (AS.programados === 1 ? '1 mensaje programado.' : AS.programados + ' mensajes programados.') : '') +
        '</span></div>' + (AS.avisar ? '<button class="btn mini" type="button" data-as="sin">Ver esos chats</button>' : '') + '<button class="btn ghost mini" type="button" data-as="apagar">Pausar</button></div>' +
        '<div class="asnums"><div><div class="k">Respuestas hoy</div><div class="v">' + num(u.respuestas) + '</div></div><div><div class="k">Escribió por su cuenta hoy</div><div class="v">' + num((u.seguimientos || 0) + (u.primeros || 0)) + '</div></div>' +
        '<div><div class="k">Gasto de IA hoy</div><div class="v">' + usd(u.usd) + '</div></div><div><div class="k">Gasto de IA este mes</div><div class="v">' + usd(m.usd) + '</div></div></div></div>';
    } else {
      var hechos = AS_PASOS.filter(function(p){ return AS.pasos[p.k]; }).length;
      h += '<div class="card astop"><div class="asq"><span class="ascara">🤖</span><div class="q"><b>' + esc(falta !== 7 ? n + ' todavía no atiende' : AS.desde ? n + ' está en pausa' : 'Solo falta encender a ' + n) + '</b><span>' +
        (falta === 7 ? (AS.desde ? 'No responde ni escribe. Se enciende en el paso 7.' : 'Es el paso 7.') : 'Llevas ' + hechos + ' de 7 pasos. Sigue el ' + falta + ': ' + esc(AS_PASOS[falta - 1].t) + (/[?]$/.test(AS_PASOS[falta - 1].t) ? '' : '.')) + '</span></div></div>' +
        '<div class="asbarra"><i style="width:' + Math.round(hechos * 100 / 7) + '%"></i></div></div>';
    }
    t.innerHTML = h;
  }
  $('asTop').addEventListener('click', function(e){
    var b = e.target.closest('[data-as]'); if(!b) return;
    if(b.getAttribute('data-as') === 'sin'){ chatFiltro = 'sin_responder'; var bs = $('chatFiltro').querySelectorAll('button'); for(var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-f') === 'sin_responder'); cerrarHilo(); irA('chats'); return; }
    asApagar(b);
  });
  function asApagar(b){
    b.disabled = true;
    post('/torre/api/asistente/encender', { activo: false }).then(function(r){ b.disabled = false; if(!r.ok){ aviso(r.mensaje || 'No se pudo.'); return; } if(asPaso === 7) asSucio = false; asPintar(r); if(r.mensaje) aviso(r.mensaje); }).catch(function(){ b.disabled = false; aviso(SIN_RED); });
  }

  /* ---- lo que no supo responder ---- */
  function pregHtml(p){
    return '<div class="aspreg asform" data-preg="' + p.id + '"><b>' + esc(p.pregunta) + '</b><div class="d">' + (p.origen === 'chat' ? (p.name ? 'Se lo preguntó ' + esc(p.name) + ' ' : '') + esc(rel(p.created_at)) : 'Para completar su memoria') + '</div>' +
      '<textarea rows="2" maxlength="3000" placeholder="Escribe qué debe responder"></textarea><div class="asacc" style="margin-top:8px;"><button class="btn mini" type="button" data-p="si">Enseñarle</button><button class="btn ghost mini" type="button" data-p="no">No hace falta</button>' +
      (p.lead_id ? '<button class="btn ghost mini" type="button" data-p="chat" data-lead="' + p.lead_id + '">Ver el chat</button>' : '') + '<span class="mail-msg" data-msg="1"></span></div></div>';
  }
  function asPreguntas(){
    var l = AS.preguntas.filter(function(p){ return p.origen === 'chat'; }), z = $('asPreg');
    /* Si estás escribiendo una respuesta, no se borra. */
    var en = document.activeElement, va = {}, ps = z.querySelectorAll('[data-preg]'), i;
    if(en && en.tagName === 'TEXTAREA' && z.contains(en) && en.value) return;
    for(i = 0; i < ps.length; i++) va[ps[i].getAttribute('data-preg')] = ps[i].querySelector('textarea').value;
    z.innerHTML = l.length ? '<div class="card"><h3 style="margin:0 0 4px;font-size:16px;">Preguntas que ' + esc(asNombre()) + ' no supo · ' + l.length + '</h3><p class="asnota">Respóndelas una vez y queda en su memoria para siempre.</p>' + l.map(pregHtml).join('') + '</div>' : '';
    ps = z.querySelectorAll('[data-preg]');
    for(i = 0; i < ps.length; i++) ps[i].querySelector('textarea').value = va[ps[i].getAttribute('data-preg')] || '';
  }
  function clicPregunta(e){
    var b = e.target.closest('[data-p]'); if(!b) return;
    var que = b.getAttribute('data-p'), el = b.closest('[data-preg]'), id = el.getAttribute('data-preg');
    if(que === 'chat'){ irAlChat(Number(b.getAttribute('data-lead'))); return; }
    var t = el.querySelector('textarea').value.trim();
    if(que === 'si' && !t){ asMsg(el, 'Escribe la respuesta.', true); return; }
    b.disabled = true;
    post('/torre/api/asistente/pregunta/' + id, que === 'si' ? { respuesta: t } : { descartar: true }).then(function(r){
      b.disabled = false;
      if(!r.ok){ asMsg(el, r.mensaje || 'No se pudo.', true); return; }
      el.parentNode.removeChild(el); aviso(r.mensaje); asPintar(r);
    }).catch(function(){ b.disabled = false; asMsg(el, SIN_RED, true); });
  }
  $('asPreg').addEventListener('click', clicPregunta);

  /* ============ los 7 pasos ============ */
  var AS_CUERPO = {};

  /* ---- 1. WhatsApp ---- */
  AS_CUERPO.whatsapp = function(c){
    if(AS.whatsapp.conectado && AS.whatsapp.llave){
      c.innerHTML = '<p>Tu WhatsApp <b>' + esc(AS.whatsapp.numero) + '</b> está conectado. Lo que te escriben aparece en la pestaña Chats.</p><button class="btn ghost mini" type="button">Ver mis chats</button>';
      c.querySelector('button').addEventListener('click', function(){ irA('chats'); });
      return;
    }
    c.innerHTML = '<p>Con tu mismo número. Tu celular sigue funcionando igual. Se hace una sola vez.</p><div></div>';
    guiaWhatsApp(c.lastChild, function(){ cargarAsistente().then(function(){ var f = asFalta(); if(f && f !== asPaso) asAbrir(f); }); });
  };

  /* ---- 2. inteligencia ---- */
  var IA_PASOS = '<ol class="wpasos">' +
    '<li><b>Crea tu cuenta en Claude para desarrolladores:</b> <a target="_blank" rel="noopener" href="https://platform.claude.com">platform.claude.com ↗</a>. Es distinta de la suscripción de Claude: aquí pagas solo lo que tu asistente use.</li>' +
    '<li><b>Cárgale saldo.</b> Allá: Settings → Billing → comprar créditos. Con 5 o 10 dólares alcanza para empezar.</li>' +
    '<li><b>Crea tu llave.</b> Allá: Settings → API keys → Create key. Cópiala: solo se muestra una vez.</li>' +
    '<li><b>Guárdala en Cloudflare.</b> Entra a dash.cloudflare.com → Workers y Pages → tu CRM → Settings (Configuración) → Variables and Secrets (Variables y secretos) → Add (Agregar). Tipo <b>Secret</b>, nombre <code>ANTHROPIC_API_KEY</code>, valor tu llave. Toca Deploy. No se la mandes a nadie ni la subas a GitHub.</li></ol>';
  AS_CUERPO.ia = function(c){
    var lista = AS.llave_ia && AS.listo.ia;
    c.innerHTML = '<p>Tu asistente piensa con Claude, la IA de Anthropic. La conectas con tu propia cuenta y tu propia llave.</p>' + (lista ? '' : IA_PASOS + '<div class="asacc" style="margin:0 0 6px;"><button class="btn" type="button" id="asLlave">Ya la guardé, probar</button><span class="mail-msg" data-msg="1"></span></div>') +
      '<span class="asl">¿Qué tan inteligente lo quieres?<small>Precio aproximado de 100 respuestas, según el tamaño de tu memoria. Se descuenta de tu saldo en Claude; no es una mensualidad.</small></span>' +
      ocards('asModelo', AS.modelo, AS.modelos.map(function(m){ return { v: m.id, t: m.nombre, d: m.nota + ' Unos ' + usd(m.por100) + ' por cada 100 respuestas.' }; })) +
      '<label class="asl" for="asTope">¿Cuánto puede gastar por día, como máximo?<small>Si llega ahí, deja de responder hasta el otro día y te avisa.</small></label><div class="asfila">US$ <input class="asin corto" id="asTope" type="number" min="0.5" max="200" step="0.5" value="' + esc(AS.tope) + '"></div>' +
      '<div class="asacc"><button class="btn" type="button" id="asModeloB">Guardar</button>' + (lista ? '<button class="btn ghost" type="button" id="asLlave">Probar la llave otra vez</button><span class="mail-msg" data-msg="1"></span>' : '') + '</div>';
    var modelo = function(){ return { modelo: elegido(c, 'asModelo'), tope: Number(c.querySelector('#asTope').value) }; };
    c.querySelector('#asModeloB').addEventListener('click', function(){ asGuardar(c, 2, 'modelo', modelo(), this); });
    c.querySelector('#asLlave').addEventListener('click', function(){
      var b = this, txt = b.textContent; b.disabled = true; b.textContent = 'Probando…'; asMsg(c, '');
      (asSucio ? post('/torre/api/asistente/guardar', { parte: 'modelo', datos: modelo() }) : Promise.resolve({ ok: true })).then(function(g){ return g.ok ? post('/torre/api/asistente/llave') : g; }).then(function(r){
        b.disabled = false; b.textContent = txt;
        if(!r.ok){ asMsg(c, r.mensaje || 'No funcionó.', true); return; }
        aviso(r.mensaje); asSucio = false;
        cargarAsistente().then(function(){ asMsg(c, r.mensaje); });
      }).catch(function(){ b.disabled = false; b.textContent = txt; asMsg(c, SIN_RED, true); });
    });
  };

  /* ---- 3. presentación ---- */
  var LINK_TXT = { agendar: 'Link de tu agenda (Cal.com, Calendly…)', vender: 'Link de pago', datos: 'Un link que pueda compartir (opcional)', resolver: 'Un link que pueda compartir (opcional)' };
  AS_CUERPO.perfil = function(c){
    var p = AS.perfil;
    c.innerHTML = '<div class="as2"><div><label class="asl" for="asNom">¿Cómo se llama tu asistente?</label><input class="asin" id="asNom" maxlength="40" placeholder="Ej: Sofía" value="' + esc(p.nombre) + '"></div>' +
      '<div><label class="asl" for="asNeg">¿Cómo se llama tu negocio?</label><input class="asin" id="asNeg" maxlength="80" value="' + esc(p.negocio) + '"></div></div>' +
      '<label class="asl" for="asDue">¿Cómo te llamas tú?<small>Es a quien le pasa los chats. También puede ser «el equipo».</small></label><input class="asin" id="asDue" maxlength="60" value="' + esc(p.dueno) + '">' +
      '<span class="asl">¿Qué debe lograr?</span>' + ocards('asObj', p.objetivo, [
        { v: 'agendar', t: 'Que agenden', d: 'Una cita o una llamada, con el link de tu agenda.' }, { v: 'vender', t: 'Que compren', d: 'Con tu link de pago.' },
        { v: 'datos', t: 'Que me dejen todo listo', d: 'Pregunta qué necesitan y me avisa para que yo cierre.' }, { v: 'resolver', t: 'Resolver dudas', d: 'Responde preguntas, sin vender.' }]) +
      '<label class="asl" for="asLink" id="asLinkT">' + esc(LINK_TXT[p.objetivo]) + '</label><input class="asin" id="asLink" type="url" maxlength="400" placeholder="https://" value="' + esc(p.link) + '">' +
      '<label class="asl" for="asMeta">¿Algo más que deba tener en cuenta? (opcional)<small>Ej: antes de mandar el link, pregunta en qué ciudad está.</small></label><textarea id="asMeta" maxlength="1500">' + esc(p.meta) + '</textarea>' +
      '<div class="as2"><div><label class="asl" for="asTrato">¿Cómo trata a la gente?</label><select id="asTrato"><option value="tu">De tú</option><option value="usted">De usted</option><option value="vos">De vos</option></select></div>' +
      '<div><span class="asl">¿Usa emojis?</span><label class="wopt" style="margin:0;"><input type="checkbox" id="asEmo"' + (p.emojis ? ' checked' : '') + '><span>Sí, uno que otro.</span></label></div></div>' +
      '<p class="asnota" style="margin-top:14px;">En su primer mensaje dice su nombre y que es asistente virtual. WhatsApp pide ser claros con eso, y si preguntan, dice la verdad.</p>' +
      '<div class="asacc"><button class="btn" type="button" id="asPerB">Guardar</button><span class="mail-msg" data-msg="1"></span></div>';
    c.querySelector('#asTrato').value = p.trato;
    c.addEventListener('change', function(e){ if(e.target.name === 'asObj'){ var l = c.querySelector('#asLinkT'); if(l) l.textContent = LINK_TXT[e.target.value]; } });
    c.querySelector('#asPerB').addEventListener('click', function(){
      var v = function(id){ return c.querySelector(id).value.trim(); };
      asGuardar(c, 3, 'perfil', { nombre: v('#asNom'), negocio: v('#asNeg'), dueno: v('#asDue'), objetivo: elegido(c, 'asObj'), link: v('#asLink'), meta: v('#asMeta'), trato: v('#asTrato'), emojis: c.querySelector('#asEmo').checked }, this);
    });
  };

  /* ---- 4. memoria ---- */
  AS_CUERPO.memoria = function(c){
    var M = AS.memoria;
    c.innerHTML = '<p>Tu asistente <b>solo sabe lo que escribas aquí</b>. Si le preguntan algo que no está, no lo inventa: dice que lo confirma contigo y te avisa.</p>' +
      '<ol class="wpasos"><li><b>Pega lo que ya tienes</b> en el primer cuadro y toca «Ordenar con IA». Ella lo reparte en las preguntas.</li>' +
      '<li><b>Revisa y corrige</b> cada respuesta: precios, horarios y links. Toca «Guardar memoria».</li>' +
      '<li><b>Toca «¿Qué le falta?»</b> al final. Te dice qué preguntaría un cliente y todavía no sabe. Lo respondes ahí mismo.</li></ol>' +
      '<span class="asl">La forma rápida: pega todo lo que tengas<small>El texto de tu página, tu catálogo, las respuestas que ya usas en WhatsApp. No tiene que estar en orden.</small></span>' +
      '<textarea id="asPega" rows="4" placeholder="Pega aquí…"></textarea><div class="asacc" style="margin-top:8px;"><button class="btn" type="button" id="asOrd">Ordenar con IA</button><label class="btn ghost" style="cursor:pointer;">Subir un archivo .txt<input type="file" id="asFile" accept=".txt,.md,.csv,text/plain" hidden></label><span class="mail-msg" id="asOrdM"></span></div>' +
      '<p class="asnota" style="margin-top:8px;">¿Lo tienes en Word o PDF? Ábrelo, selecciona todo, cópialo y pégalo aquí.</p>' +
      '<span class="asl" style="margin-top:22px;">Tu memoria, pregunta por pregunta<small>No tienes que llenarlas todas. Escribe como le explicarías el negocio a un empleado nuevo.</small></span>' +
      AS.campos.map(function(f){ return '<label class="asl" for="mem-' + f.id + '">' + esc(f.pregunta) + '</label><textarea id="mem-' + f.id + '" data-mem="' + f.id + '" rows="3" placeholder="' + esc(f.ejemplo) + '">' + esc(M.campos[f.id] || '') + '</textarea>'; }).join('') +
      '<div id="asQas"></div><div class="asacc"><button class="btn" type="button" id="asMemB">Guardar memoria</button><button class="btn ghost" type="button" id="asRev">¿Qué le falta?</button><span class="mail-msg" data-msg="1"></span></div>' +
      '<div class="asbarra"><i id="asMemBar"></i></div><p class="asnota" id="asMemN" style="margin:6px 0 0;"></p><div id="asRevL" class="asform" style="margin-top:20px;"></div>';
    var tas = c.querySelectorAll('textarea[data-mem]'), qas = M.qa.map(function(x){ return { p: x.p, r: x.r }; });
    var crecer = function(t){ t.style.height = 'auto'; t.style.height = Math.min(420, Math.max(74, t.scrollHeight + 2)) + 'px'; };
    var leerQas = function(){ var f = c.querySelectorAll('.asqa'); qas = []; for(var i = 0; i < f.length; i++) qas.push({ p: f[i].querySelector('input').value.trim(), r: f[i].querySelector('textarea').value.trim() }); };
    var contar = function(){
      var n = 0; for(var i = 0; i < tas.length; i++) n += tas[i].value.trim().length;
      qas.forEach(function(x){ n += x.p.length + x.r.length; });
      c.querySelector('#asMemBar').style.width = Math.min(100, n < M.min ? n * 12 / M.min : 12 + (n - M.min) * 88 / (M.max - M.min)) + '%';
      c.querySelector('#asMemN').textContent = n < M.min ? 'Van ' + num(n) + ' letras. Cuéntale un poco más: mínimo ' + M.min + '.' : 'Van ' + num(n) + ' letras de ' + num(M.max) + '. Entre más completa, menos veces te pregunta.';
    };
    var pintarQas = function(){
      c.querySelector('#asQas').innerHTML = qas.length ? '<span class="asl">Lo que le has enseñado después</span>' + qas.map(function(x, i){ return '<div class="asqa"><input class="asin" maxlength="400" aria-label="Pregunta" value="' + esc(x.p) + '"><textarea rows="2" maxlength="3000" aria-label="Respuesta">' + esc(x.r) + '</textarea><button class="mini" type="button" data-qa="' + i + '" style="margin-top:6px;">Quitar</button></div>'; }).join('') : '';
    };
    var ya = {}; M.qa.forEach(function(x){ ya['p ' + x.p] = x.r; });
    asTraerQas = function(){
      leerQas();
      AS.memoria.qa.forEach(function(x){
        if(ya['p ' + x.p] === x.r) return;
        ya['p ' + x.p] = x.r;
        var v = qas.filter(function(y){ return y.p === x.p; })[0];
        if(v) v.r = x.r; else qas.push({ p: x.p, r: x.r });
      });
      pintarQas(); contar();
    };
    pintarQas(); contar();
    for(var i = 0; i < tas.length; i++) crecer(tas[i]);
    c.oninput = function(e){ if(e.target.hasAttribute('data-mem')) crecer(e.target); if(e.target.closest('.asqa')) leerQas(); contar(); };
    c.querySelector('#asQas').addEventListener('click', function(e){ var b = e.target.closest('[data-qa]'); if(!b) return; leerQas(); qas.splice(Number(b.getAttribute('data-qa')), 1); asSucio = true; pintarQas(); contar(); });
    var datos = function(){ var d = {}; for(var i = 0; i < tas.length; i++) d[tas[i].getAttribute('data-mem')] = tas[i].value.trim(); leerQas(); return { campos: d, qa: qas.filter(function(x){ return x.p && x.r; }) }; };
    c.querySelector('#asMemB').addEventListener('click', function(){ asGuardar(c, 4, 'memoria', datos(), this); });
    c.querySelector('#asFile').addEventListener('change', function(){
      var f = this.files && this.files[0]; if(!f) return;
      if(f.size > 400000){ var m = c.querySelector('#asOrdM'); m.className = 'mail-msg err'; m.textContent = 'Es muy pesado. Copia y pega solo lo importante.'; return; }
      var lector = new FileReader();
      lector.onload = function(){ var t = c.querySelector('#asPega'); t.value = (t.value ? t.value + SALTO + SALTO : '') + String(lector.result || ''); asSucio = true; };
      lector.readAsText(f); this.value = '';
    });
    c.querySelector('#asOrd').addEventListener('click', function(){
      var b = this, m = c.querySelector('#asOrdM'), t = c.querySelector('#asPega').value.trim();
      m.className = 'mail-msg';
      if(!t){ m.className = 'mail-msg err'; m.textContent = 'Pega algo primero.'; return; }
      b.disabled = true; b.textContent = 'Ordenando…'; m.textContent = 'Puede tardar uno o dos minutos. No cierres esta página.';
      post('/torre/api/asistente/ordenar', { texto: t }).then(function(r){
        b.disabled = false; b.textContent = 'Ordenar con IA';
        m.className = 'mail-msg' + (r.ok ? '' : ' err'); m.textContent = r.mensaje || '';
        if(!r.ok) return;
        for(var i = 0; i < tas.length; i++){ var x = r.campos[tas[i].getAttribute('data-mem')]; if(x){ var ya = tas[i].value.trim(); tas[i].value = ya ? ya + SALTO + x : x; crecer(tas[i]); } }
        c.querySelector('#asPega').value = ''; asSucio = true; contar();
      }).catch(function(){ b.disabled = false; b.textContent = 'Ordenar con IA'; m.className = 'mail-msg err'; m.textContent = SIN_RED; });
    });
    /* Lo que le podrían preguntar y todavía no sabe. */
    var lista = function(ps){ c.querySelector('#asRevL').innerHTML = ps.length ? '<span class="asl">Esto te podrían preguntar y todavía no lo sabe</span>' + ps.map(function(p){ return pregHtml({ id: p.id, pregunta: p.pregunta, origen: 'revision' }); }).join('') : ''; };
    lista(AS.preguntas.filter(function(p){ return p.origen === 'revision'; }));
    c.querySelector('#asRevL').addEventListener('click', clicPregunta);
    c.querySelector('#asRev').addEventListener('click', function(){
      var b = this; b.disabled = true; b.textContent = 'Revisando…'; asMsg(c, 'Primero guardo lo que tienes y luego la reviso. Puede tardar un minuto.');
      var fin = function(txt, mal){ b.disabled = false; b.textContent = '¿Qué le falta?'; asMsg(c, txt, mal); };
      post('/torre/api/asistente/guardar', { parte: 'memoria', datos: datos() }).then(function(g){
        if(!g.ok){ fin(g.mensaje || 'No se pudo guardar.', true); return; }
        AS = g; asCabezas(); asTop();
        return post('/torre/api/asistente/revisar').then(function(r){ if(r.ok){ asSucio = false; lista(r.preguntas || []); AS.preguntas = AS.preguntas.filter(function(p){ return p.origen === 'chat'; }).concat((r.preguntas || []).map(function(p){ return { id: p.id, pregunta: p.pregunta, origen: 'revision' }; })); } fin(r.mensaje || '', !r.ok); });
      }).catch(function(){ fin(SIN_RED, true); });
    });
  };

  /* ---- 5. a quién y cada cuánto ---- */
  var PAUSAS = [30, 60, 240, 720, 1440, 10080];
  AS_CUERPO.ritmo = function(c){
    var R = JSON.parse(JSON.stringify(AS.ritmo)), P = JSON.parse(JSON.stringify(AS.plantillas)), n = AS.perfil.nombre || 'tu asistente';
    var horas = function(desde, hasta, v){ var o = ''; for(var h = desde; h <= hasta; h++) o += '<option value="' + h + '"' + (h === v ? ' selected' : '') + '>' + horaCorta(h) + '</option>'; return o; };
    var pre = function(k){ return k === 'mio' ? R.pasos : AS.presets[k]; };
    var dice = function(ps){ return ps.length ? (ps.length === 1 ? '1 mensaje: ' : ps.length + ' mensajes: ') + ps.map(aLos).join(', ') + '.' : 'No le vuelve a escribir hasta que la persona responda.'; };
    var usables = function(){ return (asPl ? asPl.plantillas : []).filter(function(p){ return p.sirve; }); };
    var selPl = function(id, v){
      var l = usables(), hay = v && l.some(function(p){ return p.nombre === v.nombre && p.idioma === v.idioma; });
      if(v && !hay) l = [v].concat(l);
      return '<select data-pl="' + id + '"><option value="">' + (l.length ? 'Elige una plantilla…' : 'Todavía no tienes plantillas aprobadas') + '</option>' + l.map(function(p){ var si = v && p.nombre === v.nombre && p.idioma === v.idioma; return '<option value="' + esc(p.nombre + '|' + p.idioma) + '"' + (si ? ' selected' : '') + '>' + esc(p.texto.replace(/\s+/g, ' ').slice(0, 70)) + '</option>'; }).join('') + '</select>' + (v ? '<div class="pv">' + esc(v.texto) + '</div>' : '');
    };
    var buscarPl = function(v){ var x = v.split('|'); return usables().concat([P.primero].concat(P.seguir).filter(Boolean)).filter(function(p){ return p.nombre === x[0] && p.idioma === x[1]; })[0] || null; };
    /* Lo que hay en la pantalla pasa a R y P antes de volver a pintar o de guardar. */
    var leer = function(){
      var q = function(s){ return c.querySelector(s); };
      R.quien = elegido(c, 'asQuien') || R.quien; R.preset = elegido(c, 'asPre') || R.preset; R.responde = elegido(c, 'asResp') || R.responde;
      if(q('#asPal')) R.palabras = q('#asPal').value.split(/[,;]|\r?\n/).map(function(x){ return x.trim(); }).filter(Boolean);
      R.viejos = q('#asVie').checked; R.desde = Number(q('#asDes').value); R.hasta = Number(q('#asHas').value); R.domingo = q('#asDom').checked;
      R.primero = q('#asPri').checked; R.pausa = Number(q('#asPau').value);
      if(q('#asPriE')) R.primero_espera = Number(q('#asPriE').value) || 5;
      if(q('#asPer')) R.permiso = q('#asPer').checked;
      if(R.preset === 'mio'){
        var f = c.querySelectorAll('[data-mio]');
        if(f.length || c.querySelector('#asMas')) R.pasos = [];
        for(var i = 0; i < f.length; i++){ var num1 = Number(f[i].querySelector('input').value), u = Number(f[i].querySelector('select').value); if(num1 > 0) R.pasos.push(Math.round(num1 * u)); }
        R.pasos.sort(function(a, b){ return a - b; });
      } else R.pasos = AS.presets[R.preset].slice();
    };
    var listaPl = function(){
      if(!AS.whatsapp.conectado) return '<p class="asnota">Conecta tu WhatsApp (paso 1) para elegir plantillas.</p>';
      var rev = (asPl ? asPl.plantillas : []).filter(function(p){ return p.estado === 'PENDING' || (p.estado === 'REJECTED' && p.nombre.indexOf('crm_') === 0); });
      return (rev.length ? rev.map(function(p){ return '<div class="asnota" style="margin:4px 0;">' + (p.estado === 'PENDING' ? '⏳ ' : '⚠️ ') + esc(p.por_que) + ': ' + esc(p.texto.replace(/\s+/g, ' ').slice(0, 80)) + '</div>'; }).join('') : '') +
        '<div class="asacc" style="margin-top:6px;"><button class="btn ghost mini" type="button" data-crear="seguir">＋ Crear una plantilla</button><button class="btn ghost mini" type="button" id="asPlR">Actualizar lista</button></div>';
    };
    var pintar = function(){
      var ps = R.pasos, tarde = -1, hayTarde = ps.some(function(m){ return m >= 1440; });
      c.innerHTML = '<span class="asl">¿A quién le responde?</span>' + ocards('asQuien', R.quien, [
          { v: 'elegidos', t: 'A los que lleguen por…', d: 'Tu formulario, un anuncio, o que escriban ciertas palabras. Úsalo si con ese número también hablas con familia y amigos.' },
          { v: 'todos', t: 'A todos', d: 'Cualquiera que escriba. Úsalo si ese número es solo del negocio.' }]) +
        (!AS.whatsapp.conectado || AS.whatsapp.leads_nuevos ? '' : R.quien === 'todos'
          ? '<div class="asalerta" style="margin-top:8px;">⚠️ A quien te escriba por primera vez no le va a responder, porque al conectar tu WhatsApp elegiste no guardar a los nuevos. <button class="btn ghost mini" type="button" id="asNuevos" style="margin-top:6px;">Guardarlos y responderles</button></div>'
          : '<p class="asnota">De la gente nueva solo se guarda a quien llegue por un anuncio o con tus palabras. Los demás chats no entran a tu CRM.</p>') +
        (R.quien === 'elegidos' ? '<label class="asl" for="asPal">¿Con qué palabras también le responde?<small>Sepáralas con comas. Sirve para tus historias o publicaciones: «escríbeme la palabra GUITARRA».</small></label><input class="asin" id="asPal" maxlength="600" placeholder="Ej: guitarra, quiero información" value="' + esc(R.palabras.join(', ')) + '">' : '') +
        '<label class="wopt"><input type="checkbox" id="asVie"' + (R.viejos ? ' checked' : '') + '><span>También a personas con las que yo ya venía hablando.</span></label>' +
        '<span class="asl">¿Cuándo responde?</span>' + ocards('asResp', R.responde, [{ v: 'siempre', t: 'Siempre', d: 'A cualquier hora, en menos de un minuto.' }, { v: 'horario', t: 'Solo en mi horario', d: 'Lo que llegue después lo responde al abrir.' }]) +
        '<span class="asl" style="margin-top:24px;">¿Cada cuánto quieres escribirle a una persona que llega a tu CRM y no contesta?<small>Se cuenta desde el último mensaje de la persona. Si responde, se cancela y sigue la conversación.</small></span>' +
        ocards('asPre', R.preset, [{ v: 'nada', t: 'Nunca', d: dice([]) }, { v: 'suave', t: 'Suave', d: dice(AS.presets.suave) }, { v: 'normal', t: 'Normal', d: dice(AS.presets.normal) + ' Recomendado.' }, { v: 'insistente', t: 'Insistente', d: dice(AS.presets.insistente) }, { v: 'mio', t: 'A mi manera', d: 'Tú pones cada cuánto.' }]) +
        (R.preset === 'mio' ? '<div style="margin-top:8px;">' + ps.map(function(m, i){ var u = m % 1440 === 0 ? 1440 : m % 60 === 0 ? 60 : 1; return '<div class="asfila" data-mio="' + i + '">Mensaje ' + (i + 1) + ': a los <input class="asin corto" type="number" min="1" max="60" value="' + (m / u) + '" aria-label="Cuánto tiempo"><select aria-label="Unidad"><option value="1"' + (u === 1 ? ' selected' : '') + '>minutos</option><option value="60"' + (u === 60 ? ' selected' : '') + '>horas</option><option value="1440"' + (u === 1440 ? ' selected' : '') + '>días</option></select><button class="mini" type="button" data-quita="' + i + '">Quitar</button></div>'; }).join('') + (ps.length < 10 ? '<button class="btn ghost mini" type="button" id="asMas">＋ Agregar mensaje</button>' : '<span id="asMas"></span>') + '</div>' : '') +
        (ps.length ? '<div style="margin-top:10px;">' + ps.map(function(m, i){
          if(m < 1440) return '<div class="astoque"><b>Mensaje ' + (i + 1) + ', ' + aLos(m) + '.</b> Lo escribe ' + esc(n) + ' según lo que hablaron.</div>';
          tarde++;
          var ant = tarde === 0 || P.seguir[tarde - 1];
          return '<div class="astoque"><b>Mensaje ' + (i + 1) + ', ' + aLos(m) + '.</b> Necesita una plantilla.' + (ant ? selPl(String(tarde), P.seguir[tarde] || null) : '<div class="pv">Primero elige la plantilla del mensaje anterior.</div>') + '</div>';
        }).join('') + '</div>' : '') +
        (hayTarde ? '<p class="asnota"><b>¿Qué es una plantilla?</b> WhatsApp deja escribir libremente hasta 24 horas después del último mensaje de la persona. Después solo salen mensajes que Meta aprobó antes: esas son las plantillas. Meta cobra por cada una (depende del país) y se paga con saldo en YCloud. Los mensajes sin plantilla elegida no salen.</p>' + listaPl() : '') +
        '<span class="asl">¿A qué horas puede escribir por su cuenta?</span><div class="asfila">De <select id="asDes">' + horas(0, 23, R.desde) + '</select> a <select id="asHas">' + horas(1, 24, R.hasta) + '</select></div><label class="wopt" style="margin:8px 0 0;"><input type="checkbox" id="asDom"' + (R.domingo ? ' checked' : '') + '><span>También los domingos.</span></label>' +
        '<span class="asl">¿Le escribe primero a quien deja sus datos en tu formulario?</span><label class="wopt" style="margin:0;"><input type="checkbox" id="asPri"' + (R.primero ? ' checked' : '') + '><span>Sí, que le escriba primero. Necesita una plantilla.</span></label>' +
        (R.primero ? '<div class="astoque"><div class="asfila" style="margin:0;">Le escribe <input class="asin corto" id="asPriE" type="number" min="1" max="1440" value="' + R.primero_espera + '" aria-label="Minutos"> minutos después de que llega.</div>' + (AS.whatsapp.conectado ? selPl('primero', P.primero) + '<div class="asacc" style="margin-top:8px;"><button class="btn ghost mini" type="button" data-crear="primero">＋ Crear esta plantilla</button></div>' : '<p class="asnota">Conecta tu WhatsApp (paso 1) para elegir la plantilla.</p>') +
          '<label class="wopt"><input type="checkbox" id="asPer"' + (R.permiso ? ' checked' : '') + '><span>Mi formulario avisa que la voy a contactar por WhatsApp. (WhatsApp lo exige: escribirle a gente que no dio permiso puede hacer que te bloqueen el número.)</span></label></div>' + (hayTarde ? '' : listaPl()) : '') +
        '<label class="asl" for="asPau">Cuando respondes tú, ¿cuánto tiempo se hace a un lado?</label><select id="asPau">' + PAUSAS.concat(PAUSAS.indexOf(R.pausa) < 0 ? [R.pausa] : []).map(function(m){ return '<option value="' + m + '"' + (m === R.pausa ? ' selected' : '') + '>' + cuanto(m) + '</option>'; }).join('') + '</select>' +
        '<div class="asacc"><button class="btn" type="button" id="asRitB">Guardar</button><span class="mail-msg" data-msg="1"></span></div>';
    };
    var traer = function(forzar){
      if(!AS.whatsapp.conectado || (asPl && !forzar)) return;
      api('/torre/api/asistente/plantillas').then(function(r){
        if(!r.ok){ asMsg(c, r.mensaje || '', true); return; }
        asPl = r; if(!c.querySelector('#asRitB')) return;
        leer(); pintar(); if(forzar) aviso('Lista actualizada.');
      }).catch(function(){});
    };
    pintar(); traer(false);
    c.onchange = function(e){
      var t = e.target;
      if(t.hasAttribute('data-pl')){
        var k = t.getAttribute('data-pl'), v = t.value ? buscarPl(t.value) : null; leer();
        if(k === 'primero') P.primero = v; else if(v) P.seguir[Number(k)] = v; else P.seguir = P.seguir.slice(0, Number(k));
        pintar(); return;
      }
      if(t.name === 'asQuien' || t.name === 'asPre' || t.id === 'asPri' || t.closest('[data-mio]')){ leer(); pintar(); var fo = c.querySelector(t.id ? '#' + t.id : t.name ? 'input[name="' + t.name + '"]:checked' : '#asRitB'); if(fo && (t.id || t.name)) fo.focus({ preventScroll: true }); }
    };
    c.onclick = function(e){
      var b = e.target.closest('button'); if(!b) return;
      if(b.id === 'asMas'){ leer(); var u = R.pasos.length ? R.pasos[R.pasos.length - 1] : 0; R.pasos.push(u < 60 ? 60 : u < 1440 ? 1440 : u + 2880); asSucio = true; pintar(); return; }
      if(b.hasAttribute('data-quita')){ leer(); R.pasos.splice(Number(b.getAttribute('data-quita')), 1); asSucio = true; pintar(); return; }
      if(b.id === 'asPlR'){ traer(true); return; }
      if(b.id === 'asNuevos'){
        b.disabled = true;
        post('/torre/api/whatsapp/leads-nuevos', { activo: true }).then(function(r){ b.disabled = false; if(!r.ok){ aviso(r.mensaje || 'No se pudo.'); return; } AS.whatsapp.leads_nuevos = true; leer(); pintar(); aviso(r.mensaje); }).catch(function(){ b.disabled = false; aviso(SIN_RED); });
        return;
      }
      if(b.hasAttribute('data-crear')){ leer(); crearPlantilla(b.getAttribute('data-crear')); return; }
      if(b.id === 'asRitB'){
        leer();
        if(R.hasta <= R.desde){ asMsg(c, 'La hora de cierre debe ser después de la de apertura.', true); return; }
        var d = JSON.parse(JSON.stringify(R)), nec = R.pasos.filter(function(m){ return m >= 1440; }).length;
        d.sin_palabras = !R.palabras.length; d.plantillas = { primero: R.primero ? P.primero : null, seguir: P.seguir.slice(0, nec) };
        asGuardar(c, 5, 'ritmo', d, b);
      }
    };
    var crearPlantilla = function(para){
      var ideas = (asPl && asPl.ideas) || { primero: '', seguir: [''] }, i = P.seguir.length;
      hoja('<h3>Nueva plantilla</h3><p>Cámbiala a tu gusto. Donde dice {{1}} va el nombre de la persona. Meta la revisa antes de dejarla usar: casi siempre en minutos, a veces hasta un día.</p><textarea id="plT" maxlength="900" style="min-height:150px;"></textarea><p class="mail-msg" data-msg="1"></p><div class="row"><button class="btn ghost" type="button" id="plN">Cerrar</button><button class="btn" type="button" id="plS">Enviar a Meta</button></div>', function(s){
        s.querySelector('#plT').value = para === 'primero' ? ideas.primero : ideas.seguir[Math.min(i, ideas.seguir.length - 1)] || '';
        s.querySelector('#plN').addEventListener('click', cerrarHoja);
        s.querySelector('#plS').addEventListener('click', function(){
          var b = this; b.disabled = true; b.textContent = 'Enviando…';
          post('/torre/api/asistente/plantillas/crear', { texto: s.querySelector('#plT').value, para: para }).then(function(r){
            b.disabled = false; b.textContent = 'Enviar a Meta';
            if(!r.ok){ asMsg(s, r.mensaje || 'No se pudo.', true); return; }
            if(asPl) asPl.plantillas.unshift(r.plantilla);
            cerrarHoja(); aviso(r.mensaje); pintar();
          }).catch(function(){ b.disabled = false; b.textContent = 'Enviar a Meta'; asMsg(s, SIN_RED, true); });
        });
      });
    };
  };

  /* ---- 6. probarlo ---- */
  var AS_IDEAS = ['Hola, quiero información', '¿Cuánto cuesta?', 'Está muy caro', '¿Eres un robot?', 'Quiero hablar con una persona', 'Ya te pagué'];
  AS_CUERPO.prueba = function(c){
    if(!AS.pasos.perfil || !AS.pasos.memoria || !AS.pasos.ia){ c.innerHTML = '<p>Primero termina los pasos 2, 3 y 4. Aquí vas a poder conversar con tu asistente antes de que hable con un cliente.</p>'; return; }
    c.innerHTML = '<p>Escríbele como si fueras un cliente. <b>No le llega nada a nadie.</b> Si algo lo responde mal, corrige su memoria (paso 4) y vuelve a probar.</p><div class="assim"><div class="caja" id="asCaja"></div><form id="asSim"><textarea id="asSimT" rows="1" maxlength="2000" placeholder="Escribe como un cliente…"></textarea><button class="btn" type="submit">Enviar</button></form></div>' +
      '<div class="aschips">' + AS_IDEAS.map(function(t){ return '<button type="button" data-idea="1">' + esc(t) + '</button>'; }).join('') + '<button type="button" data-cero="1">↺ Empezar de cero</button></div><p class="asnota" style="margin-top:10px;">Estas pruebas también gastan saldo de IA (unos centavos).</p>';
    asCajaPintar(false);
    c.querySelector('#asSim').addEventListener('submit', function(e){ e.preventDefault(); asDecir(c.querySelector('#asSimT').value); });
    c.querySelector('#asSimT').addEventListener('keydown', function(e){ if(e.key === 'Enter' && !e.shiftKey && !e.isComposing && !window.matchMedia('(pointer: coarse)').matches){ e.preventDefault(); asDecir(this.value); } });
    c.querySelector('.aschips').addEventListener('click', function(e){
      var b = e.target.closest('button'); if(!b) return;
      if(b.hasAttribute('data-cero')){ if(asPensando) return; asCharla = []; asResumen = ''; asCajaPintar(false); return; }
      asDecir(b.textContent);
    });
  };
  var asPensando = false;
  function asCajaPintar(){
    var k = $('asCaja'); if(!k) return;
    k.innerHTML = (asCharla.length ? asCharla.map(function(m){ return m.nota ? '<div class="sysm">' + esc(m.nota) + '</div>' : '<div class="msg ' + (m.rol === 'user' ? 'user' : 'assistant') + '">' + conLinks(m.texto) + '</div>'; }).join('') : '<div class="empty">Salúdalo para empezar.</div>') + (asPensando ? '<div class="msg assistant">' + esc(asNombre()) + ' está escribiendo…</div>' : '');
    k.scrollTop = k.scrollHeight;
  }
  function asDecir(t){
    t = String(t || '').trim(); if(!t || asPensando) return;
    var ta = $('asSimT'); if(ta) ta.value = '';
    asCharla.push({ rol: 'user', texto: t }); asPensando = true; asCajaPintar();
    post('/torre/api/asistente/probar', { mensajes: asCharla.filter(function(m){ return !m.nota; }), resumen: asResumen }).then(function(r){
      asPensando = false;
      if(!r.ok){ asCharla.push({ nota: '⚠️ ' + (r.mensaje || 'No pudo responder.') }); asCajaPintar(); return; }
      if(r.mensaje) asCharla.push({ rol: 'assistant', texto: r.mensaje });
      (r.notas || []).forEach(function(x){ asCharla.push({ nota: x }); });
      asResumen = r.resumen || asResumen; asCajaPintar();
      if(!AS.pasos.prueba){ AS.pasos.prueba = true; asCabezas(); asTop(); }
    }).catch(function(){ asPensando = false; asCharla.push({ nota: '⚠️ ' + SIN_RED }); asCajaPintar(); });
  }

  /* ---- 7. encenderlo ---- */
  AS_CUERPO.encendido = function(c){
    var n = esc(asNombre()), f = asFalta();
    if(AS.encendido){
      c.innerHTML = '<p><b>' + n + ' está atendiendo.</b> Responde los mensajes que llegan y te avisa en la pestaña Hoy cuando te necesita' + (AS.error ? '' : ', y por correo si tienes los avisos activos') + '.</p><p>En cada chat puedes tocar <b>«Lo atiendo yo»</b> y deja de responder ahí. Si contestas desde tu celular, se hace a un lado solo.</p><button class="btn ghost" type="button" id="asOff">Pausar a ' + n + '</button>';
      c.querySelector('#asOff').addEventListener('click', function(){ asApagar(this); });
      return;
    }
    if(f && f < 7){ c.innerHTML = '<p>Antes de encenderlo falta el paso ' + f + ': <b>' + esc(AS_PASOS[f - 1].t) + '</b>.</p><button class="btn" type="button">Ir al paso ' + f + '</button>'; c.querySelector('button').addEventListener('click', function(){ asAbrir(f); asEl(f).scrollIntoView({ behavior: 'smooth', block: 'start' }); }); return; }
    c.innerHTML = '<p>Va a responder los mensajes que lleguen <b>desde ahora</b>. Lo puedes pausar cuando quieras.</p>' +
      '<label class="wopt"><input type="checkbox" data-ac="negocio"><span><b>Mi negocio está permitido en WhatsApp.</b> No vendo armas, alcohol, tabaco, drogas, criptomonedas, apuestas, citas, contenido para adultos, préstamos rápidos ni multinivel, y no discrimino. <a target="_blank" rel="noopener" href="https://whatsappbusiness.com/es-la/policy/">Ver las reglas ↗</a></span></label>' +
      '<label class="wopt"><input type="checkbox" data-ac="reviso"><span><b>Voy a revisar sus chats,</b> sobre todo los primeros días. Es una IA: se puede equivocar, y lo que diga lo dice en nombre de mi negocio.</span></label>' +
      '<label class="wopt"><input type="checkbox" data-ac="bienvenida"><span><b>Apagué los mensajes automáticos</b> de la app WhatsApp Business (bienvenida y ausencia), para que no respondan los dos. Están en Herramientas para la empresa.</span></label>' +
      '<div class="asacc"><button class="btn" type="button" id="asOn">Encender a ' + n + '</button><span class="mail-msg" data-msg="1"></span></div>';
    c.querySelector('#asOn').addEventListener('click', function(){
      var b = this, a = {}, l = c.querySelectorAll('[data-ac]'); for(var i = 0; i < l.length; i++) a[l[i].getAttribute('data-ac')] = l[i].checked;
      b.disabled = true; asMsg(c, '');
      post('/torre/api/asistente/encender', { activo: true, acepto: a }).then(function(r){ b.disabled = false; if(!r.ok){ asMsg(c, r.mensaje || 'No se pudo.', true); return; } asListo(r, 7); window.scrollTo(0, 0); }).catch(function(){ b.disabled = false; asMsg(c, SIN_RED, true); });
    });
  };

  /* ---- la franja dentro de un chat ---- */
  function cuandoTxt(s){
    try {
      var f = parseUTC(s), d = f.toLocaleDateString('en-CA', { timeZone: TZ }), hora = f.toLocaleTimeString('es', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
      if(d === diaLocal(0)) return 'hoy a las ' + hora;
      if(d === diaLocal(-1)) return 'mañana a las ' + hora;
      return 'el ' + f.toLocaleDateString('es', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }) + ' a las ' + hora;
    } catch(e){ return fmtFecha(s); }
  }
  function franjaAs(d){
    var a = d.asistente; if(!a || a.no === 'apagado') return '';
    var n = esc(a.nombre), t = '', bs = '', alerta = false;
    var b = function(que, txt){ return '<button class="btn ghost mini" type="button" data-franja="' + que + '">' + txt + '</button>'; };
    var darle = b('asistente', 'Que lo atienda ' + n), yo = b('yo', 'Lo atiendo yo');
    var deBaja = d.sin_responder ? darle : a.baja ? b('no_baja', 'No pidió eso') : '';
    if(a.no === 'lo_atiendes_tu'){ t = 'Este chat lo atiendes tú.'; bs = darle; }
    else if(a.no === 'baja'){ t = (a.baja ? 'Pidió no recibir mensajes: ' : 'Está en «Baja»: ') + n + ' no le escribe.'; bs = deBaja; }
    else if(a.no === 'ya_hablaban'){ t = 'Ya venías hablando con esta persona: ' + n + ' no responde aquí.'; bs = darle; }
    else if(a.no === 'no_elegido'){ t = n + ' no responde aquí: no llegó por tu formulario, un anuncio ni tus palabras.'; bs = darle; }
    else if(a.pausa){ t = '🤖 ' + n + ' se hizo a un lado hasta ' + esc(cuandoTxt(a.pausa)).replace('hoy a las', 'las') + '.'; bs = b('asistente', 'Que siga ' + n) + yo; }
    else if(a.pensando){ t = '🤖 ' + n + ' está preparando la respuesta…'; bs = yo; }
    else if(a.proximo){ t = '🤖 ' + n + ' atiende este chat. Si no contesta, le escribe ' + esc(cuandoTxt(a.proximo)) + '.'; bs = b('cancelar', 'No le escribas') + yo; }
    else { t = '🤖 ' + n + ' atiende este chat.'; bs = yo; }
    if(a.fallo){ t = '⚠️ ' + esc(a.fallo); alerta = true; }
    if(a.avisar){ t = '🔔 <b>' + n + ' te necesita:</b> ' + esc(a.avisar); alerta = true; bs = b('listo', '✓ Listo') + (a.no === 'baja' ? deBaja : a.no ? darle : a.pausa ? b('asistente', 'Que siga ' + n) : yo); }
    return '<div class="asbar' + (alerta ? ' alerta' : '') + '"><span class="tx">' + t + (a.resumen ? '<small>Cómo va: ' + esc(a.resumen) + '</small>' : '') + '</span>' + bs + '</div>';
  }
  function franjaAccion(b){
    var id = chatId; b.disabled = true;
    post('/torre/api/asistente/chat/' + id, { accion: b.getAttribute('data-franja') }).then(function(r){ aviso(r.mensaje || 'Listo.'); if(chatId === id) abrirChat(id); cargarChats(); }).catch(function(){ b.disabled = false; aviso(SIN_RED); });
  }
`;
