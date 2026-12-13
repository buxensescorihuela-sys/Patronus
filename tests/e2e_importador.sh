#!/usr/bin/env bash
# Prueba de extremo a extremo: app (Node) → paquete cifrado → importador (Python), con datos ficticios.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
T=$(mktemp -d); export PATRONUS_CRM="$T/CRM" PATRONUS_CLIENTES="$T/CLIENTES" PATRONUS_MAPEO="$T/mapeo.json"
cd "$RAIZ/importador"
python3 patronus_importar.py --generar-claves --sin-dpapi >/dev/null
python3 - "$T" <<'PY'
import sqlite3, json, sys
t=sys.argv[1]; con=sqlite3.connect(f'{t}/CRM/crm.db')
con.executescript("create table clientes(id integer primary key, nombre text, dni text, telefono text);create table expedientes(id integer primary key, cliente_id integer, asunto text, turno_oficio integer, carpeta text);create table plazos(id integer primary key, expediente_id integer, descripcion text, fecha text);")
m=json.load(open('crm_mapeo.json')); m['verificado']=True; json.dump(m,open(f'{t}/mapeo.json','w'))
PY
mkdir -p /tmp/e2e && (cd "$RAIZ/app" && PATRONUS_PUB="$T/CRM/patronus/patronus_publica.txt" npx vitest run tests/e2e_paquete.test.ts >/dev/null)
R1=$(sed -n 1p /tmp/e2e/recibos.txt); R2=$(sed -n 2p /tmp/e2e/recibos.txt)
S1=$(python3 patronus_importar.py /tmp/e2e/p1.vgl.txt); grep -q "$R1: 01 -" <<<"$S1"
S2=$(python3 patronus_importar.py /tmp/e2e/p1.vgl.txt); grep -q "ya importado" <<<"$S2"
S3=$(python3 patronus_importar.py /tmp/e2e/p2.vgl.txt); grep -q "$R2:" <<<"$S3"
N=$(python3 -c "import sqlite3;c=sqlite3.connect('$T/CRM/crm.db');print(c.execute('select count(*) from clientes').fetchone()[0], c.execute('select count(*) from plazos').fetchone()[0])")
[ "$N" = "1 2" ] || { echo "Duplicados en el CRM: $N"; exit 1; }
echo "OK: recibos $R1 y $R2 coinciden, sin duplicados, bitácora en $(ls "$T/CLIENTES")"
