#!/usr/bin/env python3
"""
PATRONUS — importador del micro PC (Entrega 1, mínimo).

Abre los paquetes cifrados que exporta la app (archivos *.vgl.txt), comprueba su
integridad, los valida contra el esquema y vuelca su contenido en:
  - la carpeta del cliente en Desktop\\CLIENTES ("NN - Nombre - Asunto") con su expediente.md;
  - el CRM JBE (crm.db): cliente, expediente y plazos, según crm_mapeo.json;
  - la cola de escritos sugeridos para Claude y Omegon.
Devuelve un código de recibo que se introduce en la app para confirmar la importación.

No presenta, no envía ni firma nada. Reimportar es seguro: nada se duplica.

Uso:
  python patronus_importar.py --generar-claves
  python patronus_importar.py --inspeccionar-crm
  python patronus_importar.py [--simular] [--incluir-pruebas] [archivo.vgl.txt ...]
    (sin archivos: revisa CRM\\entrada_gmail y CRM\\entrada_patronus)

Requisitos: Python 3.12+, `pip install cryptography jsonschema` (y `qrcode[pil]` opcional).
"""
from __future__ import annotations

import argparse
import base64
import ctypes
import datetime as dt
import hashlib
import io
import json
import os
import re
import shutil
import sqlite3
import sys
import unicodedata
import zipfile
from pathlib import Path

try:
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF
except ImportError:  # pragma: no cover
    sys.exit("Falta la librería 'cryptography': pip install cryptography jsonschema")

AQUI = Path(__file__).resolve().parent
CABECERA = "-----PATRONUS PAQUETE v1-----"
PIE = "-----FIN PATRONUS PAQUETE-----"
INFO_HKDF = b"PATRONUS paquete v1"

# Rutas por defecto (se pueden cambiar con variables de entorno para pruebas).
CRM = Path(os.environ.get("PATRONUS_CRM", r"C:\Users\Usuario\CRM"))
CLIENTES = Path(os.environ.get("PATRONUS_CLIENTES", r"C:\Users\Usuario\Desktop\CLIENTES"))
TRABAJO = CRM / "patronus"  # claves, registro de importaciones, cola, pruebas
ENTRADAS = [CRM / "entrada_gmail", CRM / "entrada_patronus"]


class ErrorImportacion(Exception):
    pass


