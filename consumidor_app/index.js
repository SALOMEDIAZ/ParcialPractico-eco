const KEY = 'parcial_user_consumidor'

let loginSection
let appSection
let userBar
let loginMsg
let appMsg

let tiendaActualId = null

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
  if (name === 'tiendas') {
    document.getElementById('view-tiendas').classList.remove('hidden')
    tiendaActualId = null
    loadTiendas()
  }
  if (name === 'tienda') {
    document.getElementById('view-tienda').classList.remove('hidden')
  }
  if (name === 'carrito') {
    document.getElementById('view-carrito').classList.remove('hidden')
    loadCarrito()
  }
  if (name === 'checkout') {
    document.getElementById('view-checkout').classList.remove('hidden')
    loadCheckoutResumen()
  }
  if (name === 'ordenes') {
    document.getElementById('view-ordenes').classList.remove('hidden')
    loadOrdenes()
  }
}

function refreshShell() {
  if (!loginSection || !appSection) return
  const u = getUser()
  if (!u) {
    loginSection.classList.remove('hidden')
    appSection.classList.add('hidden')
    return
  }
  loginSection.classList.add('hidden')
  appSection.classList.remove('hidden')
  if (userBar) userBar.textContent = `Conectado: ${u.email}`
  showView('tiendas')
}

async function doLogin() {
  const emailEl = document.getElementById('c-email')
  const passEl = document.getElementById('c-password')
  const email = (emailEl && emailEl.value.trim()) || ''
  const password = (passEl && passEl.value.trim()) || ''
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
    if (data.user.role !== 'consumidor') {
      showMsg(loginMsg, 'Esta app es solo para consumidor', false)
      return
    }
    if (!safeSetUser(data.user, () => showMsg(loginMsg, 'No se pudo guardar la sesión (¿ventana privada?).', false))) return
    showMsg(loginMsg, '', true)
    refreshShell()
  } catch (e) {
    showMsg(
      loginMsg,
      e.message ||
        'No se pudo conectar. Abrí http://localhost:3000/consumidor/ con npm start en la carpeta del proyecto.',
      false
    )
  }
}

async function doRegistro() {
  const emailEl = document.getElementById('c-email')
  const passEl = document.getElementById('c-password')
  const email = (emailEl && emailEl.value.trim()) || ''
  const password = (passEl && passEl.value.trim()) || ''
  showMsg(loginMsg, 'Registrando…', true)
  try {
    const data = await api('/auth/registro', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuth: true,
    })
    if (!data.user) {
      showMsg(loginMsg, 'Respuesta inválida del servidor', false)
      return
    }
    if (!safeSetUser(data.user, () => showMsg(loginMsg, 'No se pudo guardar la sesión.', false))) return
    showMsg(loginMsg, '', true)
    refreshShell()
  } catch (e) {
    showMsg(loginMsg, e.message, false)
  }
}

function wireEvents() {
  loginSection = document.getElementById('login-section')
  appSection = document.getElementById('app-section')
  userBar = document.getElementById('user-bar')
  loginMsg = document.getElementById('login-msg')
  appMsg = document.getElementById('app-msg')

  const loginForm = document.getElementById('login-form')
  if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault()
      doLogin()
    })
  }

  const btnReg = document.getElementById('btn-registro')
  if (btnReg) {
    btnReg.addEventListener('click', function () {
      doRegistro()
    })
  }

  const salir = document.getElementById('btn-salir')
  if (salir) {
    salir.addEventListener('click', function () {
      setUser(null)
      refreshShell()
    })
  }

  document.querySelectorAll('.nav button[data-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showView(btn.getAttribute('data-view'))
    })
  })

  const volver = document.getElementById('btn-volver-tiendas')
  if (volver) {
    volver.addEventListener('click', function () {
      showView('tiendas')
    })
  }

  const confirmOrden = document.getElementById('btn-confirmar-orden')
  if (confirmOrden) {
    confirmOrden.addEventListener('click', async function () {
      const el = document.getElementById('checkout-msg')
      const paymentMethod = document.getElementById('pay-method').value
      const address = document.getElementById('pay-address').value.trim()
      showMsg(el, '', true)
      try {
        await api('/orders', {
          method: 'POST',
          body: JSON.stringify({ paymentMethod, address }),
        })
        showMsg(el, 'Orden creada', true)
        document.getElementById('pay-address').value = ''
        showView('ordenes')
      } catch (e) {
        showMsg(el, e.message, false)
      }
    })
  }

  refreshShell()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', wireEvents)
} else {
  wireEvents()
}

