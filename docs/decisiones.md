# Decisiones técnicas (Entrega 1)

## Pila tecnológica
- **React + TypeScript + Vite.** Elegido frente a Svelte por la integración directa de Dexie y por haber más componentes táctiles probados. El peso extra no importa hasta el escáner (Entrega 3), que se cargará aparte, en diferido.
- **vite-plugin-pwa (Workbox)** con `registerType: 'prompt'`. La app nunca se recarga sola: muestra "Hay una versión nueva" y espera a que el usuario acepte.
- **Dexie sobre IndexedDB.** El esquema está versionado (`version(1)`). Cada cambio futuro añadirá `.version(n).upgrade()` con su prueba.
- **Zod** es la fuente única del modelo. De él salen los tipos TypeScript y `docs/esquema/asunto.schema.json` (JSON Schema 2020-12) con `z.toJSONSchema`. Una prueba regenera el esquema y avisa si cambia.
- **Formulario de la Fase 1 declarativo** (`app/src/fase1/espec.ts`). Cada campo tiene un id estable, que es el que viaja en el paquete. `docs/campos-fase1.md` se genera desde ahí.

## Seguridad
- **Clave maestra AES-GCM de 256 bits**, aleatoria. Se guarda envuelta (`wrapKey`) con una clave derivada del PIN: PBKDF2-SHA-256, 600.000 iteraciones y sal de 16 bytes. En la memoria de trabajo, la clave no es exportable.
- **En IndexedDB solo hay:**
  - `meta`: la clave envuelta, el id del dispositivo, el contador de intentos y la preferencia de borrado tras 10 fallos (sin datos personales);
  - `registros` `{id, tipo, datos cifrados}`;
  - `archivos` cifrados.
  No hay índices con datos en claro: la búsqueda se hace en memoria, tras descifrar. Una prueba comprueba que el nombre del cliente no aparece en los bytes guardados.
- **PIN de 8 dígitos o más**, sin repeticiones ni secuencias.
  - Desde el tercer fallo, la espera crece: 15 s × 2^(n−3), con un tope de 1 hora.
  - El borrado tras 10 fallos es opcional.
  - Cambiar el PIN solo vuelve a envolver la clave maestra; los datos no se tocan.
- **Bloqueo** por inactividad (5 minutos por defecto) y al pasar a segundo plano.
  - Hay una pausa de 90 s al abrir el menú de compartir o el selector de archivos; si no, se bloquearía a mitad de la operación.
  - Al bloquear, la caché descifrada se vacía.
- **Content-Security-Policy estricta** (`default-src 'self'`, `script-src 'self'`, sin `unsafe-eval`), sin terceros, sin analítica y sin fuentes externas.
- **Bitácora interna cifrada**: cada guardado anota la fecha, la entidad y las rutas de los campos que cambian.

## Paquete de exportación
- **Cifrado híbrido:** ECDH P-256 efímero + HKDF-SHA-256 (info `PATRONUS paquete v1`, sal de 32 bytes) + AES-256-GCM, con la clave pública del despacho (SPKI). La app no necesita el PIN para cifrar el paquete.
- **Formato de texto armado** (`-----PATRONUS PAQUETE v1-----`, base64 de un JSON con `epk`, `sal`, `iv` y `ct`), con extensión `.vgl.txt`.
  - Motivo: la Web Share API de Chrome no comparte extensiones propias ni `.zip`, pero sí `text/plain`. Así el paquete se puede compartir a Gmail o Drive desde el menú del sistema.
  - Un archivo puede contener varios paquetes.
- **El ZIP interior contiene** `manifest.json` (con el SHA-256 de cada archivo), `asunto.json`, `resumen.md`, `escritos_sugeridos.json` y `documentos/`.
- **Código de recibo:** los 8 primeros caracteres del SHA-256 del texto normalizado (saltos de línea `\n`, sin espacios al principio ni al final, más `\n`). Así sobrevive a un adjunto que llegue con CRLF.

## Importador
- Python con `cryptography` y `jsonschema`. La clave privada se protege con DPAPI (`CryptProtectData`, usuario actual de Windows).
- **No adivina el esquema del CRM.** Escribe según `crm_mapeo.json`, y solo si está marcado `verificado: true` y las columnas existen de verdad (lo comprueba con `PRAGMA table_info`).
- **Idempotente:**
  - los recibos ya procesados no se repiten;
  - los vínculos de UUID de la app a filas del CRM y la carpeta se guardan en `CRM\patronus\registro.json`;
  - en `expediente.md`, cada entrada va entre marcas `<!-- PATRONUS uuid recibo X -->`.
- **Cliente:** se busca por vínculo, después por documento y después por nombre normalizado. Si hay varios con el mismo nombre, no fusiona y lo deja en revisión.

## Pendiente para entregas siguientes (según el encargo)
- **Entrega 2:** fases 2 y 3, motor de plazos en días hábiles con festivos y agenda con `.ics`.
- **Entrega 3:** cámara, escáner (OpenCV.js en un worker), OCR, MRZ, QR de la clave pública y `share_target`.
- **Entrega 4:** fase 4, reglas del ICAB, tablas `turno_designas` y `turno_icab`, y Curia.
- **Entrega 5:** estética JBE, accesibilidad (Lighthouse ≥ 90) y manual.
- **Peso:** el paquete JS pesa unos 600 kB (185 kB comprimido), sobre todo por Zod 4 y JSZip. Se puede reducir con `zod/mini` y división de código.
