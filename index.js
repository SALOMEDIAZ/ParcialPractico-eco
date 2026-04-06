const express = require('express')//framework para crear servidor HTTP y rutas
const path = require('path')//para rutas de archivos
const cors = require('cors') // permite que el cliente(frontend) haga peticiones al servidor desde el navegador 
const db = require('./db-util') // importa el helper db-util.js

const app = express()//crea la aplicacion express
const PORT = process.env.PORT || 3000 // define el puerto, usa variable de entorno si existe, o 3000.

app.use(cors()) //habilita CORS para todas las rutas, lo que permite que el frontend haga peticiones al backend desde el navegador sin restricciones de origen (cross-origin)
app.use(express.json()) //hace que Express transforme JSON del cuerpo de las peticiones en req.body.

function loadUsers() {
  const d = db.load('users')
  return Array.isArray(d) ? d : []
}

function loadStores() {
  const d = db.load('stores')
  return Array.isArray(d) ? d : []
}

function loadProducts() {
  const d = db.load('products')
  return Array.isArray(d) ? d : []
}

function loadOrders() {
  const d = db.load('orders')
  return Array.isArray(d) ? d : []
}

function loadCarts() {
  const d = db.load('carts')
  return Array.isArray(d) ? d : []
}//cada funcion usa db.load, q si no devuelve un array, devuelve una [], evita errores si el json esta vacio 
function saveUsers(x) {
  db.save('users', x)
}

function saveStores(x) {
  db.save('stores', x)
}

function saveProducts(x) {
  db.save('products', x)
}

function saveOrders(x) {
  db.save('orders', x)
}

function saveCarts(x) {
  db.save('carts', x)
}//cada uno manda la coleccioin correcta a db.save para centralizar el nombre de archivo y hacer el código más limpio.
function publicUser(u) {
  return { id: u.id, email: u.email, role: u.role, storeId: u.storeId }
}// crea un objecto con los datos del usuario  que devuelven campos publico omitiendo el password
function userFromHeader(req) {
  const id = req.headers['x-user-id']
  if (!id) return null
  return loadUsers().find((u) => String(u.id) === String(id)) || null
}//lee el id del usuario desde el header 'x-user-id', si no existe, devuelve null, si existe, busca el usuario en la base de datos y lo devuelve, o null si no se encuentra.
function requireRole(role) {
  return (req, res, next) => {
    const u = userFromHeader(req)
    if (!u) return res.status(401).json({ message: 'inicia sesión' })
    if (u.role !== role) return res.status(403).json({ message: 'no permitido' })
    req.me = u
    next()
  }
}//devuelve un middleware que valida la sesion y la valida el rol exacto y si pasa guarda al usuario en req.me para usarlo mas tarde

function findStore(id) {
  return loadStores().find((s) => s.id === id)
}

function findProduct(id) {
  return loadProducts().find((p) => p.id === id)
}

function productsOfStore(storeId) {
  return loadProducts().filter((p) => p.storeId === storeId)
}//findStore busca una tienda por id,findProduct busca producto por id y productsOfStore devuelve un array con los productos de una tienda específica, filtrando por storeId.

function getOrCreateCart(userId) {
  const carts = loadCarts()
  let row = carts.find((c) => c.userId === userId)
  if (!row) {
    row = { userId, items: [] }
    carts.push(row)
    saveCarts(carts)
  }
  return row
}//Busca carrito del usuario.Si no existe, crea uno nuevo con items: [] y lo guarda. Devuelve siempre el carrito del usuario.

function saveCartRow(row) {
  const carts = loadCarts()
  const i = carts.findIndex((c) => c.userId === row.userId)
  if (i >= 0) carts[i] = row
  else carts.push(row)
  saveCarts(carts)
}//Actualiza o agrega el carrito en carts.json.


function lineasCarrito(cart) {
  const lines = []
  for (const { productId, quantity } of cart.items) {
    if (quantity < 1) continue
    const p = findProduct(productId)
    if (!p) continue
    const st = findStore(p.storeId)
    if (!st || !st.open) continue
    lines.push({
      productId: p.id,
      storeId: p.storeId,
      name: p.name,
      price: p.price,
      quantity,
    })
  }
  return lines
}//construye un array de líneas del carrito con los datos completos del producto, filtrando por cantidad > 0, producto existente y tienda abierta.

