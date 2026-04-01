/*
  IDDY - Asistente virtual PQRSD
  Uso rápido en cualquier página:
    <div id="iddy-root"></div>
    <script src="/js/iddy.js"></script>
    <script> IDDY.mount(); </script>

  También puedes usar la página autónoma /view/iddy.html (iframe o pestaña aparte).
*/
(function(){
  const IDDY = {};

  // ====== Utilidades ======
  const $ = (s, el=document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
  const fmtDate = d => d ? new Date(d).toLocaleString('es-CO', { dateStyle:'medium', timeStyle:'short' }) : '—';
  const safe = v => (v == null || v === '') ? '—' : String(v);

  // Insertar estilos aislados
  function injectStyles(){
    if (document.getElementById('iddy-styles')) return;
    const css = `
    :root{
      --iddy-bg:#ffffff; --iddy-text:#1f2937; --iddy-accent:#f97316; --iddy-dark:#1E2B39;
      --iddy-border:#e5e7eb; --iddy-user:#147CA8; --iddy-bot:#F5F7FA;
    }
    .iddy-shadow{ box-shadow:0 10px 30px rgba(0,0,0,.12); }
    .iddy-chat{ position:fixed; right:16px; bottom:90px; width:360px; max-width:92vw; background:var(--iddy-bg); border:1px solid var(--iddy-border); border-radius:14px; display:flex; flex-direction:column; overflow:hidden; z-index:99998; visibility:hidden; opacity:0; transform:translateY(8px) scale(.98); transition:opacity .22s ease, transform .22s ease, visibility 0s linear .22s; pointer-events:none }
    .iddy-chat.open{ visibility:visible; opacity:1; transform:translateY(0) scale(1); transition:opacity .22s ease, transform .22s ease; pointer-events:auto }
    .iddy-head{ background:var(--iddy-dark); color:#fff; padding:10px 12px; display:flex; align-items:center; justify-content:space-between }
    .iddy-title{ font-weight:700; letter-spacing:.3px }
    .iddy-body{ height:380px; overflow-y:auto; padding:12px; background:#fff }
    .iddy-row{ margin-bottom:10px; display:flex; gap:8px }
    .iddy-row.user{ justify-content:flex-end }
    .iddy-row.bot{ justify-content:flex-start }
    .iddy-bubble{ max-width:80%; padding:10px 12px; border-radius:12px; font-size:14px; line-height:1.35 }
    .iddy-bubble.user{ background:var(--iddy-user); color:#fff; border-top-right-radius:4px }
    .iddy-bubble.bot{ background:var(--iddy-bot); color:var(--iddy-text); border-top-left-radius:4px; border:1px solid var(--iddy-border) }
    .iddy-foot{ border-top:1px solid var(--iddy-border); display:flex; gap:8px; padding:8px; background:#fff }
    .iddy-input{ flex:1; border:1px solid var(--iddy-border); border-radius:10px; padding:10px 12px; font-size:14px }
    .iddy-btn{ background:var(--iddy-accent); color:#fff; border:none; border-radius:8px; padding:0 16px; cursor:pointer; font-weight:500; transition:opacity .15s }
    .iddy-btn:hover{ opacity:.9 }
    .iddy-btn:active{ opacity:.8 }
    .iddy-typing{ display:flex; gap:4px; padding:8px 0 4px 8px; opacity:.75 }
    .iddy-dot{ width:8px; height:8px; background:var(--iddy-accent); border-radius:50%; animation:iddy-bounce 1.5s infinite }
    .iddy-dot:nth-child(2){ animation-delay:.2s }
    .iddy-dot:nth-child(3){ animation-delay:.4s }
    @keyframes iddy-bounce{ 0%,60%,100%{ transform:translateY(0) } 30%{ transform:translateY(-4px) } }
    .iddy-toggle{ position:fixed; right:16px; bottom:24px; background:var(--iddy-accent); color:#fff; border:none; border-radius:9999px; padding:12px 16px; font-weight:700; cursor:pointer; z-index:99999; box-shadow:0 10px 30px rgba(0,0,0,.18); font-size:14px; line-height:1; display:inline-flex; align-items:center; gap:8px; transform:translateY(0); opacity:1; transition:opacity .2s ease, transform .2s ease }
    .iddy-toggle.hide{ opacity:0; transform:translateY(10px) scale(.95); pointer-events:none }
    #iddy_chat.open + #iddy_toggle{ opacity:0; transform:translateY(10px) scale(.95); pointer-events:none }
    .iddy-note{ color:#6b7280; font-size:12px; margin-top:6px }
    .iddy-link{ color:var(--iddy-accent); text-decoration:underline; cursor:pointer }
    `;
    const style = document.createElement('style');
    style.id = 'iddy-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  // Montar estructura UI
  function ensureDOM(){
    if (document.getElementById('iddy-root')) return document.getElementById('iddy-root');
    injectStyles();

    const wrap = document.createElement('div');
    wrap.id = 'iddy-root';
    wrap.innerHTML = `
      <div class="iddy-chat" id="iddy_chat">
        <div class="iddy-head">
          <div class="iddy-title">IDDY · PQRSD</div>
          <button id="iddy_close" title="Cerrar" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer">×</button>
        </div>
        <div class="iddy-body" id="iddy_msgs"></div>
        <div class="iddy-foot">
          <input id="iddy_input" type="text" class="iddy-input" placeholder="Escribe tu pregunta en español..." />
          <button id="iddy_send" class="iddy-btn">Enviar</button>
        </div>
      </div>
      <button class="iddy-toggle" id="iddy_toggle" aria-expanded="false" title="¿Necesitas Ayuda?">¿Necesitas Ayuda?</button>
    `;
    document.body.appendChild(wrap);

    // eventos
    $('#iddy_toggle').addEventListener('click', IDDY.toggle);
    $('#iddy_close').addEventListener('click', IDDY.toggle);
    $('#iddy_send').addEventListener('click', () => {
      const v = $('#iddy_input').value.trim(); if (!v) return; $('#iddy_input').value=''; IDDY.send(v);
    });
    $('#iddy_input').addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); $('#iddy_send').click(); }});

    // saludo inicial elegante
    setTimeout(()=> botSay(
      '<div><b>Hola</b>, soy IDDY. Te ayudo a consultar el estado de tus PQRSD por <b>identificación</b> o <b>número de radicado</b>.</div>'+
      '<div class="iddy-note" style="margin-top:6px">Ejemplos:<br>• Mi c.c. es 123456<br>• Estado del radicado 2025000001<br>• Tipos de PQRSD<br>• Lista de dependencias</div>'
    ), 150);

    return wrap;
  }

  // Render helpers
  function scrollBottom(){ const el = $('#iddy_msgs'); el.scrollTop = el.scrollHeight; }
  function userSay(text){
    const box = document.createElement('div'); box.className = 'iddy-row user';
    box.innerHTML = `<div class="iddy-bubble user">${esc(text)}</div>`;
    $('#iddy_msgs').appendChild(box); scrollBottom();
  }
  function botSay(text){
    const box = document.createElement('div'); box.className = 'iddy-row bot';
    box.innerHTML = `<div class="iddy-bubble bot">${text}</div>`; // ya viene escapado selectivamente
    $('#iddy_msgs').appendChild(box); scrollBottom();
  }
  function botSayEsc(text){ botSay(esc(text)); }

  // ====== API helper ======
  async function apiGET(url){
    const r = await fetch(url, { headers:{ 'Accept':'application/json' } });
    let data = null; try { data = await r.json(); } catch {}
    if (!r.ok) throw new Error(data?.error || data?.message || 'Error de consulta');
    return data;
  }

  async function apiPOST(url, data) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  // Intentar múltiples aliases para detalle por radicado (según server actual)
  async function fetchByRadicado(rad){
    const q = encodeURIComponent(rad);
    const urls = [
      `/api/pqrsd/${q}`,
      `/api/pqrsd/seguimiento/${q}`,
      `/api/pqrsd/radicado/${q}`,
      `/api/pqrsd/public/consultar?radicado=${q}`
    ];
    let lastErr;
    for (const u of urls){ try { return await apiGET(u); } catch(e){ lastErr = e; } }
    throw lastErr || new Error('No encontrado');
  }

  async function fetchByDocumento(doc){
    const q = encodeURIComponent(String(doc));
    // Listado público filtrando por número de identificación (soportado en modelo)
    const url = `/api/pqrsd?numero_identificacion=${q}`;
    return apiGET(url);
  }

  async function fetchDependencias(){
    try { return await apiGET('/api/dependencias'); }
    catch { return null; }
  }
  async function fetchTipos(){
    try { return await apiGET('/api/tipos'); }
    catch { return null; }
  }

  // ====== Parseo de mensajes ======
  function extractRadicado(msg){
    const m1 = msg.match(/(?:radicado|pqrsd|caso|n[úu]mero)\s*[:#]?\s*([0-9]{4}[-]?[0-9]{4,})/i);
    if (m1) return m1[1].replace(/[^0-9]/g,'');
    // fallback: 10+ dígitos contiguos que parecen año+consecutivo
    const m2 = msg.match(/\b(20[0-9]{2}[0-9]{6,})\b/);
    return m2 ? m2[1] : null;
  }
  function extractDocumento(msg){
    const m = msg.match(/(?:mi\s*)?(?:c\.?\.?\s*c\.?|c[eé]dula|identificaci[óo]n|documento|nit)\s*(?:es|:)?\s*([0-9][0-9\.\-]*)/i);
    if (m) return m[1].replace(/[^0-9]/g,'');
    return null;
  }
  function asksTipos(msg){ return /\btipo[s]?\b.*pqrsd|\bqué\s+tipos\b.*pqrsd/i.test(msg); }
  function asksDeps(msg){ return /dependenc/i.test(msg); }
  function asksHowTo(msg){ return /registrar|radicar|cómo\s+(enviar|crear|registrar)/i.test(msg); }
  function asksSLA(msg){ return /tiempos?|plazo|cu[áa]nto\s+tardan?/i.test(msg); }
  function asksProjectInfo(msg){ return /objetivo|alcance|proyecto|informaci[óo]n\s+general/i.test(msg); }
  function asksEstado(msg){ return /estado|seguimiento|avance/i.test(msg); }

  // ====== Renderizadores seguros (sin datos de funcionarios) ======
  function renderResumenPqrsd(x){
    // Normaliza algunas llaves posibles
    const pick = (...ks) => ks.map(k=>x?.[k]).find(v => v != null && v !== '');
    const numero = pick('numero_radicado','radicado','numero','numeroRadicado');
    const estado = pick('estado_actual','estado_pqrsd','estado');
    const creado = pick('fecha_creacion','creado','fecha');
    const descripcion = pick('descripcion_pqrsd','descripcion','detalle','observacion');

    let ultRespFecha = null; let ultRespTxt = null;
    const rs = Array.isArray(x?.respuestas) ? x.respuestas : [];
    if (rs.length){
      const r0 = rs[0];
      ultRespFecha = r0.fecha_respuesta || r0.fecha || r0.creado || r0.fechaRespuesta || null;
      ultRespTxt = r0.descripcion_respuesta || r0.descripcion || r0.detalle || r0.observacion || null;
    }

    const partes = [];
    if (numero) partes.push(`<b>Radicado:</b> ${esc(numero)}`);
    if (estado) partes.push(`<b>Estado actual:</b> ${esc(estado)}`);
    if (creado) partes.push(`<b>Creación:</b> ${esc(fmtDate(creado))}`);
    if (descripcion) partes.push(`<b>Descripción:</b> ${esc(descripcion)}`);
    if (ultRespFecha || ultRespTxt){
      const bloc = [ `<b>Última respuesta:</b> ${esc(fmtDate(ultRespFecha))}` ];
      if (ultRespTxt) bloc.push(`<div style="margin-top:4px">${esc(ultRespTxt)}</div>`);
      partes.push(bloc.join('<br>'));
    }

    partes.push(`<div class="iddy-note">¿Deseas el texto completo o más detalle? Puedo ampliarlo con gusto.</div>`);
    return partes.join('<br>');
  }

  function renderListadoPqrsd(arr){
    if (!Array.isArray(arr) || !arr.length) return 'No encontré PQRSD asociadas a ese número. Si crees que hay un error, por favor verifica el dato o radica una nueva solicitud.';
    const lines = arr.slice(0,6).map(item=>{
      const num = item.numero_radicado || item.radicado || '—';
      const est = item.estado_pqrsd || item.estado || '—';
      const fec = item.fecha_creacion || item.creado || null;
      return `• ${esc(num)} · ${esc(est)}${fec?` · ${esc(new Date(fec).toLocaleDateString('es-CO'))}`:''}`;
    });
    const more = arr.length>6 ? `\n… y ${arr.length-6} más.` : '';
    return `Encontré ${arr.length} PQRSD asociadas:\n${lines.join('\n')}${more}`.replace(/\n/g,'<br>');
  }

  // ====== Núcleo de diálogo ======
  async function handleMessage(msg) {
    const lowerMsg = msg.toLowerCase();
    
    // Comandos especiales
    if (asksTipos(lowerMsg)) return handleTipos();
    if (asksDeps(lowerMsg)) return handleDeps();
    if (asksHowTo(lowerMsg)) return handleHowTo();
    if (asksSLA(lowerMsg)) return handleSLA();
    if (asksProjectInfo(lowerMsg)) return handleProjectInfo();
    
    // Búsqueda por radicado
    const radicado = extractRadicado(lowerMsg);
    if (radicado) return handleRadicado(radicado);
    
    // Búsqueda por documento
    const doc = extractDocumento(lowerMsg);
    if (doc) return handleDocumento(doc, msg);
    
    // Preguntas sobre estado general
    if (asksEstado(lowerMsg)) {
      return botSay('Puedo ayudarte a consultar el estado de tus PQRSD. Por favor, indícame tu número de documento o el número de radicado.');
    }
    
    // Si no es un comando conocido, usar IA
    try {
      const typingInterval = showTypingIndicator();
      
      const response = await apiPOST('/api/ai/chat', {
        message: msg,
        context: {
          page: window.location.pathname,
          timestamp: new Date().toISOString()
        }
      });
      
      clearInterval(typingInterval);
      document.querySelectorAll('.typing-indicator').forEach(el => el.remove());
      
      if (response && response.response) {
        botSay(response.response);
      } else {
        throw new Error('Respuesta inválida del servidor');
      }
    } catch (error) {
      console.error('Error al procesar mensaje con IA:', error);
      botSay('Lo siento, estoy teniendo problemas para procesar tu solicitud. ¿Podrías intentarlo de nuevo o reformular tu pregunta?');
    }
  }

  // Mostrar indicador de escritura
  function showTypingIndicator() {
    const typingEl = document.createElement('div');
    typingEl.className = 'typing-indicator iddy-row bot';
    typingEl.innerHTML = `
      <div class="iddy-bubble bot">
        <div class="iddy-typing">
          <div class="iddy-dot"></div>
          <div class="iddy-dot"></div>
          <div class="iddy-dot"></div>
        </div>
      </div>
    `;
    document.getElementById('iddy_msgs').appendChild(typingEl);
    typingEl.scrollIntoView({ behavior: 'smooth' });
    
    return setInterval(() => {
      typingEl.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }

  async function handleRadicado(radicado){
    try {
      const data = await fetchByRadicado(radicado);
      return `Con gusto. ${renderResumenPqrsd(data)}`;
    } catch (e) {
      return 'No encontré información para ese radicado. Si lo deseas, puedo explicarte cómo radicar una nueva PQRSD o dónde solicitar ayuda.';
    }
  }

  async function handleDocumento(doc, originalMsg){
    try{
      const list = await fetchByDocumento(doc);
      // Si el usuario pidió atributos explícitos
      const wantsNombre = /nombre|apellido/i.test(originalMsg);
      const wantsCorreo = /correo|email/i.test(originalMsg);
      const wantsTel    = /tel[eé]fono/i.test(originalMsg);

      let extras = '';
      if (Array.isArray(list) && list.length){
        // Tomar del primer registro disponible (mismo titular)
        const x = list[0] || {};
        const nombre = x.cliente_nombre || x.nombre_usuario || null;
        const correo = x.solicitante_email || x.email_usuario || null;
        const tel    = x.solicitante_telefono || x.telefono_usuario || null;
        const campos = [];
        if (wantsNombre && nombre) campos.push(`<b>Nombre en registro:</b> ${esc(nombre)}`);
        if (wantsCorreo && correo) campos.push(`<b>Correo en registro:</b> ${esc(correo)}`);
        if (wantsTel && tel)       campos.push(`<b>Teléfono en registro:</b> ${esc(tel)}`);
        if (campos.length) extras = '<br>' + campos.join('<br>');
      }

      return `${renderListadoPqrsd(list)}${extras}`;
    }catch(e){
      return 'No pude recuperar PQRSD asociadas a ese número. Verifica el documento o intenta más tarde.';
    }
  }

  async function handleDeps(){
    const d = await fetchDependencias();
    if (Array.isArray(d) && d.length){
      const lines = d.map(x=>`• ${esc(x.nombre_dependencia)}${x.descripcion?`: ${esc(x.descripcion)}`:''}`).join('<br>');
      return `Estas son las dependencias disponibles:<br>${lines}`;
    }
    // Fallback genérico
    return 'Dependencias habituales: Atención al Ciudadano, Talento Humano, Sistemas, Planeación, Jurídica y Financiera. Puedo consultar una en específico si lo deseas.';
  }

  async function handleTipos(){
    const t = await fetchTipos();
    if (Array.isArray(t) && t.length){
      const lines = t.map(x=>`• ${esc(x.nombre_tipo)}`).join('<br>');
      return `Tipos de PQRSD existentes:<br>${lines}<br>Ejemplos: Petición (solicitar información), Queja (inconformidad sobre el servicio), Reclamo (solicitar corrección), Sugerencia (proponer mejora), Denuncia (reportar irregularidad).`;
    }
    return 'Tipos de PQRSD: Petición, Queja, Reclamo, Sugerencia y Denuncia. ¿Deseas un ejemplo de cada uno?';
  }

  function handleHowTo(){
    return 'Para radicar tu PQRSD, ingresa a la opción PQRSD y completa el formulario: selecciona tipo, dependencia, describe tu solicitud y (opcional) adjunta un archivo. Recibirás un número de radicado para seguimiento.';
  }
  function handleSLA(){
    return 'Los tiempos de respuesta estimados dependen del tipo de PQRSD. En general, recibirás respuesta dentro de los plazos de ley. Si tienes un radicado, dime el número y verifico su estado.';
  }
  function handleProjectInfo(){
    return 'Objetivo: facilitar la radicación y seguimiento de PQRSD. Alcance: atención a clientes y canalización a dependencias. Para registrar una PQRSD, ve a la opción correspondiente o escríbeme con tu caso.';
  }

  // ====== Seguridad de datos ======
  // Importante: IDDY no revela datos de funcionarios ni otra info interna sensible.
  function enforceSafety(text){
    if (/funcionari|emplead|qui[eé]n\s+atendi[óo]|quien\s+atendio/i.test(text)){
      return 'No puedo proporcionar información sobre funcionarios o empleados. Si necesitas más detalles, por favor contacta a soporte a través del canal seguro.';
    }
    return null;
  }

  // ====== API pública ======
  IDDY.mount = function(){ ensureDOM(); };
  IDDY.toggle = function(){
    ensureDOM();
    const chat = $('#iddy_chat');
    const tog = $('#iddy_toggle');
    const isOpen = chat.classList.toggle('open');
    if (tog) tog.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    // Optional extra hide class for smoother button exit
    if (tog) {
      if (isOpen) tog.classList.add('hide'); else tog.classList.remove('hide');
    }
    if (isOpen) setTimeout(()=>{ try{ document.getElementById('iddy_input')?.focus(); }catch{} }, 120);
  };
  IDDY.send = async function(message){
    ensureDOM();
    const block = enforceSafety(message);
    userSay(message);
    if (block){ botSayEsc(block); return; }

    try {
      const reply = await handleMessage(message);
      botSay(reply);
    } catch (e){
      botSayEsc('Lo siento, ocurrió un inconveniente. Intenta de nuevo más tarde.');
    }
  };

  // Exponer global
  window.IDDY = IDDY;
})();