# ---------------------------------------------------------------- DPAPI (Windows)
class _Blob(ctypes.Structure):
    _fields_ = [("cbData", ctypes.c_uint32), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _dpapi(datos: bytes, proteger: bool) -> bytes:
    if os.name != "nt":
        raise ErrorImportacion("DPAPI solo existe en Windows. Para pruebas fuera de Windows usa --sin-dpapi.")
    crypt32, kernel32 = ctypes.windll.crypt32, ctypes.windll.kernel32  # type: ignore[attr-defined]
    entrada = _Blob(len(datos), ctypes.cast(ctypes.create_string_buffer(datos, len(datos)), ctypes.POINTER(ctypes.c_char)))
    salida = _Blob()
    f = crypt32.CryptProtectData if proteger else crypt32.CryptUnprotectData
    ok = f(ctypes.byref(entrada), "PATRONUS" if proteger else None, None, None, None, 0, ctypes.byref(salida))
    if not ok:
        raise ErrorImportacion("DPAPI ha rechazado la operación (¿otro usuario de Windows?).")
    try:
        return ctypes.string_at(salida.pbData, salida.cbData)
    finally:
        kernel32.LocalFree(salida.pbData)


# ---------------------------------------------------------------- Claves
def huella(spki_der: bytes) -> str:
    h = hashlib.sha256(spki_der).hexdigest()[:16].upper()
    return " ".join(h[i:i + 4] for i in range(0, 16, 4))


def generar_claves(sin_dpapi: bool) -> None:
    TRABAJO.mkdir(parents=True, exist_ok=True)
    ruta_priv = TRABAJO / ("clave_privada.pem" if sin_dpapi else "clave_privada.dpapi")
    if ruta_priv.exists():
        sys.exit(f"Ya existe una clave privada en {ruta_priv}. Si la sustituyes, los paquetes antiguos no se podrán abrir. Bórrala a mano si de verdad quieres otra.")
    priv = ec.generate_private_key(ec.SECP256R1())
    pkcs8 = priv.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    if sin_dpapi:
        ruta_priv.write_bytes(pkcs8)
        print("AVISO: clave privada guardada SIN proteger (solo para pruebas).")
    else:
        ruta_priv.write_bytes(_dpapi(pkcs8, True))
    spki = priv.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    pem = priv.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    (TRABAJO / "patronus_publica.txt").write_text(pem, encoding="utf-8")
    print(f"Clave pública: {TRABAJO / 'patronus_publica.txt'}")
    print(f"Huella: {huella(spki)}  (debe coincidir con la que muestra la app)")
    try:
        import qrcode  # type: ignore
        qrcode.make(base64.b64encode(spki).decode()).save(TRABAJO / "patronus_publica_qr.png")
        print(f"Código QR: {TRABAJO / 'patronus_publica_qr.png'}")
    except ImportError:
        print("(Para generar el QR: pip install qrcode[pil]. La app de la Entrega 1 acepta el texto o el archivo.)")


def cargar_privada() -> ec.EllipticCurvePrivateKey:
    dp, pem = TRABAJO / "clave_privada.dpapi", TRABAJO / "clave_privada.pem"
    if dp.exists():
        datos = _dpapi(dp.read_bytes(), False)
    elif pem.exists():
        datos = pem.read_bytes()
    else:
        raise ErrorImportacion("No hay clave privada. Ejecuta primero --generar-claves.")
    k = serialization.load_pem_private_key(datos, password=None)
    assert isinstance(k, ec.EllipticCurvePrivateKey)
    return k


# ---------------------------------------------------------------- Paquetes
def normalizar(texto: str) -> str:
    return texto.replace("\r\n", "\n").strip() + "\n"


def recibo(bloque: str) -> str:
    return hashlib.sha256(normalizar(bloque).encode()).hexdigest()[:8].upper()


def extraer_bloques(texto: str) -> list[str]:
    patron = re.compile(re.escape(CABECERA) + r".*?" + re.escape(PIE), re.S)
    return [m.group(0) for m in patron.finditer(texto.replace("\r\n", "\n"))]


def descifrar(bloque: str, priv: ec.EllipticCurvePrivateKey) -> bytes:
    b64 = "".join(l for l in bloque.split("\n") if l and not l.startswith("-----"))
    try:
        j = json.loads(base64.b64decode(b64))
        epk = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), base64.b64decode(j["epk"]))
        secreto = priv.exchange(ec.ECDH(), epk)
        clave = HKDF(algorithm=hashes.SHA256(), length=32, salt=base64.b64decode(j["sal"]), info=INFO_HKDF).derive(secreto)
        return AESGCM(clave).decrypt(base64.b64decode(j["iv"]), base64.b64decode(j["ct"]), None)
    except Exception as e:  # noqa: BLE001
        raise ErrorImportacion(f"No se puede descifrar el paquete ({type(e).__name__}). ¿Es de otra clave o está dañado?") from e


def abrir_zip(datos: bytes) -> tuple[dict, dict[str, bytes]]:
    z = zipfile.ZipFile(io.BytesIO(datos))
    archivos = {n: z.read(n) for n in z.namelist() if not n.endswith("/")}
    if "manifest.json" not in archivos:
        raise ErrorImportacion("El paquete no trae manifest.json.")
    man = json.loads(archivos["manifest.json"])
    if man.get("formato") != "patronus-paquete":
        raise ErrorImportacion("No es un paquete de PATRONUS.")
    for a in man["archivos"]:
        contenido = archivos.get(a["nombre"])
        if contenido is None:
            raise ErrorImportacion(f"Falta {a['nombre']} en el paquete.")
        if hashlib.sha256(contenido).hexdigest() != a["sha256"]:
            raise ErrorImportacion(f"El hash de {a['nombre']} no coincide: paquete alterado o dañado.")
    return man, archivos