function nextOrderId() {
  const orders = loadOrders()
  const nums = orders.map((o) => Number(o.id)).filter((n) => Number.isFinite(n))
  const m = nums.length ? Math.max(...nums) : 0
  return m + 1
}//genera un nuevo id para ordenes, tomando el máximo id numérico actual y sumando 1, asegurando que los ids sean únicos y secuenciales.

// --- Auth ---
app.post('/auth/login', (req, res) => {
  const emailRaw = (req.body && req.body.email) || ''
  const passRaw = (req.body && req.body.password) || ''
  const email = String(emailRaw).trim().toLowerCase()
  const password = String(passRaw).trim()
  if (!email || !password) {
    return res.status(400).json({ message: 'email y contraseña obligatorios' })
  }
  const u = loadUsers().find((x) => String(x.email || '').trim().toLowerCase() === email)
  const passOk = u && String(u.password || '').trim() === password
  if (!u || !passOk) {
    return res.status(401).json({ message: 'credenciales incorrectas' })
  }
  res.json({ user: publicUser(u) })
})

app.post('/auth/registro', (req, res) => {
  const email = String((req.body && req.body.email) || '')
    .trim()
    .toLowerCase()
  const password = String((req.body && req.body.password) || '').trim()
  if (!email || !password) {
    return res.status(400).json({ message: 'email y contraseña obligatorios' })
  }
  const users = loadUsers()
  if (users.some((x) => String(x.email || '').trim().toLowerCase() === email)) {
    return res.status(409).json({ message: 'ese email ya existe' })
  }
  const id = `u${Date.now()}`
  const u = { id, email, password, role: 'consumidor' }
  users.push(u)
  saveUsers(users)
  res.status(201).json({ user: publicUser(u) })
})

// --- Tiendas (público) ---
app.get('/stores', (_req, res) => {
  const list = loadStores()
    .filter((s) => s.open)
    .map(({ id, name, description, open }) => ({ id, name, description, open }))
  res.json(list)
})//Devuelve solo tiendas abiertas. Retorna solo campos públicos de la tienda.

app.get('/stores/:id', (req, res) => {
  const store = findStore(req.params.id)
  if (!store || !store.open) {
    return res.status(404).json({ message: 'tienda no encontrada o cerrada' })
  }
  res.json({
    id: store.id,
    name: store.name,
    description: store.description,
    open: store.open,
  })
})//Busca tienda por ID.Si no existe o está cerrada, devuelve 404.Si está abierta, devuelve sus datos.

app.get('/stores/:id/products', (req, res) => {
  const store = findStore(req.params.id)
  if (!store || !store.open) {
    return res.status(404).json({ message: 'tienda no encontrada o cerrada' })
  }
  res.json(productsOfStore(store.id))
})

// --- Carrito ---
app.get('/cart', requireRole('consumidor'), (req, res) => {
  const cart = getOrCreateCart(req.me.id)
  const items = lineasCarrito(cart)
  const total = items.reduce((s, l) => s + l.price * l.quantity, 0)
  res.json({ items, total })
})//Requiere rol consumidor.Obtiene carrito del usuario.Convierte a líneas válidas.Calcula total.

app.post('/cart/items', requireRole('consumidor'), (req, res) => {
  const { productId, quantity = 1 } = req.body || {}
  if (!productId) return res.status(400).json({ message: 'falta productId' })
  const p = findProduct(productId)
  if (!p) return res.status(404).json({ message: 'producto no existe' })
  const st = findStore(p.storeId)
  if (!st || !st.open) return res.status(400).json({ message: 'tienda cerrada' })
  const cart = getOrCreateCart(req.me.id)
  const q = Math.max(1, parseInt(String(quantity), 10) || 1)
  const ex = cart.items.find((i) => i.productId === productId)
  if (ex) ex.quantity += q
  else cart.items.push({ productId, quantity: q })
  saveCartRow(cart)
  const items = lineasCarrito(cart)
  const total = items.reduce((s, l) => s + l.price * l.quantity, 0)
  res.json({ items, total })
})

