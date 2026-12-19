"""Publica un programa en YouTube: el programa completo (los 3 bloques pegados) + la entrevista (B2) y, si se
tilda en la tarjeta (sube_b3), el B3 como video propio. El B1 no se sube suelto (Juandi, 2026-11-20: casi no se
veía; "B1, B2 y B3 no le aportan nada a la comunidad"): los títulos llevan el nombre del entrevistado o el tema.

Corre en GitHub Actions (workflow programa.yml). Modos:
- sabado: (sábado 14:00) busca los bloques finales en CANAL ONCE, sube lo que falte, arma el completo,
  lo programa todo para el domingo 19:00 y le manda un mail a Floppy para que cargue títulos y descripciones.
- aplicar: (domingo 18:30, o botón de la app) aplica títulos y descripciones de la tarjeta y suma capítulos
  automáticos (sacados de los subtítulos de YouTube) a las descripciones que no los tengan.
- ahora: (botón de la app) hace todo y publica ya.
- zocalo: prueba; baja B1 y B2, lee el zócalo del invitado y lo muestra en el registro, sin tocar nada.
Si la tarjeta no tiene invitado, el sábado lo lee del zócalo "INVITADA DE HOY: NOMBRE. CARGO." y arma los títulos
(Juandi, 2026-11-28: Floppy no los carga).
Semana (19:00): completo el domingo, entrevista (B2) el miércoles, B3 (si se sube) el jueves; los recaps (Reel + Short,
desde Informes) salen: ping pong el lunes, B2 el viernes, B3 el sábado. El martes queda para un rescate. Así cada pieza sale
después de la que tiene como video relacionado: entrevista → completo, Shorts → su video largo. Los videos quedan privados con publicación programada (la app no está
auditada por Google, así que no se puede pasar a público directo).
Repo público: no imprimir tokens, links ni IDs de Drive.
"""
import base64
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText

import requests
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload, MediaIoBaseDownload

# Reintentos ante fallas pasajeras de Google (5xx, 429): el 19/12 un 503 de YouTube cortó el #41 a mitad de camino.
# Toda llamada (execute) y todo pedazo de subida o bajada (next_chunk) se reintenta hasta 6 veces con espera creciente.
from googleapiclient.http import HttpRequest


def _con_reintentos(metodo):
    def envoltura(self, *args, num_retries=0, **kwargs):
        return metodo(self, *args, num_retries=max(num_retries, 6), **kwargs)
    return envoltura


for _clase, _metodo in ((HttpRequest, "execute"), (HttpRequest, "next_chunk"), (MediaIoBaseDownload, "next_chunk")):
    setattr(_clase, _metodo, _con_reintentos(getattr(_clase, _metodo)))

PROG_ID = os.environ["PROGRAMA_ID"]
CUANDO = datetime.fromisoformat(os.environ["CUANDO"].replace("Z", "+00:00"))
MODO = os.environ.get("MODO") or "ahora"
SECRETO = os.environ["PUB_SECRETO"]
LISTA = "PLBpp16n7GHdg"  # "Aire de Mar · Temporada 2026"
LISTA_COMPLETOS = "PLcMn-4NMaMYI"    # "Programas completos · Aire de Mar": del más viejo al más nuevo (la reproducción sigue al próximo)
LISTA_ENTREVISTAS = "PLUAFQ7G9Muyc"  # "Entrevistas · Aire de Mar": la más nueva arriba
APP = "https://airedemaruy.github.io/airedemar/equipo/#programas"
FLOPPY = "florsagasti@gmail.com"
JUANDI = "juandiegosagasti@gmail.com"   # en copia del mail del sábado y destinatario si falla
UY = timezone(timedelta(hours=-3))
CARPETA = "application/vnd.google-apps.folder"
PIE = "Domingos 17:30 por Canal Once Punta del Este. Desde las 19:00, en YouTube."