def validar(asunto_json: dict) -> None:
    try:
        import jsonschema  # type: ignore
    except ImportError:
        raise ErrorImportacion("Falta la librería 'jsonschema': pip install jsonschema")
    esquema = json.loads((AQUI / "asunto.schema.json").read_text(encoding="utf-8"))
    errores = sorted(jsonschema.Draft202012Validator(esquema).iter_errors(asunto_json), key=lambda e: list(e.path))
    if errores:
        e = errores[0]
        raise ErrorImportacion(f"asunto.json no cumple el esquema en {'/'.join(map(str, e.path)) or '(raíz)'}: {e.message}")


# ---------------------------------------------------------------- Utilidades
def norm(s: str) -> str:
    """Nombre normalizado para comparar (sin tildes, minúsculas, espacios simples)."""
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip().lower()


def nombre_seguro(s: str) -> str:
    s = s.replace('"', "").replace("“", "").replace("”", "")
    return re.sub(r"[^\w .,()-]", "", s, flags=re.UNICODE).strip()


def ahora() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


class Registro:
    """Registro propio de PATRONUS en CRM\\patronus: importaciones, vínculos y revisiones."""

    def __init__(self) -> None:
        TRABAJO.mkdir(parents=True, exist_ok=True)
        self.ruta = TRABAJO / "registro.json"
        self.d = json.loads(self.ruta.read_text(encoding="utf-8")) if self.ruta.exists() else {"recibos": {}, "asuntos": {}, "revision": []}

    def guardar(self) -> None:
        tmp = self.ruta.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.d, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(self.ruta)


# ---------------------------------------------------------------- Carpeta del cliente
def carpeta_cliente(reg: Registro, p: dict, simular: bool) -> Path:
    a, c = p["asunto"], p["cliente"]
    previa = reg.d["asuntos"].get(a["id"], {}).get("carpeta")
    if previa and Path(previa).exists():
        return Path(previa)
    CLIENTES.mkdir(parents=True, exist_ok=True)
    nums = [int(m.group(1)) for d in CLIENTES.iterdir() if d.is_dir() and (m := re.match(r"^(\d+)\s*-", d.name))]
    n = max(nums, default=0) + 1
    principal = next((x for x in a["delitos"] if x["principal"]), a["delitos"][0] if a["delitos"] else None)
    asunto_txt = f"Turno {'designa ' + a['numDesigna'] if a['numDesigna'] else 'telefonema ' + a['numTelefonema']}"
    if principal:
        asunto_txt += f" {principal['nombre']}"
    ruta = CLIENTES / nombre_seguro(f"{n:02d} - {c['nombre']} {c['apellidos']} - {asunto_txt}")
    if not simular:
        ruta.mkdir(parents=True, exist_ok=True)
    return ruta


def anadir_bitacora(ruta: Path, p: dict, resumen: str, codigo: str, simular: bool) -> None:
    exp = ruta / "expediente.md"
    marca = f"<!-- PATRONUS {p['asunto']['id']} recibo {codigo} -->"
    previo = exp.read_text(encoding="utf-8") if exp.exists() else ""
    if marca in previo:
        return  # ya importado
    cab = "" if previo else f"# {p['cliente']['nombre']} {p['cliente']['apellidos']}\n\nBitácora del asunto.\n\n"
    bloque = f"{marca}\n{resumen.strip()}\n<!-- FIN PATRONUS -->\n\n"
    if not simular:
        exp.write_text(previo + cab + bloque, encoding="utf-8")