app.patch('/cart/items/:productId', requireRole('consumidor'), (req, res) => {
  const { quantity } = req.body || {}
  const q = parseInt(String(quantity), 10)
  if (Number.isNaN(q) || q < 0) return res.status(400).json({ message: 'cantidad inválida' })
  const cart = getOrCreateCart(req.me.id)
  const idx = cart.items.findIndex((i) => i.productId === req.params.productId)
  if (idx === -1) return res.status(404).json({ message: 'no está en el carrito' })
  if (q === 0) cart.items.splice(idx, 1)
  else cart.items[idx].quantity = q
  saveCartRow(cart)
  const items = lineasCarrito(cart)
  const total = items.reduce((s, l) => s + l.price * l.quantity, 0)
  res.json({ items, total })
})//Cambia la cantidad de un producto ya en el carrito.Si la cantidad es 0, elimina el item.Si el item no existe, devuelve 404.

app.delete('/cart', requireRole('consumidor'), (req, res) => {
  const cart = getOrCreateCart(req.me.id)
  cart.items = []
  saveCartRow(cart)
  res.json({ items: [], total: 0 })
})//Vacía el carrito del usuario.


// --- Órdenes consumidor ---
app.get('/orders/mine', requireRole('consumidor'), (req, res) => {
  const mine = loadOrders()
    .filter((o) => o.userId === req.me.id)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  res.json(mine)
})

app.post('/orders', requireRole('consumidor'), (req, res) => {
  const { paymentMethod, address } = req.body || {}
  if (!paymentMethod || !String(address || '').trim()) {
    return res.status(400).json({ message: 'pago y dirección obligatorios' })
  }
  const cart = getOrCreateCart(req.me.id)
  const lines = []
  for (const { productId, quantity } of cart.items) {
    if (quantity < 1) continue
    const p = findProduct(productId)
    if (!p) continue
    const st = findStore(p.storeId)
    if (!st || !st.open) continue
    lines.push({ productId: p.id, name: p.name, price: p.price, quantity })
  }
  if (lines.length === 0) {
    return res.status(400).json({ message: 'carrito vacío o productos no disponibles' })
  }
  const storeIds = [...new Set(lines.map((l) => findProduct(l.productId).storeId))]
  if (storeIds.length > 1) {
    return res.status(400).json({
      message: 'solo una tienda por orden; vacía el carrito y usa una sola tienda',
    })
  }
  const storeId = storeIds[0]
  const order = {
    id: nextOrderId(),
    userId: req.me.id,
    storeId,
    items: lines,
    paymentMethod: String(paymentMethod),
    address: String(address).trim(),
    status: 'pendiente',
    driverId: null,
    createdAt: new Date().toISOString(),
  }
  const orders = loadOrders()
  orders.push(order)
  saveOrders(orders)
  cart.items = []
  saveCartRow(cart)
  res.status(201).json(order)
})

// --- Admin tienda ---
app.get('/admin/store', requireRole('tienda'), (req, res) => {
  const sid = req.me.storeId
  if (!sid) return res.status(400).json({ message: 'sin tienda' })
  const store = findStore(sid)
  if (!store) return res.status(404).json({ message: 'tienda no encontrada' })
  res.json({
    id: store.id,
    name: store.name,
    description: store.description,
    open: store.open,
  })
})

app.patch('/admin/store', requireRole('tienda'), (req, res) => {
  const stores = loadStores()
  const store = stores.find((s) => s.id === req.me.storeId)
  if (!store) return res.status(404).json({ message: 'tienda no encontrada' })
  const { open, name, description } = req.body || {}
  if (typeof open === 'boolean') store.open = open
  if (typeof name === 'string' && name.trim()) store.name = name.trim()
  if (typeof description === 'string') store.description = description.trim()
  saveStores(stores)
  res.json({
    id: store.id,
    name: store.name,
    description: store.description,
    open: store.open,
  })
})

app.get('/admin/products', requireRole('tienda'), (req, res) => {
  res.json(productsOfStore(req.me.storeId))
})