app = open("equipo/app.js", encoding="utf-8").read()
SB_URL = re.search(r"SUPABASE_URL\s*=\s*'([^']+)'", app).group(1)
SB_KEY = re.search(r"SUPABASE_ANON\s*=\s*'([^']+)'", app).group(1)


def rpc(nombre, **args):
    r = requests.post(f"{SB_URL}/rest/v1/rpc/{nombre}", json={"p_secreto": SECRETO, **args},
                      headers={"apikey": SB_KEY, "Authorization": f"Bearer {SB_KEY}"}, timeout=60)
    if not r.ok:
        raise RuntimeError(f"Supabase {nombre}: {r.status_code} {r.text[:200]}")
    return r.json() if r.text else None


def avisar(**campos):
    rpc("pub_programa_resultado", p_id=PROG_ID, p_campos=campos)


def log(msg):
    print(f"[{datetime.now(timezone.utc):%H:%M:%S}] {msg}", flush=True)


def id_yt(link):
    m = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/)([\w-]{11})", link or "")
    return m.group(1) if m else ""


def mmss(s):
    s = int(s)
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60}:{s % 60:02d}"


def a_seg(t):
    partes = [int(x) for x in t.split(":")]
    return sum(v * 60 ** i for i, v in enumerate(reversed(partes)))


def seg_iso(d):
    """Duración ISO de YouTube en segundos. Recién subido y procesando, YouTube devuelve "P0D": 0."""
    m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d or "")
    if not m:
        return 0
    h, mi, s = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + s


# ---------- capítulos ----------
def subtitulos(yt, vid):
    """Subtítulos automáticos de YouTube como [(segundo, texto)]. Vacío si todavía no están."""
    pistas = yt.captions().list(part="snippet", videoId=vid).execute().get("items", [])
    if not pistas:
        return []
    srt = yt.captions().download(id=pistas[0]["id"], tfmt="srt").execute().decode("utf-8")
    filas = []
    for b in re.split(r"\n\s*\n", srt.strip()):
        l = b.splitlines()
        if len(l) >= 3 and "-->" in l[1]:
            filas.append((a_seg(l[1].split(",")[0]), " ".join(l[2:]).lower()))
    return filas


def primera(filas, patron, desde=0):
    """Primer subtítulo donde arranca la frase. Lee de a dos líneas: los subtítulos cortan frases al medio."""
    for i, (t, x) in enumerate(filas):
        junto = x + " " + (filas[i + 1][1] if i + 1 < len(filas) else "")
        if t >= desde and re.search(patron, junto):
            return t
    return None


def tema(titulo, quitar):
    """El tema del título: lo que va después de "Aire de Mar 2026 #N BX - " (viejos) o antes de " | Aire de Mar" (nuevos), sin el invitado."""
    partes = [x.strip() for x in (titulo or "").split(" - ")[1:] if x.strip()]
    if not partes and " | " in (titulo or "") and not titulo.startswith("Aire de Mar"):
        partes = [titulo.split(" | ")[0].strip()]   # títulos nuevos: "Tema | Aire de Mar"
    partes = [x for x in partes if x.lower() != (quitar or "").lower()]
    return partes[-1] if partes else ""


def capitulos_auto(b, filas, p):
    inv = p["invitado"]
    if b == 1:
        pp = primera(filas, r"ping\s*-?\s*pong|pimp[oó]n")
        nota = primera(filas, r"m[aá]s aire del? mar para compartir")
        caps = [(0, "Apertura")]
        if pp:
            caps.append((pp, f"Ping pong con {inv}" if inv else "Ping pong"))
        if nota:
            caps.append((nota + 3, tema(p["titulo_b1"], inv) or "Nota"))
        return caps
    if b == 3:
        olas = primera(filas, r"olas del mundo|mejores olas")
        mitad = filas[-1][0] / 2 if filas else 0  # el cierre está en la segunda mitad del bloque
        cierre = primera(filas, r"hasta aqu[ií] llegamos|nos pueden encontrar|nuestro canal de youtube|nos vemos la pr[oó]xima", mitad)
        t3 = tema(p["titulo_b3"], inv)
        if t3.lower() == "informe especial":   # el título provisorio no es un tema (salía "Informe especial: Informe especial")
            t3 = ""
        caps = [(0, "Informe especial" + (f": {t3}" if t3 else ""))]
        if olas:
            caps.append((olas, "Olas del mundo"))
        if cierre:
            caps.append((cierre, "Cierre"))
        return caps
    return [(0, f"Entrevista a {inv}" if inv else "Entrevista")]