# ---------------------------------------------------------------- CRM JBE
def inspeccionar_crm() -> None:
    bd = CRM / "crm.db"
    if not bd.exists():
        sys.exit(f"No encuentro {bd}")
    con = sqlite3.connect(bd)
    for (t,) in con.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
        cols = [r[1] for r in con.execute(f"PRAGMA table_info('{t}')")]
        print(f"{t}: {', '.join(cols)}")


def volcar_crm(reg: Registro, p: dict, carpeta: Path, simular: bool) -> str:
    """Escribe en crm.db según crm_mapeo.json. No adivina columnas: si el mapeo no está
    verificado contra el CRM real, no toca nada y lo dice."""
    ruta_mapeo = Path(os.environ.get("PATRONUS_MAPEO", AQUI / "crm_mapeo.json"))
    bd = CRM / "crm.db"
    if not bd.exists():
        return f"CRM: no encuentro {bd}; no se ha tocado."
    mapeo = json.loads(ruta_mapeo.read_text(encoding="utf-8"))
    if not mapeo.get("verificado"):
        return "CRM: crm_mapeo.json aún no está verificado contra crm.db; no se ha tocado (carpeta y bitácora sí)."
    con = sqlite3.connect(bd)
    con.execute("PRAGMA foreign_keys=ON")
    columnas = {t: {r[1] for r in con.execute(f"PRAGMA table_info('{t}')")} for t in (mapeo["clientes"]["tabla"], mapeo["expedientes"]["tabla"], mapeo["plazos"]["tabla"])}
    for ent in ("clientes", "expedientes", "plazos"):
        m = mapeo[ent]
        faltan = [c for c in list(m["campos"].keys()) + [m["id"]] if c not in columnas[m["tabla"]]]
        if faltan:
            return f"CRM: en la tabla {m['tabla']} no existen las columnas {', '.join(faltan)}; revisa crm_mapeo.json. No se ha tocado."

    a, c = p["asunto"], p["cliente"]
    vinc = reg.d["asuntos"].setdefault(a["id"], {})
    mc, me, mp = mapeo["clientes"], mapeo["expedientes"], mapeo["plazos"]

    def valores(m: dict, ctx: dict) -> dict:
        out = {}
        for col, expr in m["campos"].items():
            v = expr.format(**ctx) if isinstance(expr, str) else expr
            out[col] = v
        return out

    principal = next((x["nombre"] for x in a["delitos"] if x["principal"]), "")
    ctx = {
        "nombre": c["nombre"], "apellidos": c["apellidos"], "nombre_completo": f"{c['nombre']} {c['apellidos']}".strip(),
        "documento": c["numDocumento"], "telefono": (c["telefonos"] or [""])[0], "nacionalidad": c["nacionalidad"],
        "correo": c["correo"], "domicilio": c["domicilio"], "designa": a["numDesigna"], "telefonema": a["numTelefonema"],
        "delito": principal, "carpeta": str(carpeta), "situacion": a["situacion"], "fase": a["fase"], "uuid": a["id"],
    }
    # Cliente: por vínculo, por documento o por nombre normalizado. Si hay duda, no fusiona.
    cid = vinc.get("crm_cliente")
    if not cid and c["numDocumento"] and mc.get("columna_documento"):
        filas = con.execute(f"SELECT {mc['id']} FROM {mc['tabla']} WHERE {mc['columna_documento']} = ?", (c["numDocumento"],)).fetchall()
        if len(filas) == 1:
            cid = filas[0][0]
    if not cid and mc.get("columna_nombre"):
        filas = [r for r in con.execute(f"SELECT {mc['id']}, {mc['columna_nombre']} FROM {mc['tabla']}") if norm(str(r[1])) == norm(ctx["nombre_completo"])]
        if len(filas) == 1:
            reg.d["revision"].append({"fecha": ahora(), "asunto": a["id"], "motivo": f"Cliente encontrado solo por nombre ({ctx['nombre_completo']}): confirmar que es la misma persona."})
            cid = filas[0][0]
        elif len(filas) > 1:
            reg.d["revision"].append({"fecha": ahora(), "asunto": a["id"], "motivo": f"Varios clientes con el nombre {ctx['nombre_completo']}: no se fusiona; revisar."})
            return "CRM: varios clientes con ese nombre; queda en la lista de revisión y no se ha tocado."
    vc = valores(mc, ctx)
    if simular:
        return f"CRM (simulación): cliente {'existente ' + str(cid) if cid else 'nuevo'}, expediente y {len(p['plazos'])} plazos."
    if cid:
        sets = ", ".join(f"{k} = ?" for k in vc if k in mc.get("actualizables", []))
        if sets:
            con.execute(f"UPDATE {mc['tabla']} SET {sets} WHERE {mc['id']} = ?", [vc[k] for k in vc if k in mc.get("actualizables", [])] + [cid])
    else:
        cur = con.execute(f"INSERT INTO {mc['tabla']} ({', '.join(vc)}) VALUES ({', '.join('?' * len(vc))})", list(vc.values()))
        cid = cur.lastrowid
    vinc["crm_cliente"] = cid
    ctx["cliente_id"] = cid

    ve = valores(me, ctx)
    eid = vinc.get("crm_expediente")
    if eid:
        sets = [k for k in ve if k in me.get("actualizables", [])]
        if sets:
            con.execute(f"UPDATE {me['tabla']} SET {', '.join(k + ' = ?' for k in sets)} WHERE {me['id']} = ?", [ve[k] for k in sets] + [eid])
    else:
        eid = con.execute(f"INSERT INTO {me['tabla']} ({', '.join(ve)}) VALUES ({', '.join('?' * len(ve))})", list(ve.values())).lastrowid
    vinc["crm_expediente"] = eid
    ctx["expediente_id"] = eid

    plazos_v = vinc.setdefault("crm_plazos", {})
    for pl in p["plazos"]:
        ctxp = dict(ctx, descripcion=pl["descripcion"], vence=pl["vence"], vence_fecha=pl["vence"][:10], base=pl["base"], estado=pl["estado"])
        vp = valores(mp, ctxp)
        if pl["id"] in plazos_v:
            sets = [k for k in vp if k in mp.get("actualizables", [])]
            if sets:
                con.execute(f"UPDATE {mp['tabla']} SET {', '.join(k + ' = ?' for k in sets)} WHERE {mp['id']} = ?", [vp[k] for k in sets] + [plazos_v[pl["id"]]])
        else:
            plazos_v[pl["id"]] = con.execute(f"INSERT INTO {mp['tabla']} ({', '.join(vp)}) VALUES ({', '.join('?' * len(vp))})", list(vp.values())).lastrowid
    con.commit()
    con.close()
    return f"CRM: cliente {cid}, expediente {eid}, {len(p['plazos'])} plazos."


