import os
from datetime import date, time, timedelta
from sqlalchemy import select
from .db import SessionLocal
from .models import (
    School,
    SchoolYear,
    Term,
    Role,
    User,
    Course,
    CourseSchedule,
    RoleAssignment,
    Subject,
    TeacherAssignment,
    Enrollment,
    AttendanceSession,
    AttendanceRecord,
    Assessment,
    Grade,
    Assignment,
    Submission,
    TeacherNote,
    EvaluationEligibility,
    TeacherEvaluation,
    GuardianLink,
    SupportGrant,
    Notice,
)
from .security import passwords
from .config import settings, now
from .policy import local_now
from .services import recompute_risk, notify


def seed(db):
    if not settings.synthetic_data:
        raise RuntimeError("Synthetic seeding disabled")
    if db.scalar(select(School).limit(1)):
        return "Existing database left unchanged."
    password = os.environ.get("SEED_PASSWORD", "")
    if len(password) < 12:
        raise RuntimeError("Set SEED_PASSWORD to at least 12 characters")
    encoded = passwords.hash(password)

    def add(model, **kw):
        r = model(**kw)
        db.add(r)
        db.flush()
        return r

    for name in [
        "alumno",
        "tutor",
        "docente",
        "preceptor",
        "directivo",
        "orientacion",
        "admin",
        "moderador",
    ]:
        add(Role, name=name)
    policies = {
        "note_edit_business_days": 5,
        "late_is_present": True,
        "excused_excluded": True,
        "feedback_min_sample": 5,
        "classroom_adjustment": -0.5,
        "incident_retention_days": 90,
        "grade_low": 6,
        "attendance_low": 85,
        "missing_work_low": 2,
        "decline_points": 1,
        "attendance_decline_points": 10,
        "risk_high_score": 4,
    }
    school = add(School, name="Escuela Horizonte · Datos sintéticos", policies=policies)
    other = add(School, name="Escuela de aislamiento · Sintética", policies={})
    today = local_now(school).date()
    year = add(SchoolYear, school_id=school.id, year=today.year)
    term = add(
        Term,
        school_id=school.id,
        school_year_id=year.id,
        name="Período piloto",
        starts=date(today.year, 1, 1),
        ends=date(today.year, 12, 31),
    )
    previous = add(
        Term,
        school_id=school.id,
        school_year_id=year.id,
        name="Período anterior sintético",
        starts=date(today.year - 1, 1, 1),
        ends=date(today.year - 1, 12, 31),
    )

    def user(username, name, role, sid=school.id, zone=None):
        return add(
            User,
            school_id=sid,
            username=username,
            name=name + " · demo",
            role=role,
            email=username + "@school.invalid",
            password_hash=encoded,
            zone=zone,
        )

    staff = {}
    names = {
        "preceptor": ["Juan Rivera", "Lucía Torres"],
        "directivo": ["Ana Molina", "Diego Luna"],
        "docente": ["Prof. Carlos Martínez", "Prof. Elena Silva"],
        "tutor": ["María Gómez", "Pablo Rojas"],
        "orientacion": ["Gabinete: Inés", "Gabinete: Omar"],
        "admin": ["Administración técnica", "Soporte técnico"],
    }
    for role in names:
        for i, name in enumerate(names[role], 1):
            staff[role + str(i)] = user(role + str(i), name, role)
    for u in [staff["directivo1"], staff["directivo2"]]:
        add(RoleAssignment, school_id=school.id, user_id=u.id, role=u.role, course_id=None)
    add(
        RoleAssignment,
        school_id=school.id,
        user_id=staff["directivo2"].id,
        role="moderador",
        course_id=None,
    )
    subjects = [add(Subject, school_id=school.id, name=n) for n in ["Matemática", "Lengua"]]
    days = []
    day = today
    while len(days) < 2:
        day -= timedelta(days=1)
        if day.weekday() < 5:
            days.append(day)
    days.sort()
    allstudents = []
    for ci, name in enumerate(["6to A", "6to B", "6to F"]):
        c = add(Course, school_id=school.id, name=name, school_year_id=year.id)
        for weekday in range(5):
            add(
                CourseSchedule,
                school_id=school.id,
                course_id=c.id,
                weekday=weekday,
                starts=time(8 if ci == 0 else 12),
                ends=time([13, 17, 18][ci]),
            )
        for username in ["preceptor1"] + (["preceptor2"] if ci > 0 else []):
            add(
                RoleAssignment,
                school_id=school.id,
                user_id=staff[username].id,
                role="preceptor",
                course_id=c.id,
            )
        teacher = staff["docente1" if ci < 2 else "docente2"]
        subject = subjects[0 if ci < 2 else 1]
        for t in [term, previous]:
            add(
                TeacherAssignment,
                school_id=school.id,
                teacher_id=teacher.id,
                course_id=c.id,
                subject_id=subject.id,
                term_id=t.id,
            )
        group = []
        for j in range(20):
            idx = ci * 20 + j + 1
            n = (
                ["Sofía Gómez", "Lucas Rojas", "Valentina Paz", "Mateo Silva"][j]
                if j < 4
                else f"Estudiante {idx:02d}"
            )
            s = user(
                f"alumno{idx}",
                n + " · " + name,
                "alumno",
                zone="Zona Norte" if j < 10 else "Zona Centro" if j < 18 else "Zona pequeña",
            )
            group.append(s)
            allstudents.append(s)
            add(
                Enrollment,
                school_id=school.id,
                student_id=s.id,
                course_id=c.id,
                starts=term.starts,
                ends=term.ends,
            )
            add(
                EvaluationEligibility,
                school_id=school.id,
                student_id=s.id,
                teacher_id=teacher.id,
                course_id=c.id,
                term_id=term.id,
                used=2 <= j < (8 if ci < 2 else 5),
            )
        for day in days:
            session = add(
                AttendanceSession,
                school_id=school.id,
                course_id=c.id,
                day=day,
                author_id=staff["preceptor1"].id,
                created_at=now() - timedelta(days=(today - day).days),
                updated_at=now() - timedelta(days=(today - day).days),
            )
            for j, s in enumerate(group):
                add(
                    AttendanceRecord,
                    school_id=school.id,
                    session_id=session.id,
                    student_id=s.id,
                    author_id=staff["preceptor1"].id,
                    status="ausente"
                    if j >= 20 - [2, 1, 3][ci]
                    else "tarde"
                    if j == 1
                    else "presente",
                    created_at=session.created_at,
                    updated_at=session.updated_at,
                )
        for ai, ago in enumerate([20, 10, 2]):
            a = add(
                Assessment,
                school_id=school.id,
                teacher_id=teacher.id,
                course_id=c.id,
                subject_id=subject.id,
                title=f"Evaluación {ai + 1}",
                day=today - timedelta(days=ago),
                created_at=now() - timedelta(days=ago),
                updated_at=now() - timedelta(days=ago),
            )
            for j, s in enumerate(group):
                add(
                    Grade,
                    school_id=school.id,
                    assessment_id=a.id,
                    student_id=s.id,
                    author_id=teacher.id,
                    value=[7, 6, 4][ai] if j == 0 else 7 + (j % 3),
                    created_at=a.created_at,
                    updated_at=a.updated_at,
                )
        for ai in range(4):
            a = add(
                Assignment,
                school_id=school.id,
                teacher_id=teacher.id,
                course_id=c.id,
                subject_id=subject.id,
                title=f"TP {ai + 1}: práctica guiada",
                due=today - timedelta(days=ai + 1),
                created_at=now() - timedelta(days=7),
                updated_at=now() - timedelta(days=7),
            )
            for j, s in enumerate(group):
                add(
                    Submission,
                    school_id=school.id,
                    assignment_id=a.id,
                    student_id=s.id,
                    status="pendiente" if j == 0 or (j == 1 and ai == 0) else "presentado",
                    submitted_at=None if j == 0 else now() - timedelta(days=5),
                    created_at=a.created_at,
                    updated_at=a.updated_at,
                )
        for j in [0, 1]:
            add(
                TeacherNote,
                school_id=school.id,
                student_id=group[j].id,
                course_id=c.id,
                author_id=teacher.id,
                text="Actividad de apoyo acordada. Revisar ejemplos y resolver dudas en clase.",
                visibility="familia",
                created_at=now() - timedelta(days=2 if j == 0 else 12),
                updated_at=now() - timedelta(days=2 if j == 0 else 12),
            )
        add(
            TeacherNote,
            school_id=school.id,
            student_id=group[0].id,
            course_id=c.id,
            author_id=teacher.id,
            text="Recordatorio personal sintético: preparar material diferenciado.",
            visibility="personal",
            created_at=now(),
            updated_at=now(),
        )
        for t in [previous, term]:
            for j in range(6 if ci < 2 else 3):
                add(
                    TeacherEvaluation,
                    school_id=school.id,
                    teacher_id=teacher.id,
                    course_id=c.id,
                    term_id=t.id,
                    score=4 if j < 5 else 5,
                    comment="",
                    approved_comment="Los ejemplos ayudan; sería útil reservar tiempo para preguntas."
                    if j == 0
                    else "",
                    moderation="aprobado",
                )
    for s in [allstudents[0], allstudents[20]]:
        add(GuardianLink, school_id=school.id, guardian_id=staff["tutor1"].id, student_id=s.id)
    add(
        GuardianLink,
        school_id=school.id,
        guardian_id=staff["tutor2"].id,
        student_id=allstudents[1].id,
    )
    for username, s in [("orientacion1", allstudents[0]), ("orientacion2", allstudents[20])]:
        add(
            SupportGrant,
            school_id=school.id,
            staff_id=staff[username].id,
            student_id=s.id,
            purpose="Acompañamiento pedagógico piloto autorizado",
            expires=today + timedelta(days=30),
        )
    y = add(SchoolYear, school_id=other.id, year=today.year)
    c = add(Course, school_id=other.id, school_year_id=y.id, name="6to X")
    u = user("externo1", "Alumno de otra escuela", "alumno", other.id)
    add(
        Enrollment,
        school_id=other.id,
        student_id=u.id,
        course_id=c.id,
        starts=term.starts,
        ends=term.ends,
    )
    d = user("externo_directivo", "Directivo externo", "directivo", other.id)
    add(RoleAssignment, school_id=other.id, user_id=d.id, role="directivo", course_id=None)
    add(
        Notice,
        school_id=school.id,
        author_id=staff["directivo1"].id,
        title="Bienvenidos al piloto local",
        body="Todos los datos son ficticios. La información permite ensayar apoyos, asistencias y correcciones.",
        at=now(),
    )
    for s in allstudents:
        recompute_risk(db, school.id, s.id)
    notify(
        db,
        school.id,
        allstudents[0].id,
        "Plan de acompañamiento",
        "Consulta las próximas entregas y acuerda un horario para resolver dudas.",
        staff["preceptor1"].id,
    )
    return "Seed complete: 60 students; attendance 6to A 90%, 6to B 95%, 6to F 85%."


if __name__ == "__main__":
    with SessionLocal.begin() as db:
        print(seed(db))
