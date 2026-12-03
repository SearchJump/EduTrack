import csv
import io
from datetime import date
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from ..db import get_db
from ..models import User, Enrollment
from ..security import current_user, require_role, school_for
from ..policy import student_ids, check_course
from ..services import attendance_rows, attendance_metric, audit
from .attendance import summaries
from .academics import profile

router = APIRouter()
font_dir = Path(__file__).resolve().parents[2] / "vendor/fonts"
pdfmetrics.registerFont(TTFont("EduSans", str(font_dir / "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("EduSansBold", str(font_dir / "DejaVuSans-Bold.ttf")))


@router.get("/sociology")
def sociology(
    course_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "directivo", "orientacion")
    school = school_for(db, user)
    if not school.synthetic:
        raise HTTPException(403, "Vista solo sintética.")
    ids = student_ids(db, user)
    if course_id:
        check_course(db, user, course_id)
        ids = list(
            db.scalars(
                select(Enrollment.student_id).where(
                    Enrollment.school_id == user.school_id,
                    Enrollment.student_id.in_(ids),
                    Enrollment.course_id == course_id,
                )
            )
        )
    users = list(db.scalars(select(User).where(User.school_id == user.school_id, User.id.in_(ids))))
    zones = []
    for zone in sorted({u.zone or "Sin zona" for u in users}):
        group = [u for u in users if (u.zone or "Sin zona") == zone]
        if len(group) < 5:
            zones.append(
                {"zone": zone, "suppressed": True, "sample": None, "percentage": None, "trend": []}
            )
            continue
        records = [
            (r, s)
            for u in group
            for r, s in attendance_rows(db, user.school_id, sid=u.id, start=start, end=end)
        ]
        zones.append(
            {
                "zone": zone,
                "suppressed": False,
                "sample": len(group),
                **attendance_metric([r.status for r, s in records], school.policies),
                "trend": [
                    {
                        "day": day.isoformat(),
                        **attendance_metric(
                            [r.status for r, s in records if s.day == day], school.policies
                        ),
                    }
                    for day in sorted({s.day for r, s in records})
                ],
            }
        )
    return {"minimum": 5, "zones": zones}


def safe(value):
    text = str(value) if value is not None else "Sin datos"
    return "'" + text if text[:1] in "=+-@\t\r" else text


@router.get("/reports/attendance.csv")
def csv_report(
    course_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    rows = summaries(start, end, course_id, user, db)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Curso", "Asistencia %", "Presencias", "Oportunidades", "Desde", "Hasta"])
    for r in rows:
        writer.writerow(
            [safe(r[k]) for k in ["name", "percentage", "present", "eligible", "from", "to"]]
        )
    audit(db, user, "exportar", "attendance_csv")
    return Response(
        out.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=asistencia-sintetica.csv"},
    )


@router.get("/reports/attendance.pdf")
def pdf_report(
    course_id: int | None = None,
    start: date | None = None,
    end: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    rows = summaries(start, end, course_id, user, db)
    out = io.BytesIO()
    styles = getSampleStyleSheet()
    for style in styles.byName.values():
        style.fontName = "EduSans"
    styles["Title"].fontName = "EduSansBold"
    styles["Title"].textColor = colors.HexColor("#0f172a")
    doc = SimpleDocTemplate(
        out, pagesize=landscape(A4), rightMargin=40, leftMargin=40, topMargin=35, bottomMargin=35
    )
    table = Table(
        [["Curso", "Asistencia", "Presencias", "Oportunidades", "Desde", "Hasta"]]
        + [
            [
                r["name"],
                f"{r['percentage']}%" if r["percentage"] is not None else "Sin datos",
                r["present"],
                r["eligible"],
                str(r["from"] or "—"),
                str(r["to"] or "—"),
            ]
            for r in rows
        ],
        colWidths=[110, 100, 95, 105, 125, 125],
        repeatRows=1,
    )
    table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "EduSans"),
                ("FONTNAME", (0, 0), (-1, 0), "EduSansBold"),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("PADDING", (0, 0), (-1, -1), 12),
                ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cbd5e1")),
            ]
        )
    )
    doc.build(
        [
            Paragraph("EduTrack | Informe de asistencia", styles["Title"]),
            Paragraph("DATOS SINTÉTICOS · Piloto local · Uso de prueba", styles["Normal"]),
            Spacer(1, 20),
            table,
            Spacer(1, 20),
            Paragraph(
                "Porcentaje del curso = 100 × (presentes + tardías) / (registros − justificados). Cada alumno y fecha aportan una oportunidad. El porcentaje individual usa únicamente sus registros. Sin denominador se informa «Sin datos».",
                styles["Normal"],
            ),
        ]
    )
    audit(db, user, "exportar", "attendance_pdf")
    return Response(
        out.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=asistencia-sintetica.pdf"},
    )


@router.get("/reports/student/{student_id}")
def export_student(
    student_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    result = profile(student_id, user, db)
    audit(db, user, "exportar", "student_profile", student_id)
    return result