# ---------------------------------------------------------------- Importación
def importar_bloque(bloque: str, priv, reg: Registro, simular: bool, incluir_pruebas: bool) -> str:
    codigo = recibo(bloque)
    if codigo in reg.d["recibos"]:
        return f"{codigo}: ya importado el {reg.d['recibos'][codigo]['fecha']} (no se repite)."
    man, archivos = abrir_zip(descifrar(bloque, priv))
    p = json.loads(archivos["asunto.json"])
    validar(p)
    a = p["asunto"]
    if a["prueba"] and not incluir_pruebas:
        destino = TRABAJO / "pruebas" / f"{codigo}"
        if not simular:
            destino.mkdir(parents=True, exist_ok=True)
            for n, b in archivos.items():
                (destino / n).parent.mkdir(parents=True, exist_ok=True)
                (destino / n).write_bytes(b)
            reg.d["recibos"][codigo] = {"fecha": ahora(), "asunto": a["id"], "prueba": True}
        return f"{codigo}: paquete de PRUEBA, guardado aparte en {destino} (ni CRM ni CLIENTES)."

    carpeta = carpeta_cliente(reg, p, simular)
    anadir_bitacora(carpeta, p, archivos["resumen.md"].decode("utf-8"), codigo, simular)
    if not simular:
        docs = carpeta / "Documentos PATRONUS"
        for n, b in archivos.items():
            if n.startswith("documentos/") and not n.endswith(".json"):
                docs.mkdir(exist_ok=True)
                (docs / Path(n).name).write_bytes(b)
    msg_crm = volcar_crm(reg, p, carpeta, simular)

    # Cola de escritos sugeridos (sin duplicar por id).
    cola = TRABAJO / "cola_escritos.jsonl"
    existentes = {json.loads(l)["id"] for l in cola.read_text(encoding="utf-8").splitlines() if l.strip()} if cola.exists() else set()
    nuevos = [e for e in p["escritosSugeridos"] if e["id"] not in existentes and e["estado"] == "pendiente"]
    if not simular and nuevos:
        with cola.open("a", encoding="utf-8") as f:
            for e in nuevos:
                f.write(json.dumps({**e, "cliente": f"{p['cliente']['nombre']} {p['cliente']['apellidos']}", "carpeta": str(carpeta)}, ensure_ascii=False) + "\n")
    if not simular:
        reg.d["asuntos"].setdefault(a["id"], {})["carpeta"] = str(carpeta)
        reg.d["recibos"][codigo] = {"fecha": ahora(), "asunto": a["id"], "fechaPaquete": man["fecha"]}
    return f"{codigo}: {carpeta.name} · {msg_crm} · {len(nuevos)} escritos nuevos en cola."


