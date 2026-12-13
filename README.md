# PATRONUS — guardia y turno de oficio penal

Aplicación web instalable (PWA) para la tablet y el móvil. Funciona sin conexión. Guarda cada asistencia y cada designa cifrada en el propio dispositivo, y las exporta en paquetes cifrados que solo puede abrir el micro PC del despacho.

Estado: **Entrega 1**. Incluye:

- núcleo seguro;
- alta rápida;
- fase de comisaría;
- ficha de arraigo;
- exportación;
- importador mínimo.

```
app/          la PWA (Vite + React + TypeScript)
importador/   patronus_importar.py, para el micro PC
docs/         decisiones técnicas, esquema JSON, campos de la Fase 1
tests/        prueba de extremo a extremo app → importador
.github/      publicación automática en GitHub Pages
```

## 1. Publicarla en GitHub Pages (una sola vez)

1. Crea una cuenta en github.com, si no la tienes.
2. Crea un repositorio nuevo llamado `patronus`.
   - El plan gratuito de GitHub solo publica Pages desde repositorios **públicos**. En él solo hay código y datos de prueba ficticios: tus datos nunca salen de la tablet.
   - Si quieres el repositorio privado, hace falta GitHub Pro.
3. Sube el contenido de esta carpeta, desde la web ("Add file → Upload files") o con `git push`.
4. En el repositorio, ve a Settings → Pages → Source y elige **GitHub Actions**.
5. Cada vez que subas cambios a `main`, se pasan las pruebas y se publica. La dirección será `https://TU-USUARIO.github.io/patronus/`.

## 2. Preparar el micro PC (una sola vez)

```
cd C:\Users\Usuario\CRM
copia aquí la carpeta importador\ (patronus_importar.py, asunto.schema.json, crm_mapeo.json)
pip install cryptography jsonschema qrcode[pil]
python patronus_importar.py --generar-claves
python patronus_importar.py --inspeccionar-crm
```

- `--generar-claves` crea la clave privada, protegida con DPAPI de Windows, y la pública: `CRM\patronus\patronus_publica.txt`, con su huella.
- `--inspeccionar-crm` lista las tablas y columnas reales de crm.db. Con eso se ajusta `crm_mapeo.json` y se pone `"verificado": true`. Mientras no esté verificado, el importador crea la carpeta y la bitácora, pero **no toca el CRM**.

## 3. Instalarla en la tablet o el móvil

1. Abre la dirección de GitHub Pages:
   - en Android, con Chrome: menú ⋮ → "Instalar aplicación";
   - en iPad, con Safari: Compartir → "Añadir a pantalla de inicio".
2. Elige un PIN de 8 dígitos o más. **Si lo olvidas, los datos se pierden.**
3. En Ajustes:
   - completa tu nombre y número de colegiado;
   - instala la clave pública del despacho (pega el texto o abre `patronus_publica.txt`);
   - comprueba que la huella coincide con la del micro PC.

Sin instalar, la app solo deja crear asuntos de **prueba**.

## 4. Uso en guardia

1. Activa "Estoy de guardia".
2. Usa "+ Alta rápida": número, nombre, dependencia y delito.
3. En la pestaña **Comisaría**, rellena los bloques A–L. Los campos críticos pendientes salen en rojo. El contador de 3 horas (art. 520.5) y el de 72 horas (art. 520.1) están siempre a la vista.
4. En la pestaña **Arraigo**:
   - marca cada factor (Sí / No / No consta) y si está documentado;
   - genera el mensaje de encargo para la familia, en castellano o catalán;
   - consulta la tarjeta "Argumentario".
5. Al terminar, ve a **Exportar** → "Generar paquete cifrado" → "Compartir" a tu Gmail. Es tu copia de seguridad.

## 5. Importar en el micro PC

```
python patronus_importar.py                 # revisa CRM\entrada_gmail y CRM\entrada_patronus
python patronus_importar.py archivo.vgl.txt # o un archivo concreto
python patronus_importar.py --simular ...   # dice lo que haría, sin escribir nada
```

Cada paquete crea o amplía, sin duplicar nada:

- la carpeta del cliente en `Desktop\CLIENTES` ("NN - Nombre - Asunto"), con su `expediente.md`;
- el CRM, si el mapeo está verificado;
- la cola de escritos sugeridos para Claude (`CRM\patronus\cola_escritos.jsonl`).

El importador devuelve un **código de recibo** de 8 caracteres. Se introduce en la app, en Exportar → "Confirmar la importación".

Los paquetes de prueba se guardan aparte, en `CRM\patronus\pruebas`, y no entran ni en el CRM ni en CLIENTES.

## Desarrollo

```
cd app
npm install
npm run dev        # servidor local
npm test           # pruebas unitarias (cifrado, contadores, arraigo, reglas, esquema)
npm run build
npm run e2e        # recorrido completo en un Android simulado (necesita `npx vite preview`)
../tests/e2e_importador.sh   # app → paquete → importador Python
```

Todas las pruebas usan datos ficticios. Nunca subas al repositorio datos reales, capturas reales ni claves.
