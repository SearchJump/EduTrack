import csv
import io
import math
import unicodedata
from collections import defaultdict
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


def normalize(value):
    return " ".join(unicodedata.normalize("NFKC", value).strip().casefold().split())


class DraftRow(BaseModel):
    model_config = ConfigDict(extra="forbid")
    student_key: str = Field(default="", max_length=100)
    student_name: str = Field(default="", max_length=140)
    year: int | None = Field(default=None, ge=2000, le=2100)
    course: str = Field(default="", max_length=40)
    division: str = Field(default="", max_length=40)
    subject: str = Field(default="", max_length=120)
    term: int | None = Field(default=None, ge=1, le=3)
    kind: Literal["numeric", "code", "blank", "unclear"] = "unclear"
    raw_value: str = Field(default="", max_length=120)
    notes: str = Field(default="", max_length=500)
    checked: bool = False

    @field_validator("student_key", "student_name", "course", "division", "subject", "raw_value", "notes")
    @classmethod
    def clean(cls, value):
        return value.strip()


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rows: list[DraftRow] = Field(default_factory=list, max_length=500)
    notes: str = Field(default="", max_length=2000)


def numeric(row):
    if row.kind != "numeric":
        return None
    try:
        n = float(row.raw_value.replace(",", "."))
    except ValueError:
        return None
    return n if math.isfinite(n) and 1 <= n <= 10 else None


def row_key(row):
    return (
        normalize(row.student_key),
        row.year,
        normalize(row.course),
        normalize(row.division),
        normalize(row.subject),
        row.term,
    )


def problems(draft, require_checked=True):
    errors, seen = [], set()
    if not draft.rows:
        errors.append("La planilla no tiene filas.")
    for i, row in enumerate(draft.rows, 1):
        prefix = f"Fila {i}: "
        if not all(
            [row.student_key, row.student_name, row.year, row.course, row.division, row.subject, row.term]
        ):
            errors.append(prefix + "complete identidad, año, curso, división, materia y trimestre.")
        if row.kind == "unclear":
            errors.append(prefix + "resuelva el dato ilegible antes de aprobar.")
        if row.kind == "numeric" and numeric(row) is None:
            errors.append(prefix + "la nota numérica debe estar entre 1 y 10.")
        if row.kind == "code" and not row.raw_value:
            errors.append(prefix + "falta el código original.")
        if row.kind == "blank" and row.raw_value:
            errors.append(prefix + "un casillero vacío no puede tener valor.")
        if require_checked and not row.checked:
            errors.append(prefix + "falta la revisión humana.")
        key = row_key(row)
        if key in seen:
            errors.append(prefix + "duplicada en este documento.")
        seen.add(key)
    return errors


CSV_FIELDS = list(DraftRow.model_fields)


def parse_csv(blob):
    text = blob.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or set(reader.fieldnames) - set(CSV_FIELDS):
        raise ValueError("Use los encabezados de la plantilla CSV (UTF-8).")
    rows = []
    for row in reader:
        if len(rows) >= 500:
            raise ValueError("Máximo 500 filas por CSV.")
        row["checked"] = False
        for key in ("year", "term"):
            row[key] = row.get(key) or None
        rows.append(DraftRow.model_validate(row))
    return Draft(rows=rows)


def safe_cell(value):
    value = "" if value is None else str(value)
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@", "\t", "\r", "\n")) else value


def csv_text(rows, fields):
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(fields)
    for row in rows:
        writer.writerow([safe_cell(row.get(k)) for k in fields])
    return "\ufeff" + out.getvalue()


def grade_dict(g):
    return {
        k: getattr(g, k)
        for k in [
            "id",
            "document_id",
            "student_key",
            "student_name",
            "year",
            "course",
            "division",
            "subject",
            "term",
            "kind",
            "raw_value",
            "value",
            "notes",
            "version",
            "approved_at",
        ]
    }


def summarize(grades):
    rows = [grade_dict(g) if not isinstance(g, dict) else g for g in grades]
    numbers = [r["value"] for r in rows if r["kind"] == "numeric" and r["value"] is not None]
    by_subject, students, pairs = defaultdict(list), set(), defaultdict(dict)
    for r in rows:
        students.add(r["student_key"])
        if r["value"] is not None:
            by_subject[r["subject"]].append(r["value"])
            key = (r["student_key"], r["year"], r["course"], r["division"], r["subject"])
            pairs[key][r["term"]] = r
    changes = []
    for key, terms in pairs.items():
        for term in (2, 3):
            if term in terms and term - 1 in terms:
                current, previous = terms[term], terms[term - 1]
                changes.append(
                    {
                        "student_key": key[0],
                        "student_name": current["student_name"],
                        "year": key[1],
                        "course": key[2],
                        "division": key[3],
                        "subject": key[4],
                        "from_term": term - 1,
                        "to_term": term,
                        "previous": previous["value"],
                        "current": current["value"],
                        "delta": round(current["value"] - previous["value"], 2),
                        "evidence": [previous["id"], current["id"]],
                    }
                )
    return {
        "students": len(students),
        "records": len(rows),
        "numeric_records": len(numbers),
        "blank_records": sum(r["kind"] == "blank" for r in rows),
        "code_records": sum(r["kind"] == "code" for r in rows),
        "mean": round(sum(numbers) / len(numbers), 2) if numbers else None,
        "subjects": [
            {"subject": s, "count": len(v), "mean": round(sum(v) / len(v), 2)}
            for s, v in sorted(by_subject.items())
        ],
        "changes": sorted(changes, key=lambda r: r["delta"]),
        "coverage_note": "Cobertura de los registros aprobados; no representa la matrícula completa. "
        "Sin datos de asistencia ni entregas. Un blanco no es un cero. "
        "Las variaciones comparan la misma materia y trimestres consecutivos; "
        "no son diagnósticos ni predicciones de abandono.",
    }