def capitulos_de_texto(desc):
    return [(a_seg(m.group(1)), m.group(2).strip()) for m in re.finditer(r"^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$", desc or "", re.M)]


def con_capitulos(desc, caps):
    """Suma capítulos a una descripción que no los tenga. YouTube pide al menos 3, el primero en 0:00."""
    if re.search(r"^0:00\s", desc or "", re.M) or len(caps) < 3:
        return desc
    lista = "\n".join(f"{mmss(t)} {n}" for t, n in caps)
    cuerpo = (desc or "").replace(PIE, "").strip()  # el pie del programa va siempre al final
    return "\n\n".join(x for x in [cuerpo, "Capítulos:\n" + lista, PIE] if x)


# ---------- mail ----------
# Palabras de un cargo que van en minúscula en el título ("surfista uruguaya", "instructora de vela");
# el resto se toma como nombre propio ("Corpus Entrenamiento", "Santa Lu Surfboards").
MINUSCULA = set("""de del la el los las y e en con para a al por surfista surfistas uruguaya uruguayo instructora instructor
vela navegante navegantes entrenadora entrenador fundadora fundador creadora creador cofundadora cofundador directora director
deportes deporte deportista profesora profesor campeona campeón campeon sudamericana sudamericano selección seleccion
nacional olímpica olímpico olimpica olimpico capitana capitán capitan juvenil kitesurfista windsurfista bodyboarder skater
remera remero nadadora nadador triatleta maratonista periodista psicóloga psicólogo psicologa psicologo deportiva deportivo
shaper escuela club equipo dueña dueño socia socio coordinadora coordinador artista música músico cantante guardavidas
fotógrafa fotógrafo atleta corredora corredor jugadora jugador rugbier surf kite kitesurf windsurf sup remo bodyboard
longboard longboarder longboarders skate natación triatlón running""".split())


def leer_zocalo(rutas):
    """Nombre y cargo del invitado desde el zócalo "INVITADA DE HOY: NOMBRE. CARGO." (B1 primero, después B2).
    Juandi, 2026-11-28: Floppy no carga los títulos; el nombre de la carpeta de Drive no sirve (apodos, solo apellido, marca).
    tesseract se instala acá y no en programa.yml: la cuenta de GitHub de Aire no tiene permiso para editar workflows."""
    subprocess.run("command -v tesseract >/dev/null || (sudo apt-get install -y -qq tesseract-ocr tesseract-ocr-spa > /dev/null)",
                   shell=True)
    from collections import Counter
    def limpio(seg):   # saca basura del OCR: letras sueltas y símbolos (el logo del zócalo se lee como "A Ii", "Ás")
        ws = [w for w in re.sub(r"[^A-ZÁÉÍÓÚÑÜ' ]", " ", seg).split() if len(w) >= 3 or w in ("DE", "DEL", "LA", "Y", "E")]
        while ws and ws[0] in ("DE", "DEL", "LA", "Y", "E"):
            ws.pop(0)
        return ws
    for b in (1, 2):
        if b not in rutas:
            continue
        votos = Counter()
        subprocess.run(["rm", "-rf", "/tmp/zoc"]); os.makedirs("/tmp/zoc")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-t", "180", "-i", rutas[b], "-vf",
                        "fps=1/2,scale=1920:1080,crop=1500:200:400:825,scale=3000:400,format=gray", "/tmp/zoc/%03d.png"], check=True)
        for f in sorted(os.listdir("/tmp/zoc")):
            txt = subprocess.run(["tesseract", f"/tmp/zoc/{f}", "-", "-l", "spa", "--psm", "6"],
                                 capture_output=True, text=True).stdout
            txt = re.sub(r"\s+", " ", txt.upper())
            m = re.search(r"INVITAD[OA]S? DE HOY(.*)", txt)
            if not m:
                continue
            partes = [limpio(s) for s in re.split(r"[.,:;|]", m.group(1))]
            partes = [s for s in partes if s]
            if len(partes) >= 2 and len(partes[0]) >= 2:
                votos[(" ".join(partes[0]), " ".join(partes[1]))] += 1
        if votos:
            (nombre, cargo), k = votos.most_common(1)[0]
            log(f"Zócalo del B{b}: {nombre} / {cargo} (en {k} cuadros de {sum(votos.values())})")
            nombre = " ".join(w.capitalize() for w in nombre.split())
            cargo = " ".join(w.lower() if w.lower() in MINUSCULA else w.capitalize() for w in cargo.split())
            return nombre, cargo
    return None, None


