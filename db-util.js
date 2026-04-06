const fs = require('fs') //modulo de node para trabajas con archivos
const path = require('path')//construye rutas seguras entre plataformas

const DB_DIR = path.join(__dirname, 'db') //__dirname es la ruta del directorio actual, se une con 'db' para crear la ruta completa a la carpeta de la base de datos

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true })
}//verifica si la carpeta 'db' existe, si no existe, la crea
module.exports = {
  save(collection, data) {
    const filePath = path.join(DB_DIR, `${collection}.json`)
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8')//construye el filepath como db/<collection>.json
  },//guarda los datos en un archivo JSON dentro de la carpeta 'db', y los guarda con el nombre del archivo de la colección

  load(collection) {
    const filePath = path.join(DB_DIR, `${collection}.json`)
    if (!fs.existsSync(filePath)) {
      return null
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  },//carga los datos desde un archivo JSON dentro de la carpeta 'db', si el archivo no existe, devuelve null, de lo contrario, devuelve los datos parseados como un objeto JavaScript
}
