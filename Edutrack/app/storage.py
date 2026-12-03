import hashlib
import io
import pathlib
import warnings
import zipfile

import httpx
from fastapi import HTTPException
from PIL import Image

from .domain import parse_csv

MAX_FILE = 4 * 1024 * 1024
MAX_BATCH = 20 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16_000_000


def decode_file(name, data, source=""):
    name = pathlib.PurePosixPath(name.replace("\\", "/")).name[:240]
    if not data or len(data) > MAX_FILE:
        raise ValueError("Cada archivo debe pesar entre 1 byte y 4 MB.")
    ext = pathlib.Path(name).suffix.lower()
    draft = {"rows": [], "notes": ""}
    if ext == ".csv":
        draft = parse_csv(data).model_dump()
        mime = "text/csv"
    elif ext in {".jpg", ".jpeg", ".png"}:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as im:
                if im.format not in {"JPEG", "PNG"} or im.width * im.height > 16_000_000:
                    raise ValueError("Imagen no admitida o demasiado grande.")
                mime = Image.MIME[im.format]
                im.verify()
    else:
        raise ValueError("Use JPEG, PNG, CSV o ZIP con esos archivos.")
    return dict(
        filename=name,
        source=source[:240],
        mime=mime,
        size=len(data),
        blob=data,
        sha256=hashlib.sha256(data).hexdigest(),
        draft=draft,
    )


def unpack(name, data):
    if len(data) > MAX_BATCH:
        raise ValueError("Máximo 20 MB por carga.")
    if not name.lower().endswith(".zip"):
        return [decode_file(name, data)]
    result, total = [], 0
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        entries = [i for i in z.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
        if len(entries) > 50:
            raise ValueError("Máximo 50 archivos por ZIP.")
        for entry in entries:
            path = pathlib.PurePosixPath(entry.filename.replace("\\", "/"))
            if path.is_absolute() or ".." in path.parts or entry.flag_bits & 1:
                raise ValueError("ZIP con ruta insegura o cifrado no admitido.")
            total += entry.file_size
            if total > MAX_BATCH or entry.file_size > MAX_FILE:
                raise ValueError("ZIP expandido excede el límite de tamaño.")
            result.append(decode_file(entry.filename, z.read(entry), pathlib.Path(name).name))
    if not result:
        raise ValueError("El ZIP está vacío.")
    return result


class Storage:
    def __init__(self, config):
        self.config = config

    def client(self):
        c = self.config
        return httpx.Client(
            base_url=c.supabase_url + "/storage/v1/",
            timeout=25,
            headers={"apikey": c.supabase_secret, "Authorization": "Bearer " + c.supabase_secret},
        )

    def put(self, key, data, mime):
        c = self.config
        with self.client() as client:
            bucket = client.get("bucket/" + c.bucket)
            if bucket.status_code == 404:
                r = client.post(
                    "bucket",
                    json={
                        "id": c.bucket,
                        "name": c.bucket,
                        "public": False,
                        "file_size_limit": MAX_FILE,
                        "allowed_mime_types": ["image/jpeg", "image/png", "text/csv"],
                    },
                )
                if r.status_code not in (200, 201):
                    raise HTTPException(503, "No se pudo preparar el almacenamiento privado.")
                bucket = client.get("bucket/" + c.bucket)
            if bucket.status_code != 200 or bucket.json().get("public") is not False:
                raise HTTPException(503, "El bucket debe existir y ser privado.")
            r = client.post(
                f"object/{c.bucket}/{key}", content=data, headers={"Content-Type": mime, "x-upsert": "true"}
            )
            if r.status_code not in (200, 201):
                raise HTTPException(503, "No se pudo guardar el original. Puede reintentar.")

    def get(self, doc):
        if doc.blob is not None:
            return doc.blob
        with self.client() as client:
            r = client.get(f"object/authenticated/{self.config.bucket}/{doc.storage_key}")
            if r.status_code != 200:
                raise HTTPException(503, "El original no está disponible temporalmente.")
            return r.content