def mail_error(error):
    """Si la corrida del sábado falla, le avisa a Juandi por mail (si no, nadie se entera hasta el domingo)."""
    if MODO != "sabado" or not os.environ.get("GMAIL_TOKEN"): return
    gmail = build("gmail", "v1", credentials=Credentials.from_authorized_user_info(json.loads(os.environ["GMAIL_TOKEN"])))
    msg = MIMEText(f"""Hola Juandi!

Falló la subida automática del programa a YouTube (sábado 14:00).

Programa: {PROG_ID}
Error: {error[:500]}

Detalle en la tarjeta del programa en la app: {APP}

Aire de Mar""", "plain", "utf-8")
    msg["To"] = JUANDI
    msg["Subject"] = f"Aire de Mar: falló la subida a YouTube ({PROG_ID})"
    gmail.users().messages().send(userId="me", body={"raw": base64.urlsafe_b64encode(msg.as_bytes()).decode()}).execute()


def mail_floppy(gmail, p, agenda, videos, cuando):
    """Mail del sábado a Floppy (Juandi en copia): cómo va a salir cada video, con título, día y descripción, para revisarlo."""
    filas = []
    for vid, titulo, desc, clave in videos:
        t = cuando[clave].astimezone(UY)
        nombre = {"completo": "PROGRAMA COMPLETO", 2: "ENTREVISTA (B2)", 3: "B3"}[clave]
        resumen = " ".join((desc or "").split("Capítulos:")[0].split())
        filas.append(f"""▶ {nombre} — {["lun", "mar", "mié", "jue", "vie", "sáb", "dom"][t.weekday()]} {t:%d/%m} a las {t:%H:%M}
   Título: {titulo}
   Descripción: {(resumen[:300] + "…") if len(resumen) > 300 else (resumen or "(vacía: sale solo con el horario del programa)")}
   https://youtu.be/{vid}""")
    detalle = (chr(10) * 2).join(filas)
    cuerpo = f"""Hola Flor!

Ya están en YouTube (privados) los videos del #{p['numero']} ({p['invitado'] or 'sin invitado cargado'}). Así van a salir:

{detalle}

Si algo no está bien, corregilo en la app antes del domingo a las 18:30 (a esa hora se pasan solos a YouTube):
{APP}
(abrí la tarjeta del #{p['numero']}, sección YouTube)

Los capítulos se agregan solos desde los subtítulos.

Aire de Mar"""
    msg = MIMEText(cuerpo, "plain", "utf-8")
    msg["To"] = FLOPPY
    msg["Cc"] = JUANDI
    msg["Subject"] = f"Aire de Mar #{p['numero']}: títulos y descripciones para YouTube"
    gmail.users().messages().send(userId="me", body={"raw": base64.urlsafe_b64encode(msg.as_bytes()).decode()}).execute()