app.post('/admin/products', requireRole('tienda'), (req, res) => {
  const { name, price, description = '' } = req.body || {}
  if (!name || price == null) return res.status(400).json({ message: 'nombre y precio obligatorios' })
  const num = Number(price)
  if (Number.isNaN(num) || num < 0) return res.status(400).json({ message: 'precio inválido' })
  const id = `p${Date.now()}`
  const p = {
    id,
    storeId: req.me.storeId,
    name: String(name).trim(),
    price: num,
    description: String(description || '').trim(),
  }
  const products = loadProducts()
  products.push(p)
  saveProducts(products)
  res.status(201).json(p)
})

// --- Repartidor ---
function ordenConTienda(o) {
  const st = findStore(o.storeId)
  return { ...o, storeName: st ? st.name : '' }
}

app.get('/repartidor/orders/disponibles', requireRole('repartidor'), (_req, res) => {
  const list = loadOrders()
    .filter((o) => o.status === 'pendiente' && !o.driverId)
    .map(ordenConTienda)
  res.json(list)
})

app.get('/repartidor/orders/:id', requireRole('repartidor'), (req, res) => {
  const o = loadOrders().find((x) => String(x.id) === String(req.params.id))
  if (!o) return res.status(404).json({ message: 'orden no encontrada' })
  res.json(ordenConTienda(o))
})

app.post('/repartidor/orders/:id/aceptar', requireRole('repartidor'), (req, res) => {
  const orders = loadOrders()
  const o = orders.find((x) => String(x.id) === String(req.params.id))
  if (!o) return res.status(404).json({ message: 'orden no encontrada' })
  if (o.status !== 'pendiente' || o.driverId) {
    return res.status(400).json({ message: 'orden ya no disponible' })
  }
  o.driverId = req.me.id
  o.status = 'asignada'
  saveOrders(orders)
  res.json(ordenConTienda(o))
})

app.get('/repartidor/orders/mias/aceptadas', requireRole('repartidor'), (req, res) => {
  const list = loadOrders()
    .filter((o) => o.driverId === req.me.id && o.status === 'asignada')
    .map(ordenConTienda)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  res.json(list)
})

// Página índice y archivos estáticos al final (las rutas API tienen prioridad)
app.get('/', (_req, res) => {
  res.type('html').send(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Parcial — ecosistemas</title>
  <style>
    *{box-sizing:border-box} body{margin:0;min-height:100vh;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;padding:24px}
    .box{max-width:420px;width:100%;background:#fff;border-radius:16px;padding:28px 26px;box-shadow:0 4px 24px rgba(15,23,42,.08);border:1px solid #e2e8f0}
    h1{margin:0 0 6px;font-size:1.35rem;letter-spacing:-.02em}
    p{margin:0 0 20px;color:#64748b;font-size:.9rem;line-height:1.45}
    a{display:block;text-decoration:none;padding:12px 14px;border-radius:10px;font-weight:600;font-size:.92rem;margin-bottom:10px;transition:transform .05s,box-shadow .15s}
    a:active{transform:scale(.98)}
    .c{background:linear-gradient(125deg,#4f46e5,#312e81);color:#fff;box-shadow:0 4px 14px rgba(79,70,229,.35)}
    .c:hover{filter:brightness(1.05)}
    .t{background:linear-gradient(125deg,#059669,#065f46);color:#fff;box-shadow:0 4px 14px rgba(5,150,105,.3)}
    .t:hover{filter:brightness(1.05)}
    .r{background:linear-gradient(125deg,#2563eb,#1e3a8a);color:#fff;box-shadow:0 4px 14px rgba(37,99,235,.3)}
    .r:hover{filter:brightness(1.05)}
  </style></head><body>
  <div class="box">
    <h1>Parcial — 3 apps</h1>
    <p>Elegí qué cliente abrir. El servidor debe estar en marcha (<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;font-size:.85em">npm start</code>).</p>
    <a class="c" href="/consumidor/">Consumidor</a>
    <a class="t" href="/tienda/">Tienda (admin)</a>
    <a class="r" href="/repartidor/">Repartidor</a>
  </div>
  </body></html>`)
})

app.use('/consumidor', express.static(path.join(__dirname, 'consumidor_app')))
app.use('/tienda', express.static(path.join(__dirname, 'tienda_app')))
app.use('/repartidor', express.static(path.join(__dirname, 'repartidor_app')))

app.listen(PORT, () => {
  console.log(`Servidor http://localhost:${PORT}`)
})