def archivos_entrada(rutas: list[str]) -> list[Path]:
    if rutas:
        return [Path(r) for r in rutas]
    return sorted(p for d in ENTRADAS if d.exists() for p in d.glob("*.vgl.txt"))


def main() -> int:
    ap = argparse.ArgumentParser(description="Importador de paquetes de PATRONUS")
    ap.add_argument("archivos", nargs="*")
    ap.add_argument("--generar-claves", action="store_true")
    ap.add_argument("--sin-dpapi", action="store_true", help="solo para pruebas fuera de Windows")
    ap.add_argument("--inspeccionar-crm", action="store_true")
    ap.add_argument("--simular", action="store_true", help="no escribe nada; dice lo que haría")
    ap.add_argument("--incluir-pruebas", action="store_true", help="trata los paquetes de prueba como reales")
    args = ap.parse_args()

    if args.generar_claves:
        generar_claves(args.sin_dpapi)
        return 0
    if args.inspeccionar_crm:
        inspeccionar_crm()
        return 0

    priv = cargar_privada()
    reg = Registro()
    lista = archivos_entrada(args.archivos)
    if not lista:
        print("No hay paquetes que importar.")
        return 0
    errores = 0
    for ruta in lista:
        bloques = extraer_bloques(ruta.read_text(encoding="utf-8", errors="replace"))
        if not bloques:
            print(f"{ruta.name}: no contiene ningún paquete de PATRONUS.")
            continue
        for b in bloques:
            try:
                print(f"{ruta.name} → {importar_bloque(b, priv, reg, args.simular, args.incluir_pruebas)}")
            except ErrorImportacion as e:
                errores += 1
                print(f"{ruta.name} → NO IMPORTADO: {e}")
        if not args.simular and not errores and ruta.parent in ENTRADAS:
            hecho = ruta.parent / "importados"
            hecho.mkdir(exist_ok=True)
            shutil.move(str(ruta), hecho / ruta.name)
    if not args.simular:
        reg.guardar()
    if reg.d["revision"]:
        print(f"Pendiente de revisión: {len(reg.d['revision'])} casos (ver {TRABAJO / 'registro.json'}).")
    print("Introduce en la app el código de recibo (los 8 caracteres de cada línea) para confirmar.")
    return 1 if errores else 0


if __name__ == "__main__":
    raise SystemExit(main())
