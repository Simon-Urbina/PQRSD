// Helpers
const q = (s, el=document) => el.querySelector(s);
const api = async (url, method='GET', body) => {
  const res = await fetch(url, { method, headers: { 'Content-Type':'application/json' }, credentials:'include', body: body?JSON.stringify(body):undefined });
  if (!res.ok) throw new Error((await res.json()).error || 'Error');
  return res.json();
};

let chartTipos = null;
let chartEstados = null;

(async ()=>{
  // Auth check
  try{
    const me = await api('/api/auth/me');
    if (me?.rol !== 'Administrador') { window.location.href = '/login.html'; return; }
  }catch{ window.location.href = '/login.html'; return; }

  await loadStats();
  await loadChart();
  await loadChartEstados();
  await initUserMgmt();
  await initDependenciasMgmt();
})();

async function loadStats(){
  try{
    const s = await api('/api/admin/stats/overview');
    q('#s_total').textContent = s.total || 0;
    q('#s_recibidos').textContent = s.recibidos || 0;
    q('#s_respondidos').textContent = s.respondidos || 0;
    q('#s_vencidos').textContent = s.vencidos || 0;
    q('#s_pend_venc').textContent = s.pendientes_vencidos || 0;
    q('#s_7dias').textContent = s.creados_7dias || 0;
  }catch(err){ q('#adminMsg').textContent = err.message; }
}

async function loadChart(){
  try{
    const data = await api('/api/admin/stats/por-tipo');
    const labels = data.map(d=>d.nombre_tipo);
    const values = data.map(d=>parseInt(d.total));
    const ctx = q('#chartTipos');
    if (chartTipos) chartTipos.destroy();
    const colors = ['#0b2545','#2a6f97','#468faf','#61a5c2','#89c2d9','#a9d6e5','#014f86','#6c757d'];
    chartTipos = new Chart(ctx, {
      type: 'pie',
      data: {
        labels,
        datasets: [{ label: 'Total por tipo', data: values, backgroundColor: labels.map((_,i)=>colors[i%colors.length]) }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position:'bottom' } } }
    });
  }catch(err){ q('#adminMsg').textContent = err.message; }
}

async function loadChartEstados(){
  try{
    const data = await api('/api/admin/stats/por-estado');
    const labels = data.map(d=>d.estado);
    const values = data.map(d=>parseInt(d.total));
    const ctx = q('#chartEstados');
    if (!ctx) return;
    if (chartEstados) chartEstados.destroy();
    const colorByEstado = {
      'Recibido':'#6c757d',
      'Respondido':'#198754',
      'Vencido':'#dc3545'
    };
    const colors = labels.map(l=>colorByEstado[l]||'#0b2545');
    chartEstados = new Chart(ctx, {
      type: 'pie',
      data: { labels, datasets: [{ label: 'Total por estado', data: values, backgroundColor: colors }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position:'bottom' } } }
    });
  }catch(err){ q('#adminMsg').textContent = err.message; }
}

q('#btnActualizarVencidos')?.addEventListener('click', async ()=>{
  const msg = q('#adminMsg');
  msg.textContent = 'Actualizando...'; msg.className = 'text-muted';
  try{
    const r = await api('/api/admin/actualizar-vencidos','POST');
    msg.className = 'text-success';
    msg.textContent = `Registros actualizados: ${r.actualizados || 0}`;
    await loadStats();
    await loadChart();
    await loadChartEstados();
  }catch(err){ msg.className = 'text-danger'; msg.textContent = err.message; }
});

q('#btnLogout')?.addEventListener('click', async ()=>{
  try{ await api('/api/auth/logout','POST'); }catch{}
  window.location.href = '/login.html';
});

// ----------------------
// Gestión de usuarios
// ----------------------

async function initUserMgmt(){
  await loadIdentTypes();
  await loadDepsCatalog();
  bindCreateForms();
  await loadFuncionarios();
  q('#btnReloadFuncs')?.addEventListener('click', loadFuncionarios);
  q('#tbodyFuncionarios')?.addEventListener('click', onFuncionariosAction);
}

async function loadIdentTypes(){
  const fill = (sel, items)=>{ const el=q(sel); if(!el) return; el.innerHTML = items.map(t=>`<option value="${t.id_identificacion}">${t.nombre_identificacion}</option>`).join(''); };
  try{
    const tipos = await api('/api/users/identificaciones');
    fill('#tipoIdentEmp', tipos);
    fill('#tipoIdentAdmin', tipos);
  }catch{
    const fallback = [
      { id_identificacion:1, nombre_identificacion:'C.C' },
      { id_identificacion:2, nombre_identificacion:'C.E' },
      { id_identificacion:3, nombre_identificacion:'NIT' },
      { id_identificacion:4, nombre_identificacion:'Pasaporte' }
    ];
    fill('#tipoIdentEmp', fallback);
    fill('#tipoIdentAdmin', fallback);
  }
}

function setMsg(id, text, cls){ const el=q(id); if(!el) return; el.textContent = text; el.className = `small ${cls||''}`; }

