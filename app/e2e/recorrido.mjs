// Recorrido completo en un móvil Android simulado, con datos ficticios.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const URL = process.env.URL ?? 'http://localhost:4173/patronus/'
const PUB = process.env.PATRONUS_PUB
const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await navegador.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', locale: 'es-ES', timezoneId: 'Europe/Madrid' })
const p = await ctx.newPage()
const errores = []
p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
const abrir = async (t) => { const d = p.locator('details.bloque', { has: p.locator('summary', { hasText: t }) }); if (!(await d.evaluate((e) => e.open))) await d.locator('summary').click() }
const foto = (n) => p.screenshot({ path: `/tmp/shots/${n}.png`, fullPage: false })
const t0 = Date.now()
await p.goto(URL)
await p.getByRole('button', { name: 'Entendido, elegir PIN' }).click()
const pin = async () => { for (const d of '20481357') await p.locator('.teclado button', { hasText: new RegExp(`^${d}$`) }).click(); await p.getByRole('button', { name: /Aceptar|Desbloquear/ }).click() }
await pin(); await pin()
await p.getByText('Estoy de guardia').waitFor()
console.log('configuración (PBKDF2 600k) en', Date.now() - t0, 'ms')
await p.getByText('Estoy de guardia').click()
await foto('01-inicio')
// Alta rápida
const t1 = Date.now(); let toques = 0
await p.getByRole('button', { name: '+ Alta rápida' }).click(); toques++
await p.locator('input[inputmode=numeric]').first().fill('5521')
await p.locator('.campo', { hasText: 'Nombre' }).locator('input').first().fill('Ficticio')
await p.locator('.campo', { hasText: 'Apellidos' }).locator('input').fill('Pruebas Inventado')
await p.getByRole('button', { name: 'Otra dependencia…' }).click(); toques++
await p.getByRole('dialog').getByRole('button', { name: 'Comisaría de Sants-Montjuïc' }).click(); toques++
await p.getByRole('button', { name: 'Elegir delito' }).click(); toques++
await p.locator('.hoja input').fill('robo con viol')
await foto('02-hoja-delitos')
await p.getByRole('button', { name: /Robo con violencia/ }).click(); toques++
await foto('03-alta')
await p.getByRole('button', { name: 'Crear asunto' }).click(); toques++
console.log('alta rápida:', Date.now() - t1, 'ms de máquina,', toques, 'toques + 4 campos de texto')
await p.waitForSelector('.contador-grande')
await foto('04-comisaria')
// Bloque B: identificación
await abrir('Identificación')
await p.getByRole('button', { name: 'NIE' }).click()
await p.locator('.campo', { hasText: 'Fecha de nacimiento' }).locator('input').fill('1994-03-02')
await p.locator('.campo', { hasText: 'Nacionalidad' }).getByRole('button').click()
await p.locator('.hoja input').fill('marru')
await p.getByRole('button', { name: /^Marruecos/ }).click()
await foto('05-identificacion')
// Bloque C detención
await abrir('Detención')
await p.locator('.campo', { hasText: 'Fecha y hora de la detención' }).getByRole('button', { name: 'Ahora' }).click()
await p.getByRole('button', { name: 'Flagrancia' }).click()
// Bloque E derechos
await abrir('Derechos del art. 520.2')
await p.getByRole('button', { name: 'Denegado' }).click()
await foto('06-derechos')
// Bloque G declaración
await abrir('Declaración policial')
await p.getByRole('button', { name: 'No declara', exact: true }).click()
await p.getByRole('button', { name: 'Sin acceso al atestado' }).click()
await foto('07-declaracion')
// Menor: prueba de la alerta con otra fecha y deshacer
await abrir('Identificación')
await p.locator('.campo', { hasText: 'Fecha de nacimiento' }).locator('input').fill('2010-05-05')
await p.getByText('MENOR DE EDAD').waitFor()
await foto('08-alerta-menor')
await p.getByRole('button', { name: 'Entendido' }).click()
await p.locator('.campo', { hasText: 'Fecha de nacimiento' }).locator('input').fill('1994-03-02')
// Arraigo
await p.getByRole('tab', { name: 'Arraigo' }).click()
await p.getByRole('button', { name: 'Empezar la ficha de arraigo' }).click()
const factor = (n) => p.locator('.factor', { has: p.locator('.cab', { hasText: n }) }).first()
await factor('Domicilio').getByRole('button', { name: 'Sí' }).click()
await factor('Domicilio').getByRole('button', { name: 'Alquiler', exact: true }).click()
await factor('Trabajo').getByRole('button', { name: 'Sí' }).click()
await factor('Trabajo').getByRole('button', { name: 'Indefinido' }).click()
await factor('Trabajo').getByRole('switch').click()
await factor('Familia en España').getByRole('button', { name: 'No consta' }).click()
await foto('09-arraigo')
await p.getByRole('button', { name: 'Comparecencias periódicas' }).click()
await p.getByRole('button', { name: 'Encargo a la familia' }).click()
await foto('10-encargo')
await p.getByRole('button', { name: 'Argumentario' }).last().click()
await foto('11-argumentario')
// Resumen y plazos
await p.getByRole('tab', { name: 'Resumen' }).click()
await foto('12-resumen')
await p.getByRole('tab', { name: 'Plazos' }).click()
await foto('13-plazos')
// Ajustes: clave pública
await p.getByRole('button', { name: 'Ajustes' }).click()
if (PUB) {
  await p.locator('textarea').fill(readFileSync(PUB, 'utf8'))
  await p.getByRole('button', { name: 'Instalar clave' }).click()
  await p.getByText(/Clave instalada/).waitFor()
}
await foto('14-ajustes')
// Exportar
await p.goBack(); await p.goBack()
await p.getByRole('button', { name: 'Exportar (' }).click()
await p.locator('.tarjeta').first().click().catch(() => {})
await p.goto(URL + '#inicio')
await p.locator('.tarjeta.ambar, .tarjeta.rojo, .tarjeta.verde').first().click()
await p.getByRole('tab', { name: 'Exportar' }).click()
await p.getByRole('button', { name: 'Generar paquete cifrado' }).click()
await p.getByText(/Recibo que debe devolver/).waitFor()
await foto('15-exportar')
// Bloqueo y desbloqueo
await p.getByRole('button', { name: 'Bloquear' }).click()
await foto('16-bloqueo')
await pin()
await p.locator('.barra').waitFor(); await p.goto(URL + '#inicio'); await p.getByText(/De guardia/).waitFor()
// Modo oscuro
await p.emulateMedia({ colorScheme: 'dark' })
await foto('17-oscuro')
console.log('errores de consola:', errores.length ? errores : 'ninguno')
await navegador.close()