# ---------- principal ----------
def subir(yt, ruta, titulo):
    cuerpo = {"snippet": {"title": titulo, "description": "", "categoryId": "17", "defaultLanguage": "es", "defaultAudioLanguage": "es"},
              "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": False, "embeddable": True}}
    req = yt.videos().insert(part="snippet,status", body=cuerpo,
                             media_body=MediaFileUpload(ruta, mimetype="video/mp4", resumable=True, chunksize=64 * 2**20))
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    return resp["id"]


def dur(ruta):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ruta], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def main():
    p = rpc("pub_programa", p_id=PROG_ID)
    n = p["numero"]
    log(f"Programa #{n} | modo {MODO}")
    creds = Credentials.from_authorized_user_info(json.loads(os.environ["GOOGLE_TOKEN"]))
    creds.refresh(Request())
    yt = build("youtube", "v3", credentials=creds)
    drive = build("drive", "v3", credentials=creds)
    SUBE = [2] + ([3] if p.get("sube_b3") else [])   # bloques que van a YouTube como video propio (el B1 nunca)
    ids = {b: id_yt(p[f"yt_b{b}"]) for b in (1, 2, 3)}
    id_comp = id_yt(p["yt_completo"])

    rutas = {}
    # 1. Subidas que falten (bloques desde CANAL ONCE y el completo)
    if MODO == "zocalo" or not all(ids[b] for b in SUBE) or not id_comp:
        if MODO != "zocalo":
            avisar(pub_progreso=10, pub_detalle="Buscando los bloques en la carpeta CANAL ONCE…")
        del_prog = re.compile(rf"(?:\bp\s*|#\s*|\badm\s*){n}\b", re.I)   # la carpeta puede decir "P34", "#34" o "ADM 34"
        canal = [f for f in drive.files().list(q=f"mimeType='{CARPETA}' and name contains 'once' and trashed=false",
                                              fields="files(id,name)", pageSize=100).execute()["files"]
                 if del_prog.search(f["name"]) and re.search(r"canal\s*once", f["name"], re.I)]
        if len(canal) != 1:
            raise RuntimeError(f"No encontré una única carpeta CANAL ONCE del programa {n} (hay {len(canal)})")
        bloques = {}
        for f in drive.files().list(q=f"'{canal[0]['id']}' in parents and trashed=false and mimeType contains 'video'",
                                    fields="files(id,name)").execute()["files"]:
            m = re.search(r"bloque\s*#?\s*(\d)(?!\d)", f["name"], re.I)
            if m:
                bloques[int(m.group(1))] = f["id"]
        if sorted(bloques) != [1, 2, 3]:
            raise RuntimeError(f"En CANAL ONCE del #{n} esperaba los bloques 1, 2 y 3 y encontré {sorted(bloques) or 'ninguno'}")
        links = {f"link_b{b}": f"https://drive.google.com/file/d/{bloques[b]}/view" for b in bloques}
        if MODO == "zocalo":   # prueba: solo lee el zócalo y lo muestra, sin tocar la tarjeta ni YouTube
            for b in (1, 2):
                rutas[b] = f"/tmp/b{b}.mp4"
                with open(rutas[b], "wb") as fh:
                    baja = MediaIoBaseDownload(fh, drive.files().get_media(fileId=bloques[b]), chunksize=64 * 2**20)
                    listo = False
                    while not listo:
                        _, listo = baja.next_chunk()
            nombre, cargo = leer_zocalo(rutas)
            log(f"Prueba del zócalo #{n}: nombre={nombre!r} cargo={cargo!r}")
            log(f"Títulos: '{nombre} | Aire de Mar #{n} (programa completo)' / '{nombre}, {cargo} | Aire de Mar'")
            return
        avisar(**links)
        p.update(links)
        for b in (1, 2, 3):
            rutas[b] = f"/tmp/b{b}.mp4"
            with open(rutas[b], "wb") as fh:
                baja = MediaIoBaseDownload(fh, drive.files().get_media(fileId=bloques[b]), chunksize=64 * 2**20)
                listo = False
                while not listo:
                    _, listo = baja.next_chunk()
        log("Bloques bajados de Drive")
        # Invitado y títulos desde el zócalo, si la tarjeta no los tiene (solo se pisan los provisorios sin nombre)
        if not (p.get("invitado") or "").strip():
            nombre, cargo = leer_zocalo(rutas)
            if nombre:
                campos = {"invitado": nombre}
                if p["titulo_completo"] in ("", f"Aire de Mar #{n} (programa completo)"):
                    campos["titulo_completo"] = f"{nombre} | Aire de Mar #{n} (programa completo)"
                if p["titulo_b2"] in ("", "Entrevista | Aire de Mar"):
                    campos["titulo_b2"] = f"{nombre}, {cargo} | Aire de Mar" if cargo else f"{nombre} | Aire de Mar"
                avisar(**campos)
                p.update(campos)
                log(f"Invitado desde el zócalo: {nombre} ({cargo})")
            else:
                log("No encontré el zócalo del invitado: quedan los títulos provisorios")
        avisar(pub_progreso=20, pub_detalle="Subiendo la entrevista a YouTube…")
        for b in SUBE:
            if not ids[b]:
                ids[b] = subir(yt, rutas[b], (p[f"titulo_b{b}"] or f"Aire de Mar #{n} B{b}")[:100])
                avisar(**{f"yt_b{b}": f"https://youtu.be/{ids[b]}"})
                log(f"B{b} subido")
        if not id_comp:
            avisar(pub_progreso=40, pub_detalle="Armando el programa completo…")
            esperado = sum(dur(rutas[b]) for b in (1, 2, 3))
            open("/tmp/lista.txt", "w").write("".join(f"file '{rutas[b]}'\n" for b in (1, 2, 3)))
            r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "/tmp/lista.txt",
                                "-c", "copy", "-movflags", "+faststart", "/tmp/completo.mp4"], capture_output=True, text=True)
            # Pegar sin recomprimir solo sirve si las marcas de tiempo encajan: se verifica la duración
            if r.returncode or abs(dur("/tmp/completo.mp4") - esperado) > 2:
                log(f"Pegado directo no sirvió (duración {dur('/tmp/completo.mp4'):.0f}s, esperada {esperado:.0f}s): se recomprime")
                avisar(pub_progreso=45, pub_detalle="Armando el programa completo (recomprimiendo en alta calidad, tarda unos minutos)…")
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", rutas[1], "-i", rutas[2], "-i", rutas[3],
                                "-filter_complex", "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]",
                                "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                                "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "/tmp/completo.mp4"], check=True)
            final = dur("/tmp/completo.mp4")
            if abs(final - esperado) > 2:
                raise RuntimeError(f"El programa completo dura {final:.0f}s y debería durar {esperado:.0f}s")
            avisar(pub_progreso=60, pub_detalle="Subiendo el programa completo…")
            id_comp = subir(yt, "/tmp/completo.mp4", (p["titulo_completo"] or f"Aire de Mar #{n} (programa completo)")[:100])
            avisar(yt_completo=f"https://youtu.be/{id_comp}")
            log(f"Programa completo subido ({mmss(final)})")
    avisar(pub_progreso=75, pub_detalle="Cargando títulos, descripciones y capítulos…")

    # 2. Capítulos: los que escribió Floppy (o Claude) se respetan; si faltan, salen de los subtítulos de YouTube.
    #    Los del completo salen de sus propios subtítulos, partidos por la duración de cada bloque (del archivo
    #    bajado o, el domingo, de los datos del video en Drive).
    durs = {}
    for b in (1, 2, 3):
        if b in rutas:
            durs[b] = round(dur(rutas[b]))
            continue
        m = re.search(r"/d/([\w-]+)", p[f"link_b{b}"] or "")
        if m:
            meta = drive.files().get(fileId=m.group(1), fields="videoMediaMetadata").execute().get("videoMediaMetadata", {})
            durs[b] = round(int(meta.get("durationMillis", 0)) / 1000)
    descs = {}
    for b in SUBE:
        desc = p[f"desc_b{b}"]
        if not capitulos_de_texto(desc):
            filas = subtitulos(yt, ids[b])
            desc = con_capitulos(desc, capitulos_auto(b, filas, p) if filas else [])
        descs[b] = desc or PIE
    desc_comp = p["desc_completo"]
    if not capitulos_de_texto(desc_comp) and all(durs.get(b) for b in (1, 2, 3)):
        filas, caps, offset = subtitulos(yt, id_comp), [], 0
        for b in (1, 2, 3):
            del_bloque = [(t - offset, x) for t, x in filas if offset <= t < offset + durs[b]]
            caps += [(t + offset, nombre or f"Bloque {b}") for t, nombre in (capitulos_auto(b, del_bloque, p) if del_bloque else [(0, "")])]
            offset += durs[b]
        desc_comp = con_capitulos(desc_comp, caps)
    descs["completo"] = desc_comp or PIE

    # 3. Títulos, descripciones y publicación programada.
    #    Semana: completo el domingo, entrevista el miércoles y B3 (si se sube) el jueves. "ahora": todo ya, completo
    #    primero y un minuto entre cada uno. Siempre el completo antes, para que la entrevista lo tenga como video relacionado.
    minimo = datetime.now(timezone.utc) + timedelta(minutes=3)
    dias = {"completo": 0, 2: 3, 3: 4} if MODO != "ahora" else {"completo": 0, 2: 0, 3: 0}
    cuando = {clave: max(CUANDO + timedelta(days=dias[clave]), minimo) + timedelta(minutes=k if MODO == "ahora" else 0)
              for k, clave in enumerate(["completo"] + SUBE)}
    programados = 0
    videos = [(id_comp, p["titulo_completo"], descs["completo"], "completo")] + [(ids[b], p[f"titulo_b{b}"], descs[b], b) for b in SUBE]
    for vid, titulo, desc, clave in videos:
        if not titulo:
            raise RuntimeError("Faltan títulos en la tarjeta del programa")
        actual = yt.videos().list(part="status", id=vid).execute()["items"][0]["status"]
        cuerpo = {"id": vid, "snippet": {"title": titulo[:100], "description": desc, "categoryId": "17",
                                         "defaultLanguage": "es", "defaultAudioLanguage": "es"}}
        partes = "snippet"
        if actual["privacyStatus"] != "public":
            cuerpo["status"] = {"privacyStatus": "private", "publishAt": cuando[clave].strftime("%Y-%m-%dT%H:%M:%SZ"),
                                "selfDeclaredMadeForKids": False, "embeddable": True}
            partes = "snippet,status"
            programados += 1
        yt.videos().update(part=partes, body=cuerpo).execute()
    DIAS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]
    NOMBRE = {"completo": "completo", 2: "entrevista", 3: "B3"}
    agenda = ", ".join(f"{NOMBRE[c]} {DIAS[t.astimezone(UY).weekday()]} {t.astimezone(UY):%d/%m %H:%M}" for c, t in cuando.items())
    log(f"Títulos y descripciones cargados. Agenda: {agenda}")
    vinculadas = rpc("pub_vincular_notas", p_programa=PROG_ID)
    if vinculadas:
        log(f"{vinculadas} nota(s) recibieron el link de su video")

    # 4. Lista de la temporada: el programa nuevo va arriba de todo (completo, entrevista y B3).
    items, tok = [], None
    while True:
        r = yt.playlistItems().list(part="contentDetails", playlistId=LISTA, maxResults=50, pageToken=tok).execute()
        items += r["items"]
        tok = r.get("nextPageToken")
        if not tok:
            break
    en_lista = {i["contentDetails"]["videoId"] for i in items}
    for pos, (vid, _, _, _) in enumerate(videos):
        if vid not in en_lista:
            yt.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": LISTA, "position": pos,
                                      "resourceId": {"kind": "youtube#video", "videoId": vid}}}).execute()
    def en(lista):
        ids_, tok_ = set(), None
        while True:
            r_ = yt.playlistItems().list(part="contentDetails", playlistId=lista, maxResults=50, pageToken=tok_).execute()
            ids_ |= {i["contentDetails"]["videoId"] for i in r_["items"]}
            tok_ = r_.get("nextPageToken")
            if not tok_:
                return ids_
    if id_comp not in en(LISTA_COMPLETOS):   # al final: la lista va en orden de emisión
        yt.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": LISTA_COMPLETOS,
                                  "resourceId": {"kind": "youtube#video", "videoId": id_comp}}}).execute()
    if ids[2] not in en(LISTA_ENTREVISTAS):  # arriba de todo: la más nueva primero
        yt.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": LISTA_ENTREVISTAS, "position": 0,
                                  "resourceId": {"kind": "youtube#video", "videoId": ids[2]}}}).execute()
    log("Listas actualizadas (temporada, programas completos y entrevistas)")

    # 4b. El programa anterior ofrece este: "▶️ Siguiente programa" en su descripción (la pantalla final la pone la tarea de Studio)
    try:
        ant = rpc("pub_programa", p_id=f"p{n - 1}")
        id_ant = id_yt((ant or {}).get("yt_completo"))
        if id_ant:
            s = yt.videos().list(part="snippet", id=id_ant).execute()["items"][0]["snippet"]
            titulo_nuevo = p["titulo_completo"] or f"Aire de Mar #{n}"
            linea = f"▶️ Siguiente programa: {titulo_nuevo}\nhttps://youtu.be/{id_comp}"
            # Se agrega, o se actualiza si el sábado salió con el título provisorio
            cuerpo_ant = re.sub(r"▶️ Siguiente programa:[^\n]*\n[^\n]*", "", s.get("description", "")).replace(PIE, "").strip()
            nueva = "\n\n".join(x for x in [cuerpo_ant, linea, PIE] if x)
            if nueva != s.get("description", ""):
                s["description"] = nueva
                yt.videos().update(part="snippet", body={"id": id_ant, "snippet": {k: s[k] for k in
                                   ("title", "description", "categoryId", "defaultLanguage", "defaultAudioLanguage", "tags") if k in s}}).execute()
                log(f"El #{n - 1} ahora ofrece el #{n} en la descripción")
    except Exception as e:
        log(f"No se pudo sumar el siguiente programa al #{n - 1}: {str(e)[:120]}")

    # 5. Aviso a Floppy (solo la revisión del sábado)
    if MODO == "sabado":
        gmail = build("gmail", "v1", credentials=Credentials.from_authorized_user_info(json.loads(os.environ["GMAIL_TOKEN"])))
        mail_floppy(gmail, p, agenda, videos, cuando)
        log("Mail a Floppy enviado")

    ya = max(cuando.values()) <= datetime.now(timezone.utc) + timedelta(minutes=6)
    if not programados:
        estado, detalle = "publicada", f"Textos y capítulos actualizados en YouTube ({datetime.now(UY):%d/%m %H:%M})."
    elif ya:
        estado, detalle = "publicada", f"Publicado: {agenda}."
    else:
        estado, detalle = "programada", f"Programado en YouTube: {agenda}."
    avisar(pub_estado=estado, pub_progreso=100, yt=True, etapa=4 if estado == "publicada" else p["etapa"],
           pub_detalle=detalle + (" Mail enviado a Floppy." if MODO == "sabado" else "")
           + " Falta asignar el completo como video relacionado de la entrevista (en Studio).")
    log("Listo")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log("Falló la publicación del programa")
        if MODO == "zocalo":
            raise
        try:
            avisar(pub_estado="error", pub_progreso=-1, pub_detalle=f"Error: {str(e)[:300]}")
            mail_error(str(e))
        finally:
            sys.exit(1)