function bindCreateForms(){
  q('#formCrearEmpleado')?.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const msgId = '#msgCrearEmpleado';
    setMsg(msgId, 'Creando...', 'text-muted');
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    // parse numeric fields
    body.tipo_identificacion_id = parseInt(body.tipo_identificacion_id);
    if (body.id_dependencia) body.id_dependencia = parseInt(body.id_dependencia);
    try{
      await api('/api/admin/empleados','POST', body);
      setMsg(msgId, 'Empleado creado', 'text-success');
      e.target.reset();
      await loadFuncionarios();
    }catch(err){ setMsg(msgId, err.message || 'Error', 'text-danger'); }
  });

  q('#formCrearAdmin')?.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const msgId = '#msgCrearAdmin';
    setMsg(msgId, 'Creando...', 'text-muted');
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    body.tipo_identificacion_id = parseInt(body.tipo_identificacion_id);
    try{
      await api('/api/admin/admins','POST', body);
      setMsg(msgId, 'Administrador creado', 'text-success');
      e.target.reset();
      await loadFuncionarios();
    }catch(err){ setMsg(msgId, err.message || 'Error', 'text-danger'); }
  });
}

async function loadFuncionarios(){
  const tbody = q('#tbodyFuncionarios');
  const msg = q('#funcMsg');
  if (!tbody) return;
  msg.textContent = '';
  tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted small">Cargando...</td></tr>';
  try{
    const list = await api('/api/admin/funcionarios');
    if (!Array.isArray(list) || !list.length){
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted small">Sin registros</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(f=>renderFuncRow(f, false)).join('');
  }catch(err){
    msg.className = 'small text-danger';
    msg.textContent = err.message || 'Error al cargar';
    tbody.innerHTML = '';
  }
}

function renderFuncRow(f, editing, deps=[]){
  const id = f.id_funcionario;
  if (!editing){
    return `<tr data-id="${id}" data-depid="${f.id_dependencia||''}">
      <td>${esc(f.nombre_usuario || '')}</td>
      <td>${esc(f.email_usuario || '')}</td>
      <td>${esc(f.telefono_usuario || '')}</td>
      <td>${esc(f.tipo_usuario || '')}</td>
      <td>${esc(f.nombre_dependencia || '—')}</td>
      <td><code>${esc(f.cod_funcionario || '')}</code></td>
      <td>
        <button class="btn btn-sm btn-outline-primary act-edit">Editar</button>
      </td>
    </tr>`;
  } else {
    const depCell = (f.tipo_usuario === 'Empleado')
      ? `<select class="form-select form-select-sm" name="id_dependencia">`
        + ('<option value="">Sin asignar</option>' + (deps||[]).map(d=>`<option value="${d.id_dependencia}" ${String(f.id_dependencia||'')===String(d.id_dependencia)?'selected':''}>${esc(d.nombre_dependencia)}</option>`).join(''))
        + `</select>`
      : `<span class="text-muted small">—</span>`;
    return `<tr data-id="${id}">
      <td><input class="form-control form-control-sm" name="nombre_usuario" value="${esc(f.nombre_usuario||'')}"></td>
      <td><input class="form-control form-control-sm" name="email_usuario" type="email" value="${esc(f.email_usuario||'')}"></td>
      <td><input class="form-control form-control-sm" name="telefono_usuario" value="${esc(f.telefono_usuario||'')}"></td>
      <td>${esc(f.tipo_usuario || '')}</td>
      <td>${depCell}</td>
      <td>
        <div class="input-group input-group-sm">
          <span class="input-group-text">Clave</span>
          <input class="form-control" name="clave_funcionario" type="password" placeholder="Opcional">
        </div>
      </td>
      <td class="d-flex gap-1">
        <button class="btn btn-sm btn-success act-save">Guardar</button>
        <button class="btn btn-sm btn-secondary act-cancel">Cancelar</button>
      </td>
    </tr>`;
  }
}

async function onFuncionariosAction(e){
  const tr = e.target.closest('tr');
  if (!tr) return;
  const id = parseInt(tr.getAttribute('data-id'));
  if (e.target.classList.contains('act-edit')){
    // switch to edit mode
    const cur = rowToObj(tr);
    let deps = [];
    try{ deps = await api('/api/dependencias'); }catch{}
    tr.outerHTML = renderFuncRow(cur, true, deps);
  } else if (e.target.classList.contains('act-cancel')){
    // reload list to restore
    loadFuncionarios();
  } else if (e.target.classList.contains('act-save')){
    saveFuncionario(tr, id);
  }
}

function rowToObj(tr){
  // build object from current row contents (non-edit mode)
  const tds = tr.querySelectorAll('td');
  return {
    id_funcionario: parseInt(tr.getAttribute('data-id')),
    nombre_usuario: tds[0]?.textContent?.trim() || '',
    email_usuario: tds[1]?.textContent?.trim() || '',
    telefono_usuario: tds[2]?.textContent?.trim() || '',
    tipo_usuario: tds[3]?.textContent?.trim() || '',
    id_dependencia: tr.getAttribute('data-depid') ? parseInt(tr.getAttribute('data-depid')) : null,
    cod_funcionario: tds[5]?.textContent?.trim() || ''
  };
}

async function saveFuncionario(tr, id){
  const msg = q('#funcMsg');
  const body = {
    nombre_usuario: tr.querySelector('[name="nombre_usuario"]').value.trim(),
    email_usuario: tr.querySelector('[name="email_usuario"]').value.trim(),
    telefono_usuario: tr.querySelector('[name="telefono_usuario"]').value.trim(),
  };
  const clave = tr.querySelector('[name="clave_funcionario"]').value;
  if (clave) body.clave_funcionario = clave;
  const depSel = tr.querySelector('[name="id_dependencia"]');
  if (depSel) {
    const v = depSel.value.trim();
    body.id_dependencia = v === '' ? null : parseInt(v);
  }
  msg.className = 'small text-muted';
  msg.textContent = 'Guardando...';
  try{
    await api(`/api/admin/funcionarios/${id}`,'PUT', body);
    msg.className = 'small text-success';
    msg.textContent = 'Actualizado';
    await loadFuncionarios();
  }catch(err){
    msg.className = 'small text-danger';
    msg.textContent = err.message || 'Error al guardar';
  }
}

// Dependencias management (admin)
async function initDependenciasMgmt(){
  await loadDepsList();
  q('#formCrearDep')?.addEventListener('submit', onCrearDep);
  q('#tbodyDeps')?.addEventListener('click', onDepAction);
}

async function loadDepsCatalog(){
  const sel = q('#selDepEmp');
  if (!sel) return;
  try{
    const deps = await api('/api/dependencias');
    sel.innerHTML = '<option value="">Seleccione...</option>' + deps.map(d=>`<option value="${d.id_dependencia}">${esc(d.nombre_dependencia)}</option>`).join('');
  }catch{
    sel.innerHTML = '<option value="">Seleccione...</option>';
  }
}

async function loadDepsList(){
  const tbody = q('#tbodyDeps');
  if (!tbody) return;
  const msg = q('#msgDeps');
  msg.textContent = '';
  tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted small">Cargando...</td></tr>';
  try{
    const deps = await api('/api/admin/dependencias');
    if (!deps.length){ tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted small">Sin registros</td></tr>'; return; }
    tbody.innerHTML = deps.map(d=>renderDepRow(d,false)).join('');
  }catch(err){ msg.className='small text-danger'; msg.textContent=err.message; tbody.innerHTML=''; }
}

function renderDepRow(d, editing){
  if (!editing){
    return `<tr data-id="${d.id_dependencia}">
      <td>${d.id_dependencia}</td>
      <td>${esc(d.nombre_dependencia)}</td>
      <td><button class="btn btn-sm btn-outline-primary dep-edit">Editar</button></td>
    </tr>`;
  } else {
    return `<tr data-id="${d.id_dependencia}">
      <td>${d.id_dependencia}</td>
      <td><input class="form-control form-control-sm" name="nombre_dependencia" value="${esc(d.nombre_dependencia)}"></td>
      <td class="d-flex gap-1">
        <button class="btn btn-sm btn-success dep-save">Guardar</button>
        <button class="btn btn-sm btn-secondary dep-cancel">Cancelar</button>
      </td>
    </tr>`;
  }
}

function onDepAction(e){
  const tr = e.target.closest('tr');
  if (!tr) return;
  const id = parseInt(tr.getAttribute('data-id'));
  if (e.target.classList.contains('dep-edit')){
    const cur = { id_dependencia:id, nombre_dependencia: tr.children[1].textContent.trim() };
    tr.outerHTML = renderDepRow(cur, true);
  } else if (e.target.classList.contains('dep-cancel')){
    loadDepsList();
  } else if (e.target.classList.contains('dep-save')){
    saveDep(tr, id);
  }
}

async function onCrearDep(e){
  e.preventDefault();
  const msg = q('#msgDeps');
  msg.className='small text-muted'; msg.textContent='Creando...';
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  try{
    await api('/api/admin/dependencias','POST', body);
    msg.className='small text-success'; msg.textContent='Dependencia creada';
    e.target.reset();
    await loadDepsList();
    await loadDepsCatalog();
  }catch(err){ msg.className='small text-danger'; msg.textContent=err.message || 'Error'; }
}

async function saveDep(tr, id){
  const msg = q('#msgDeps');
  msg.className='small text-muted'; msg.textContent='Guardando...';
  const nombre = tr.querySelector('[name="nombre_dependencia"]').value.trim();
  try{
    await api(`/api/admin/dependencias/${id}`,'PUT',{ nombre_dependencia: nombre });
    msg.className='small text-success'; msg.textContent='Actualizado';
    await loadDepsList();
    await loadDepsCatalog();
  }catch(err){ msg.className='small text-danger'; msg.textContent=err.message || 'Error'; }
}


q('#btnExportCSV')?.addEventListener('click', () => {
  window.location.href = '/api/admin/exportar-pqrsd';
});

q('#btnExportPDF')?.addEventListener('click', () => {
  window.location.href = '/api/admin/exportar-pqrsd-pdf';
});

// util for escaping text when building HTML strings
function esc(s){ return String(s??'').replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }
