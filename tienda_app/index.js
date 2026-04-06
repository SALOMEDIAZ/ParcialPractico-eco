const KEY = 'parcial_user_tienda'

const loginSection = document.getElementById('login-section')
const appSection = document.getElementById('app-section')
const userBar = document.getElementById('user-bar')
const loginMsg = document.getElementById('login-msg')
const appMsg = document.getElementById('app-msg')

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
  if (name === 'panel') {
    document.getElementById('view-panel').classList.remove('hidden')
    loadPanel()
  }
  if (name === 'productos') {
    document.getElementById('view-productos').classList.remove('hidden')
    loadProductos()
  }
}

function refreshShell() {
  const u = getUser()
  if (!u) {
    loginSection.classList.remove('hidden')
    appSection.classList.add('hidden')
    return
  }
  loginSection.classList.add('hidden')
  appSection.classList.remove('hidden')
  userBar.textContent = `Conectado: ${u.email}`
  showView('panel')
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
    if (data.user.role !== 'tienda') {
      showMsg(loginMsg, 'Esta app es solo para administrador de tienda', false)
      return
    }
    if (!safeSetUser(data.user, () => showMsg(loginMsg, 'No se pudo guardar la sesión.', false))) return
    showMsg(loginMsg, '', true)
    refreshShell()
  } catch (e) {
    showMsg(loginMsg, e.message || '¿Abrís la app con http://localhost:3000/tienda/ y tenés npm start?', false)
  }
})

document.getElementById('btn-salir').addEventListener('click', () => {
  setUser(null)
  refreshShell()
})

document.querySelectorAll('.nav button[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.getAttribute('data-view')))
})

let storeCache = null

async function loadPanel() {
  showMsg(appMsg, '', true)
  try {
    const store = await api('/admin/store')
    storeCache = store
    const el = document.getElementById('panel-info')
    el.innerHTML = `<p><strong>${store.name}</strong></p>
      <p>${store.description}</p>
      <p>Estado: <strong>${store.open ? 'Abierta' : 'Cerrada'}</strong> para pedidos</p>`
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

document.getElementById('btn-toggle-open').addEventListener('click', async () => {
  if (!storeCache) return
  showMsg(appMsg, '', true)
  try {
    const store = await api('/admin/store', {
      method: 'PATCH',
      body: JSON.stringify({ open: !storeCache.open }),
    })
    storeCache = store
    showMsg(appMsg, 'Guardado', true)
    loadPanel()
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
})

async function loadProductos() {
  showMsg(appMsg, '', true)
  try {
    const list = await api('/admin/products')
    const el = document.getElementById('lista-productos')
    el.innerHTML = list
      .map(
        (p) =>
          `<div class="card"><strong>${p.name}</strong> — ${money(p.price)}
          <p class="muted">${p.description || ''}</p></div>`
      )
      .join('')
    if (!list.length) el.innerHTML = '<p class="muted">Sin productos.</p>'
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

document.getElementById('btn-crear-producto').addEventListener('click', async () => {
  const name = document.getElementById('p-nombre').value.trim()
  const price = document.getElementById('p-precio').value
  const description = document.getElementById('p-desc').value.trim()
  showMsg(appMsg, '', true)
  try {
    await api('/admin/products', {
      method: 'POST',
      body: JSON.stringify({ name, price: Number(price), description }),
    })
    document.getElementById('p-nombre').value = ''
    document.getElementById('p-precio').value = ''
    document.getElementById('p-desc').value = ''
    showMsg(appMsg, 'Producto creado', true)
    loadProductos()
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
})

refreshShell()
