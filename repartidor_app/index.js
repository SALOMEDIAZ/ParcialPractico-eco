const KEY = 'parcial_user_repartidor'

const loginSection = document.getElementById('login-section')
const appSection = document.getElementById('app-section')
const userBar = document.getElementById('user-bar')
const loginMsg = document.getElementById('login-msg')
const appMsg = document.getElementById('app-msg')

let ordenActualId = null
let pollTimer = null

function money(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
}

function getUser() {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function setUser(u) {
  if (u) sessionStorage.setItem(KEY, JSON.stringify(u))
  else sessionStorage.removeItem(KEY)
}

function safeSetUser(u, onErr) {
  try {
    setUser(u)
    return true
  } catch (err) {
    onErr(err)
    return false
  }
}

function headersJson(omitUserHeader) {
  const h = { 'Content-Type': 'application/json' }
  if (!omitUserHeader) {
    const u = getUser()
    if (u && u.id) h['x-user-id'] = String(u.id)
  }
  return h
}

function apiUrl(path) {
  const p = path.startsWith('/') ? path : '/' + path
  return `${window.location.origin}${p}`
}

async function api(path, options = {}) {
  const { skipAuth, headers: extraHeaders, ...fetchOpts } = options
  const res = await fetch(apiUrl(path), {
    ...fetchOpts,
    credentials: 'same-origin',
    headers: {
      ...headersJson(skipAuth === true),
      ...(extraHeaders || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message || res.statusText || 'Error de red')
  return data
}

function showMsg(el, text, ok) {
  if (!el) return
  el.textContent = text || ''
  el.classList.remove('ok', 'err')
  if (text) el.classList.add(ok ? 'ok' : 'err')
}

function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'))
  if (name === 'disponibles') {
    document.getElementById('view-disponibles').classList.remove('hidden')
    startPoll()
    loadDisponibles()
  }
  if (name === 'detalle') {
    document.getElementById('view-detalle').classList.remove('hidden')
  }
  if (name === 'mias') {
    stopPoll()
    document.getElementById('view-mias').classList.remove('hidden')
    loadMias()
  }
}

function startPoll() {
  stopPoll()
  pollTimer = setInterval(loadDisponibles, 8000)
}

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function refreshShell() {
  const u = getUser()
  if (!u) {
    stopPoll()
    loginSection.classList.remove('hidden')
    appSection.classList.add('hidden')
    return
  }
  loginSection.classList.add('hidden')
  appSection.classList.remove('hidden')
  userBar.textContent = `Conectado: ${u.email}`
  showView('disponibles')
}

document.getElementById('btn-login').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim()
  const password = document.getElementById('password').value.trim()
  showMsg(loginMsg, 'Entrando…', true)
  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    })
    if (!data.user) {
      showMsg(loginMsg, 'Respuesta inválida del servidor', false)
      return
    }
    if (data.user.role !== 'repartidor') {
      showMsg(loginMsg, 'Esta app es solo para repartidor', false)
      return
    }
    if (!safeSetUser(data.user, () => showMsg(loginMsg, 'No se pudo guardar la sesión.', false))) return
    showMsg(loginMsg, '', true)
    refreshShell()
  } catch (e) {
    showMsg(loginMsg, e.message || '¿Abrís la app con http://localhost:3000/repartidor/ y tenés npm start?', false)
  }
})

document.getElementById('btn-salir').addEventListener('click', () => {
  setUser(null)
  refreshShell()
})

document.querySelectorAll('.nav button[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.getAttribute('data-view')))
})

async function loadDisponibles() {
  if (!getUser()) return
  const view = document.getElementById('view-disponibles')
  try {
    const orders = await api('/repartidor/orders/disponibles')
    if (view.classList.contains('hidden')) return
    const el = document.getElementById('lista-disponibles')
    if (!orders.length) {
      el.innerHTML = '<p class="muted">No hay órdenes disponibles.</p>'
      return
    }
    el.innerHTML = orders
      .map((o) => {
        const sub = o.items.reduce((s, i) => s + i.price * i.quantity, 0)
        return `<div class="card"><strong>#${o.id}</strong> ${o.storeName || ''}
          <p class="muted">${new Date(o.createdAt).toLocaleString('es-CO')}</p>
          <p>${money(sub)}</p>
          <button type="button" class="ver-orden" data-id="${o.id}">Ver detalle</button></div>`
      })
      .join('')
    el.querySelectorAll('.ver-orden').forEach((b) => {
      b.addEventListener('click', () => openDetalle(b.getAttribute('data-id')))
    })
  } catch (e) {
    if (!view.classList.contains('hidden')) showMsg(appMsg, e.message, false)
  }
}

async function openDetalle(id) {
  ordenActualId = id
  showMsg(document.getElementById('detalle-msg'), '', true)
  try {
    const o = await api('/repartidor/orders/' + encodeURIComponent(id))
    const sub = o.items.reduce((s, i) => s + i.price * i.quantity, 0)
    const lines = o.items.map((i) => `<li>${i.name} × ${i.quantity} — ${money(i.price * i.quantity)}</li>`).join('')
    document.getElementById('detalle-contenido').innerHTML = `
      <p><strong>Tienda:</strong> ${o.storeName || ''}</p>
      <p><strong>Estado:</strong> ${o.status}</p>
      <p><strong>Pago:</strong> ${o.paymentMethod}</p>
      <p><strong>Dirección:</strong> ${o.address}</p>
      <ul>${lines}</ul>
      <p><strong>Total:</strong> ${money(sub)}</p>`
    const btn = document.getElementById('btn-aceptar')
    btn.disabled = o.status !== 'pendiente' || o.driverId
    showView('detalle')
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

document.getElementById('btn-volver-lista').addEventListener('click', () => showView('disponibles'))

document.getElementById('btn-aceptar').addEventListener('click', async () => {
  const el = document.getElementById('detalle-msg')
  showMsg(el, '', true)
  if (!ordenActualId) return
  try {
    await api('/repartidor/orders/' + encodeURIComponent(ordenActualId) + '/aceptar', { method: 'POST', body: '{}' })
    showMsg(el, 'Orden aceptada', true)
    showView('mias')
  } catch (e) {
    showMsg(el, e.message, false)
  }
})

async function loadMias() {
  showMsg(appMsg, '', true)
  try {
    const orders = await api('/repartidor/orders/mias/aceptadas')
    const el = document.getElementById('lista-mias')
    if (!orders.length) {
      el.innerHTML = '<p class="muted">Aún no aceptaste ninguna.</p>'
      return
    }
    el.innerHTML = orders
      .map((o) => {
        const sub = o.items.reduce((s, i) => s + i.price * i.quantity, 0)
        return `<div class="card"><strong>#${o.id}</strong> ${o.storeName || ''}
          <p>${o.address}</p>
          <p>${money(sub)}</p>
          <button type="button" class="ver-orden-m" data-id="${o.id}">Ver detalle</button></div>`
      })
      .join('')
    el.querySelectorAll('.ver-orden-m').forEach((b) => {
      b.addEventListener('click', () => openDetalle(b.getAttribute('data-id')))
    })
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

refreshShell()
