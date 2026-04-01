// Helpers
const q = (s, el=document) => el.querySelector(s);
const api = async (url, method='GET', body) => {
  const res = await fetch(url, { method, headers: { 'Content-Type':'application/json' }, credentials:'include', body: body?JSON.stringify(body):undefined });
  if (!res.ok) throw new Error((await res.json()).error || 'Error');
  return res.json();
};
 
// util for escaping text when building HTML strings
function esc(s){ return String(s??'').replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }

let currentPqrsd = null;
let me = null;

(async ()=>{
  // Auth check
  try{
    me = await api('/api/auth/me');
    if (!me || (me.rol !== 'Empleado' && me.rol !== 'Administrador')) { window.location.href = '/login.html'; return; }
  }catch{ window.location.href = '/login.html'; return; }
  // Load dependencias for filter
  try{ await loadDependencias(); }catch{}
})();

// List, filters and sorting
let orderBy = 'fecha_creacion';
let orderDir = 'DESC';
let limit = 50;
let offset = 0;

function getFilters(){
  return {
    radicado: q('#fRadicado')?.value.trim() || undefined,
    numero_identificacion: q('#fIdent')?.value.trim() || undefined,
    fecha_creacion_desde: q('#fCreDesde')?.value || undefined,
    fecha_creacion_hasta: q('#fCreHasta')?.value || undefined,
    fecha_vencimiento_desde: q('#fVenDesde')?.value || undefined,
    fecha_vencimiento_hasta: q('#fVenHasta')?.value || undefined,
    id_dependencia: (q('#fDependencia') && q('#fDependencia').value) ? parseInt(q('#fDependencia').value) : undefined,
    orderBy, orderDir, limit, offset
  };
}