async function loadTiendas() {
  showMsg(appMsg, '', true)
  try {
    const stores = await api('/stores')
    const el = document.getElementById('lista-tiendas')
    el.innerHTML = stores
      .map(
        (s) =>
          `<div class="card"><strong>${s.name}</strong><p class="muted">${s.description}</p>
          <button type="button" class="open-tienda" data-id="${s.id}">Ver productos</button></div>`
      )
      .join('')
    el.querySelectorAll('.open-tienda').forEach((b) => {
      b.addEventListener('click', () => openTienda(b.getAttribute('data-id')))
    })
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

async function openTienda(id) {
  tiendaActualId = id
  showMsg(appMsg, '', true)
  try {
    const store = await api('/stores/' + encodeURIComponent(id))
    const products = await api('/stores/' + encodeURIComponent(id) + '/products')
    document.getElementById('tienda-nombre').textContent = store.name
    document.getElementById('tienda-desc').textContent = store.description
    const el = document.getElementById('lista-productos')
    el.innerHTML = products
      .map(
        (p) =>
          `<div class="card"><strong>${p.name}</strong> — ${money(p.price)}
          <p class="muted">${p.description || ''}</p>
          <button type="button" class="add-cart" data-id="${p.id}">Al carrito</button></div>`
      )
      .join('')
    el.querySelectorAll('.add-cart').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/cart/items', {
            method: 'POST',
            body: JSON.stringify({ productId: b.getAttribute('data-id'), quantity: 1 }),
          })
          showMsg(appMsg, 'Agregado al carrito', true)
        } catch (err) {
          showMsg(appMsg, err.message, false)
        }
      })
    })
    showView('tienda')
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

async function loadCarrito() {
  showMsg(appMsg, '', true)
  try {
    const data = await api('/cart')
    const el = document.getElementById('carrito-contenido')
    if (!data.items.length) {
      el.innerHTML = '<p class="muted">Vacío</p>'
      return
    }
    let html = '<table><thead><tr><th>Producto</th><th>Precio</th><th>Cant.</th><th></th></tr></thead><tbody>'
    for (const l of data.items) {
      html += `<tr>
        <td>${l.name}</td>
        <td>${money(l.price)}</td>
        <td><input type="number" min="0" class="qty" data-pid="${l.productId}" value="${l.quantity}" style="width:64px"/></td>
        <td><button type="button" class="upd-qty" data-pid="${l.productId}">Actualizar</button></td>
      </tr>`
    }
    html += `</tbody></table><p><strong>Total:</strong> ${money(data.total)}</p>
      <button type="button" id="vaciar-carrito">Vaciar carrito</button>`
    el.innerHTML = html
    el.querySelectorAll('.upd-qty').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.getAttribute('data-pid')
        const input = el.querySelector('.qty[data-pid="' + pid + '"]')
        const q = parseInt(input.value, 10) || 0
        try {
          await api('/cart/items/' + encodeURIComponent(pid), {
            method: 'PATCH',
            body: JSON.stringify({ quantity: q }),
          })
          loadCarrito()
        } catch (err) {
          showMsg(appMsg, err.message, false)
        }
      })
    })
    const vaciar = document.getElementById('vaciar-carrito')
    if (vaciar) {
      vaciar.addEventListener('click', async () => {
        try {
          await api('/cart', { method: 'DELETE' })
          loadCarrito()
        } catch (err) {
          showMsg(appMsg, err.message, false)
        }
      })
    }
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}

async function loadCheckoutResumen() {
  const el = document.getElementById('checkout-msg')
  showMsg(el, '', true)
  try {
    const data = await api('/cart')
    const box = document.createElement('div')
    box.className = 'card'
    if (!data.items.length) {
      box.innerHTML = '<p class="muted">No hay nada en el carrito.</p>'
    } else {
      box.innerHTML =
        '<p><strong>Resumen</strong></p><ul>' +
        data.items.map((l) => `<li>${l.name} × ${l.quantity} — ${money(l.price * l.quantity)}</li>`).join('') +
        `</ul><p><strong>Total:</strong> ${money(data.total)}</p>`
    }
    const prev = document.getElementById('checkout-resumen')
    if (prev) prev.remove()
    box.id = 'checkout-resumen'
    const checkout = document.getElementById('view-checkout')
    const h2 = checkout.querySelector('h2')
    h2.insertAdjacentElement('afterend', box)
  } catch (e) {
    showMsg(el, e.message, false)
  }
}

async function loadOrdenes() {
  showMsg(appMsg, '', true)
  try {
    const orders = await api('/orders/mine')
    const el = document.getElementById('lista-ordenes')
    if (!orders.length) {
      el.innerHTML = '<p class="muted">Sin órdenes aún.</p>'
      return
    }
    el.innerHTML = orders
      .map((o) => {
        const lines = o.items.map((i) => `<li>${i.name} × ${i.quantity} — ${money(i.price * i.quantity)}</li>`).join('')
        return `<div class="card"><strong>Orden #${o.id}</strong> — ${o.status}
          <p class="muted">${new Date(o.createdAt).toLocaleString('es-CO')}</p>
          <p>Pago: ${o.paymentMethod}. Envío: ${o.address}</p>
          <ul>${lines}</ul></div>`
      })
      .join('')
  } catch (e) {
    showMsg(appMsg, e.message, false)
  }
}