function qs(obj){
  const p = Object.entries(obj).filter(([k,v])=>v!==undefined && v!=='').map(([k,v])=>`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return p.length ? `?${p.join('&')}` : '';
}

async function loadList(){
  const msg = q('#listMsg');
  const tbody = q('#pqrsdTableBody');
  msg.textContent = 'Cargando...';
  tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted small">Cargando...</td></tr>`;
  try{
    const data = await api(`/api/pqrsd${qs(getFilters())}`);
    if (!Array.isArray(data) || data.length===0){
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted small">Sin resultados</td></tr>`;
      msg.textContent = '';
      return;
    }
    tbody.innerHTML = data.map(r=>{
      const vence = r.fecha_vencimiento ? new Date(r.fecha_vencimiento).toLocaleDateString() : '-';
      const creado = r.fecha_creacion ? new Date(r.fecha_creacion).toLocaleDateString() : '-';
      return `<tr data-id="${r.id_pqrsd}" data-radicado="${r.numero_radicado}" data-depid="${r.id_dependencia||''}" data-depname="${esc(r.nombre_dependencia||'')}">
        <td class="fw-semibold">${r.numero_radicado}</td>
        <td>${r.nombre_tipo || r.id_tipo}</td>
        <td>${vence}</td>
        <td>${creado}</td>
        <td>${r.numero_identificacion || ''}</td>
        <td><button class="btn btn-sm btn-outline-primary btn-select"><i class="bi bi-reply"></i></button></td>
      </tr>`;
    }).join('');
    msg.textContent = '';
  }catch(err){
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger small">${err.message}</td></tr>`;
    msg.textContent = '';
  }
}

async function showSelected(r){
  currentPqrsd = r;
  const sel = q('#selectedInfo');
  const list = q('#funcRespuestasList');
  const msgEl = q('#clienteMensajeBody');
  sel.innerHTML = `<div><strong>Radicado:</strong> ${r.numero_radicado} · <strong>Estado:</strong> ${r.estado_pqrsd || ''} · <strong>Tipo:</strong> ${r.nombre_tipo || r.id_tipo}${r.nombre_dependencia?` · <strong>Dependencia:</strong> ${esc(r.nombre_dependencia)}`:''}</div>`;
  list.innerHTML = '<div class="list-group-item">Cargando respuestas...</div>';
  if (msgEl) msgEl.innerHTML = 'Cargando mensaje del cliente...';
  try{
    // Try detailed view (may include respuestas)
    const det = await api(`/api/pqrsd/${r.numero_radicado}`);
    if (!r.nombre_dependencia){
      // Try get base by id to read dependencia name
      try{ const baseDep = await api(`/api/pqrsd/${r.id_pqrsd}`); r.nombre_dependencia = baseDep?.nombre_dependencia || r.nombre_dependencia; }catch{}
      // Update header if we got it
      sel.innerHTML = `<div><strong>Radicado:</strong> ${r.numero_radicado} · <strong>Estado:</strong> ${r.estado_pqrsd || ''} · <strong>Tipo:</strong> ${r.nombre_tipo || r.id_tipo}${r.nombre_dependencia?` · <strong>Dependencia:</strong> ${esc(r.nombre_dependencia)}`:''}</div>`;
    }
    if (msgEl && det){
      const fecha = det.fecha_creacion ? new Date(det.fecha_creacion).toLocaleString() : '';
      const cab = `${esc(det.cliente_nombre||'Cliente')} ${fecha?`· ${fecha}`:''}`;
      const subt = det.nombre_tipo ? `<div class="text-muted">${esc(det.nombre_tipo)}</div>` : '';
      msgEl.innerHTML = `<div class="fw-semibold">${cab}</div>${subt}<div class="mt-2">${esc(det.descripcion_pqrsd||'')}</div>`;
    }
    if (Array.isArray(det.respuestas) && det.respuestas.length){
      list.innerHTML = det.respuestas.map(resp=>`<div class="list-group-item">
        <div class="fw-semibold">${new Date(resp.fecha_respuesta).toLocaleString()} - ${esc(resp.funcionario_nombre||'')}${resp.cod_funcionario ? ' (' + esc(resp.cod_funcionario) + ')' : ''}</div>
        <div>${resp.descripcion_respuesta}</div>
        <div class="text-muted">${resp.es_respuesta_final? 'Final' : 'Parcial'}</div>
      </div>`).join('');
    } else {
      // Fallback to list endpoint by id
      const rs = await api(`/api/pqrsd/${r.id_pqrsd}/respuestas`);
      if (!rs.length) list.innerHTML = '<div class="list-group-item">Sin respuestas</div>';
      else list.innerHTML = rs.map(resp=>`<div class="list-group-item">
        <div class="fw-semibold">${new Date(resp.fecha_respuesta).toLocaleString()} - ${esc(resp.funcionario_nombre||'')}${resp.cod_funcionario ? ' (' + esc(resp.cod_funcionario) + ')' : ''}</div>
        <div>${resp.descripcion_respuesta}</div>
        <div class="text-muted">${resp.es_respuesta_final? 'Final' : 'Parcial'}</div>
      </div>`).join('');
      // If message not set (e.g., det missing), try fetch by id
      if (msgEl && (!det || (!det.descripcion_pqrsd && !det.cliente_nombre))){
        try{
          const base = await api(`/api/pqrsd/${r.id_pqrsd}`);
          const fecha2 = base.fecha_creacion ? new Date(base.fecha_creacion).toLocaleString() : '';
          const cab2 = `${esc(base.cliente_nombre||'Cliente')} ${fecha2?`· ${fecha2}`:''}`;
          const subt2 = base.nombre_tipo ? `<div class="text-muted">${esc(base.nombre_tipo)}</div>` : '';
          msgEl.innerHTML = `<div class="fw-semibold">${cab2}</div>${subt2}<div class="mt-2">${esc(base.descripcion_pqrsd||'')}</div>`;
        }catch{}
      }
    }
  }catch(e){
    list.innerHTML = `<div class="list-group-item text-danger">${e.message}</div>`;
    if (msgEl) msgEl.innerHTML = `<span class="text-danger small">${esc(e.message)}</span>`;
  }
}

// Filters actions
q('#btnFiltrar')?.addEventListener('click', async ()=>{ offset = 0; await loadList(); });
q('#btnLimpiar')?.addEventListener('click', async ()=>{
  ['#fRadicado','#fIdent','#fCreDesde','#fCreHasta','#fVenDesde','#fVenHasta'].forEach(id=>{ const el=q(id); if(el) el.value=''; });
  const depSel = q('#fDependencia');
  if (depSel && (!me || me.rol !== 'Empleado')) depSel.value = '';
  orderBy='fecha_creacion'; orderDir='DESC'; offset=0; await loadList();
});

// Sorting headers
document.querySelectorAll('.sortable').forEach(th=>{
  th.addEventListener('click', async ()=>{
    const key = th.getAttribute('data-sort');
    if (orderBy === key) { orderDir = orderDir === 'ASC' ? 'DESC' : 'ASC'; }
    else { orderBy = key; orderDir = 'ASC'; }
    await loadList();
  });
});

// Row selection
q('#pqrsdTableBody')?.addEventListener('click', async (e)=>{
  const btn = e.target.closest('.btn-select');
  const tr = btn ? btn.closest('tr') : e.target.closest('tr');
  if (!tr) return;
  const r = {
    id_pqrsd: parseInt(tr.getAttribute('data-id')), 
    numero_radicado: tr.getAttribute('data-radicado'),
    id_dependencia: parseInt(tr.getAttribute('data-depid')),
    nombre_dependencia: tr.getAttribute('data-depname')
  };
  // Fetch minimal row info from current table row cells
  const tds = tr.querySelectorAll('td');
  r.nombre_tipo = tds[1]?.textContent || '';
  await showSelected(r);
});

// Initial load
loadList();

q('#formRespuesta')?.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const msg = q('#respuestaMsg');
  if (!currentPqrsd) { msg.className='text-danger'; msg.textContent='Primero busque un radicado.'; return; }
  const descripcion_respuesta = q('#descripcionRespuesta').value.trim();
  const es_respuesta_final = q('#esFinal').checked;
  if (!descripcion_respuesta) { msg.className='text-danger'; msg.textContent='Ingrese la descripción de la respuesta.'; return; }
  try{
    await api(`/api/pqrsd/${currentPqrsd.id_pqrsd}/respuestas`, 'POST', { id_pqrsd: currentPqrsd.id_pqrsd, descripcion_respuesta, es_respuesta_final });
    msg.className='text-success'; msg.textContent='Respuesta registrada.';
    q('#descripcionRespuesta').value='';
    // Refresh current selection and list
    await showSelected(currentPqrsd);
    await loadList();
  }catch(err){ msg.className='text-danger'; msg.textContent=err.message; }
});

q('#btnLogout')?.addEventListener('click', async ()=>{
  try{ await api('/api/auth/logout','POST'); }catch{}
  window.location.href = '/login.html';
});

async function loadDependencias(){
  const sel = q('#fDependencia');
  if (!sel) return;
  try{
    const deps = await api('/api/dependencias');
    sel.innerHTML = `<option value="">${me && me.rol==='Administrador' ? 'Todas' : 'Sin asignar'}</option>` + deps.map(d=>`<option value="${d.id_dependencia}">${esc(d.nombre_dependencia)}</option>`).join('');
    if (me && me.rol === 'Empleado' && me.id_dependencia){
      sel.value = String(me.id_dependencia);
      sel.disabled = true;
    }
  }catch{
    sel.innerHTML = '<option value="">Todas</option>';
  }
}
