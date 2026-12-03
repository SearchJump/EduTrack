/** EduTrack team · implementation: Nicolás Medina · browser-only simulated workflows; never a real authorization service. */
import { ApiError, type Row } from "./api";

export function enrich(state: Row) {
  for (const name of [
    "corrections",
    "interventions",
    "messages",
    "misconduct",
    "feedback_responses",
    "audit",
    "acknowledgements",
  ])
    state[name] ||= [];
  state.saved_keys ||= {};
  state.demo_document ||= {
    id: 1,
    status: "draft",
    version: 1,
    rows: [],
    notes: "Planilla de ejemplo · datos simulados",
  };

}

type Context = {
  state: Row;
  user: Row;
  studentIds: number[];
  courseIds: number[];
};
export function withinEditWindow(state: Row, record: Row) {
  const start = new Date(record.created_at),
    end = new Date(state.clock),
    school = state.schools.find((s: Row) => s.id === record.school_id);
  if (!Number.isFinite(start.getTime())) return false;
  let days = 0;
  while (start < end) {
    start.setUTCDate(start.getUTCDate() + 1);
    if (start <= end && ![0, 6].includes(start.getUTCDay())) days++;
  }
  return days <= school.policies.note_edit_business_days;
}
export function operation(
  path: string,
  method: string,
  data: Row,
  context: Context,
): { value: any } | undefined {
  const { state, user: u, studentIds, courseIds } = context;
  const url = new URL(path, "https://demo.invalid"),
    p = url.pathname;
  const rows = (name: string): Row[] => (state[name] ||= []);
  const fail = (message: string, status = 422): never => {
    throw new ApiError(message, status);
  };
  const allow = (...roles: string[]) => {
    if (!roles.includes(u.role))
      fail("Probá esta acción con el perfil correspondiente.", 403);
  };
  const own = (name: string, id: number) =>
    rows(name).find((r) => r.id === id && r.school_id === u.school_id) ||
    fail("Registro simulado no encontrado.", 404);
  const student = (id: number) => {
    if (!studentIds.includes(id))
      fail("Estudiante fuera del perfil de prueba.", 404);
  };
  const course = (id: number) => {
    if (!courseIds.includes(id)) fail("Curso fuera del perfil de prueba.", 404);
  };
  const text = (value: any, min = 1, max = 2000) => {
    if (
      typeof value !== "string" ||
      value.trim().length < min ||
      value.length > max
    )
      fail("Completá el texto y revisá su extensión.");
    return value.trim();
  };
  const version = (r: Row) => {
    if (r.version !== data.version)
      fail("El registro cambió. Recargá antes de continuar.", 409);
  };
  const log = (
    type: string,
    id: number,
    action: string,
    before: Row = {},
    after: Row = {},
    reason = "",
  ) => {
    rows("audit").push({
      id: Math.max(0, ...rows("audit").map((r) => r.id)) + 1,
      at: state.clock,
      actor_id: u.id,
      action,
      record_type: type,
      record_id: id,
      before,
      after,
      reason,
    });
  };
  const add = (name: string, fields: Row): Row => {
    const r: Row = {
      ...fields,
      id: Math.max(0, ...rows(name).map((r) => r.id)) + 1,
      school_id: u.school_id,
      version: 1,
      created_at: state.clock,
      updated_at: state.clock,
    };
    rows(name).push(r);
    log(name, r.id, "Creación simulada");
    return r;
  };
  const change = (name: string, r: Row, fields: Row, reason = "") => {
    const before = structuredClone(r);
    Object.assign(r, fields, {
      version: (r.version || 0) + 1,
      updated_at: state.clock,
    });
    log(name, r.id, "Cambio simulado", before, fields, reason);
    return r;
  };
  const value = (v: any) => ({ value: v });
  const person = (id: number) =>
    rows("users").find((x) => x.id === id)?.name || "Persona de ejemplo";
  const visible = (r: Row) =>
    r.school_id === u.school_id &&
    (!r.student_id || studentIds.includes(r.student_id));
  const table = (kind: string) =>
    ({
      grade: "grades",
      note: "teacher_notes",
      attendance: "attendance_records",
    })[kind] || fail("Tipo de registro inválido.");
  const teaching = (): Row[] =>
    rows("teacher_assignments")
      .filter((a) => a.teacher_id === u.id)
      .map((a) => ({
        ...a,
        course: own("courses", a.course_id).name,
        subject: own("subjects", a.subject_id).name,
        assessments: rows("assessments").filter(
          (r) =>
            r.course_id === a.course_id &&
            r.subject_id === a.subject_id &&
            r.teacher_id === u.id,
        ),
      }));
  const gradeValue = (n: any) => {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 1 || n > 10)
      fail("La calificación debe estar entre 1 y 10.");
    return n;
  };
  const statuses = ["presente", "ausente", "tarde", "justificado"];
  let m: RegExpMatchArray | null;
  if (p === "/demo-document") {
    if (method === "GET") return value(state.demo_document);
    if (!["docente", "directivo", "preceptor"].includes(u.role))
      fail("Elegí docente, dirección o preceptoría para revisar.", 403);
    const doc = state.demo_document;
    version(doc);
    if (doc.status === "approved")
      fail(
        "La planilla ya fue aprobada. Reiniciá la demo para volver a probar.",
        409,
      );
    if (!Array.isArray(data.rows) || data.rows.length > 10)
      fail("Borrador inválido.");
    if (data.approve) {
      if (data.rows.length !== 2)
        fail("Verificá los dos registros de la planilla.");
      const keys = new Set();
      for (const row of data.rows) {
        if (
          !["DEMO-013", "DEMO-014"].includes(row.student_key) ||
          keys.has(row.student_key)
        )
          fail("Usá cada legajo de la planilla una sola vez.");
        keys.add(row.student_key);
        if (!row.checked)
          fail("Marcá cada fila como revisada con el original.");
        gradeValue(Number(row.raw_value));
      }
      const assessment = add("assessments", {
        teacher_id: 5,
        course_id: 1,
        subject_id: 1,
        title: "Planilla simulada revisada",
        day: state.clock.slice(0, 10),
      });
      for (const row of data.rows)
        add("grades", {
          student_id: Number(row.student_key.slice(-3)),
          assessment_id: assessment.id,
          author_id: 5,
          value: Number(row.raw_value),
        });
      doc.status = "approved";
    }
    doc.rows = data.rows.map((r: Row) => ({
      student_key: String(r.student_key || ""),
      raw_value: String(r.raw_value || ""),
      checked: !!r.checked,
    }));
    doc.version++;
    log(
      "demo_document",
      1,
      data.approve
        ? "Planilla simulada aprobada"
        : "Borrador simulado guardado",
    );
    return value(doc);
  }
  if (p === "/teaching") {
    allow("docente");
    return value(teaching());
  }
  if ((m = p.match(/^\/records\/(grade|note|attendance)\/(\d+)\/history$/))) {
    const r = own(table(m[1]), +m[2]);
    student(r.student_id);
    return value(
      rows("audit")
        .filter(
          (e) =>
            [m![1], table(m![1])].includes(e.record_type) &&
            e.record_id === r.id,
        )
        .map((e) => ({ ...e, actor: person(e.actor_id) })),
    );
  }
  if ((m = p.match(/^\/alerts\/(\d+)\/acknowledge$/))) {
    allow("preceptor", "directivo", "orientacion");
    student(+m[1]);
    if (!rows("acknowledgements").some((r) => r.student_id === +m![1]))
      add("acknowledgements", { student_id: +m[1], author_id: u.id });
    return value({ ok: true, simulated: true });
  }
  if ((m = p.match(/^\/students\/(\d+)\/contacts$/))) {
    student(+m[1]);
    const familyIds = rows("guardian_student_links")
      .filter((r) => r.student_id === +m![1])
      .map((r) => r.guardian_id);
    return value({
      staff: rows("users").filter(
        (r) =>
          r.school_id === u.school_id &&
          r.active &&
          ["preceptor", "directivo", "orientacion"].includes(r.role),
      ),
      family: rows("users").filter(
        (r) =>
          r.school_id === u.school_id &&
          (familyIds.includes(r.id) || r.id === +m![1]),
      ),
    });
  }
  if (["/assessments", "/assignments"].includes(p) && method === "POST") {
    allow("docente");
    course(data.course_id);
    if (
      !teaching().some(
        (t) =>
          t.course_id === data.course_id && t.subject_id === data.subject_id,
      )
    )
      fail("Elegí una materia asignada.", 403);
    const name = p.slice(1),
      r = add(name, {
        teacher_id: u.id,
        course_id: data.course_id,
        subject_id: data.subject_id,
        title: text(data.title, 3, 150),
        [name === "assignments" ? "due" : "day"]: text(
          data.due || data.day,
          10,
          10,
        ),
      });
    if (name === "assignments")
      for (const e of rows("enrollments").filter(
        (e) => e.course_id === r.course_id,
      ))
        add("submissions", {
          student_id: e.student_id,
          assignment_id: r.id,
          status: "pendiente",
          submitted_at: null,
        });
    return value(r);
  }
  if ((m = p.match(/^\/assignments\/(\d+)$/)) && method === "PATCH") {
    allow("docente");
    const r = own("assignments", +m[1]);
    if (r.teacher_id !== u.id) fail("Solo el docente asignado.", 403);
    version(r);
    return value(
      change(
        "assignments",
        r,
        {
          title: text(data.title || r.title, 3, 150),
          due: text(data.due || r.due, 10, 10),
        },
        text(data.reason, 10),
      ),
    );
  }
  if ((m = p.match(/^\/submissions\/(\d+)$/)) && method === "PATCH") {
    allow("docente");
    const r = own("submissions", +m[1]);
    student(r.student_id);
    if (own("assignments", r.assignment_id).teacher_id !== u.id)
      fail("Solo el docente asignado.", 403);
    version(r);
    if (!["pendiente", "presentado", "justificado"].includes(data.status))
      fail("Estado de entrega inválido.");
    return value(
      change("submissions", r, {
        status: data.status,
        submitted_at: data.status === "presentado" ? state.clock : null,
      }),
    );
  }
  if (["/grades", "/notes"].includes(p) && method === "POST") {
    allow("docente");
    student(data.student_id);
    if (p === "/notes") {
      course(data.course_id);
      if (!["familia", "personal"].includes(data.visibility))
        fail("Visibilidad inválida.");
      return value(
        add("teacher_notes", {
          student_id: data.student_id,
          course_id: data.course_id,
          author_id: u.id,
          text: text(data.text, 3),
          visibility: data.visibility,
        }),
      );
    }
    const a = own("assessments", data.assessment_id);
    if (a.teacher_id !== u.id) fail("Solo el docente asignado.", 403);
    if (
      !rows("enrollments").some(
        (e) => e.student_id === data.student_id && e.course_id === a.course_id,
      )
    )
      fail("La evaluación pertenece a otro curso.");
    if (
      rows("grades").some(
        (g) => g.student_id === data.student_id && g.assessment_id === a.id,
      )
    )
      fail("Esta nota ya existe; podés editarla o pedir una corrección.", 409);
    return value(
      add("grades", {
        student_id: data.student_id,
        assessment_id: a.id,
        author_id: u.id,
        value: gradeValue(data.value),
      }),
    );
  }
  if ((m = p.match(/^\/(grades|notes)\/(\d+)$/)) && method === "PATCH") {
    allow("docente");
    const name = m[1] === "notes" ? "teacher_notes" : "grades",
      r = own(name, +m[2]);
    student(r.student_id);
    if (r.author_id !== u.id) fail("Solo quien registró el dato.", 403);
    version(r);
    if (!withinEditWindow(state, r))
      fail("El plazo de edición terminó. Podés solicitar una corrección.", 423);
    return value(
      change(
        name,
        r,
        name === "grades"
          ? { value: gradeValue(data.value) }
          : { text: text(data.text, 3) },
        text(data.reason, 10),
      ),
    );
  }
  if (p === "/corrections") {
    if (method === "GET")
      return value(
        rows("corrections").filter(
          (r) =>
            visible(r) && (u.role === "directivo" || r.requester_id === u.id),
        ),
      );
    allow("alumno", "tutor", "docente", "preceptor");
    const r = own(table(data.record_type), data.record_id);
    student(r.student_id);
    const original =
      data.record_type === "grade"
        ? { value: r.value }
        : data.record_type === "note"
          ? { text: r.text }
          : { status: r.status };
    if (data.record_type === "grade") gradeValue(data.proposal?.value);
    else if (data.record_type === "note") text(data.proposal?.text, 3);
    else if (!statuses.includes(data.proposal?.status))
      fail("Estado inválido.");
    return value(
      add("corrections", {
        record_type: data.record_type,
        record_id: r.id,
        student_id: r.student_id,
        requester_id: u.id,
        reviewer_id: 3,
        reason: text(data.reason, 10),
        original,
        original_version: r.version,
        proposal: data.proposal,
        status: "pendiente",
      }),
    );
  }
  if ((m = p.match(/^\/corrections\/(\d+)\/review$/))) {
    allow("directivo");
    const c = own("corrections", +m[1]);
    version(c);
    student(c.student_id);
    if (c.status !== "pendiente") fail("La solicitud ya fue revisada.", 409);
    const reason = text(data.reason, 10),
      r = own(table(c.record_type), c.record_id);
    if (data.approve && r.version !== c.original_version)
      fail("El original cambió. Creá otra solicitud.", 409);
    if (data.approve) change(table(c.record_type), r, c.proposal, reason);
    return value(
      change("corrections", c, {
        status: data.approve ? "aprobada" : "rechazada",
        decision_reason: reason,
      }),
    );
  }
  if (p === "/interventions") {
    allow("preceptor", "directivo", "orientacion");
    if (method === "GET")
      return value(
        rows("interventions")
          .filter(visible)
          .map((r) => ({
            ...r,
            student: person(r.student_id),
            assigned: person(r.assigned_id),
          })),
      );
    student(data.student_id);
    text(data.reason, 10);
    const assigned = own("users", data.assigned_id);
    if (
      !["preceptor", "directivo", "orientacion"].includes(assigned.role) ||
      !assigned.active
    )
      fail("Elegí un responsable disponible.");
    if (
      ![
        "llamada",
        "reunion",
        "aviso",
        "conversacion",
        "tutoria",
        "apoyo",
        "derivacion",
      ].includes(data.action)
    )
      fail("Acción inválida.");
    if (
      data.action === "conversacion" &&
      (u.role !== "preceptor" || assigned.role !== "preceptor")
    )
      fail("La conversación corresponde a preceptoría.", 403);
    return value(
      add("interventions", {
        ...data,
        author_id: u.id,
        status: "propuesta",
        events: [
          {
            id: 1,
            at: state.clock,
            before: null,
            after: "propuesta",
            note: data.reason,
          },
        ],
      }),
    );
  }
  if ((m = p.match(/^\/interventions\/(\d+)$/)) && method === "PATCH") {
    allow("preceptor", "directivo", "orientacion");
    const r = own("interventions", +m[1]);
    student(r.student_id);
    version(r);
    const transitions: Row = {
      propuesta: ["aprobada", "cancelada"],
      aprobada: ["programada", "completada", "cancelada"],
      programada: ["completada", "cancelada"],
    };
    if (!transitions[r.status]?.includes(data.status))
      fail("Ese cambio de estado no corresponde.", 409);
    const note = text(data.follow_up, 10);
    if (data.status === "programada" && !data.scheduled_at)
      fail("Elegí la fecha del encuentro.");
    const events = [
      ...r.events,
      {
        id: r.events.length + 1,
        at: state.clock,
        before: r.status,
        after: data.status,
        note,
      },
    ];
    return value(
      change("interventions", r, {
        status: data.status,
        follow_up: note,
        scheduled_at: data.scheduled_at,
        events,
      }),
    );
  }
  if (p === "/recipients") {
    allow("preceptor", "directivo", "orientacion");
    return value(
      rows("users").filter(
        (r) => r.school_id === u.school_id && r.active && r.id !== u.id,
      ),
    );
  }
  if (p === "/messages") {
    if (method === "GET")
      return value(
        rows("messages")
          .filter(
            (r) =>
              r.school_id === u.school_id &&
              (r.author_id === u.id || r.recipient_id === u.id),
          )
          .map((r) => ({
            ...r,
            recipient: person(r.recipient_id),
            outbox: null,
          })),
      );
    allow("preceptor", "directivo", "orientacion");
    const title = text(data.title, 3, 150),
      body = text(data.body, 10);
    if (!Array.isArray(data.recipient_ids) || !data.recipient_ids.length)
      fail("Elegí al menos un destinatario ficticio.");
    for (const id of data.recipient_ids)
      if (!own("users", id).active) fail("Destinatario inactivo.");
    const result = data.recipient_ids.map((id: number) =>
      add("messages", {
        author_id: u.id,
        recipient_id: id,
        title,
        body,
        at: state.clock,
        read: false,
        outbox: null,
      }),
    );
    return value({ created: result, simulated: true, external_sent: false });
  }
  if ((m = p.match(/^\/messages\/(\d+)\/read$/))) {
    const r = own("messages", +m[1]);
    if (r.recipient_id !== u.id) fail("Solo el destinatario.", 403);
    return value(change("messages", r, { read: true }));
  }
  if (p === "/misconduct") {
    allow("preceptor", "directivo", "docente", "orientacion");
    if (method === "GET")
      return value(
        rows("misconduct").filter(
          (r) => visible(r) && (u.role !== "docente" || r.author_id === u.id),
        ),
      );
    allow("docente");
    student(data.student_id);
    return value(
      add("misconduct", {
        student_id: data.student_id,
        author_id: u.id,
        evidence: text(data.evidence, 20),
        status: "pendiente",
        adjustment: 0,
        expires: "2026-12-28",
      }),
    );
  }
  if ((m = p.match(/^\/misconduct\/(\d+)\/review$/))) {
    allow("preceptor", "directivo", "orientacion", "docente");
    const r = own("misconduct", +m[1]);
    student(r.student_id);
    version(r);
    if (
      u.role === "docente" &&
      (r.author_id !== u.id ||
        data.status !== "apelado" ||
        r.status !== "confirmado")
    )
      fail("El docente puede apelar su revisión confirmada.", 403);
    if (
      !["confirmado", "rechazado", "apelado", "revocado"].includes(data.status)
    )
      fail("Estado inválido.");
    if (
      data.apply_demo_adjustment &&
      data.status === "confirmado" &&
      !data.resource_reviewed
    )
      fail("Primero documentá la revisión de recursos.");
    return value(
      change("misconduct", r, {
        status: data.status,
        review_reason: text(data.reason, 20),
        adjustment:
          data.status === "confirmado" && data.apply_demo_adjustment ? -0.5 : 0,
      }),
    );
  }
  if (p === "/feedback/responses") {
    allow("docente");
    course(data.course_id);
    own("terms", data.term_id);
    if (
      !teaching().some(
        (t) => t.course_id === data.course_id && t.term_id === data.term_id,
      )
    )
      fail("Elegí un período asignado.", 403);
    return value(
      add("feedback_responses", {
        teacher_id: u.id,
        course_id: data.course_id,
        term_id: data.term_id,
        text: text(data.text, 10, 1000),
        moderation: "pendiente",
      }),
    );
  }
  if (p === "/feedback/moderation") {
    allow("directivo");
    return value({
      comments: rows("teacher_evaluations").filter(
        (r) =>
          r.school_id === u.school_id &&
          r.moderation === "pendiente" &&
          r.comment,
      ),
      responses: rows("feedback_responses").filter(
        (r) => r.school_id === u.school_id && r.moderation === "pendiente",
      ),
    });
  }
  if ((m = p.match(/^\/feedback\/moderation\/(comments|responses)\/(\d+)$/))) {
    allow("directivo");
    const name =
        m[1] === "comments" ? "teacher_evaluations" : "feedback_responses",
      r = own(name, +m[2]);
    return value(
      change(name, r, {
        moderation: data.approve ? "aprobado" : "rechazado",
        [m[1] === "comments" ? "approved_comment" : "text"]: data.approve
          ? text(data.screened_text, 1, 1000)
          : "",
      }),
    );
  }
  if (p === "/notices" && method === "POST") {
    allow("directivo");
    return value(
      add("institutional_notices", {
        author_id: u.id,
        title: text(data.title, 3, 150),
        body: text(data.body, 10),
        at: state.clock,
      }),
    );
  }
  if (p === "/accounts") {
    allow("admin", "directivo");
    if (method === "GET")
      return value(rows("users").filter((r) => r.school_id === u.school_id));
    allow("admin");
    if (
      !/^[a-z0-9_]{3,40}$/.test(data.username) ||
      rows("users").some((r) => r.username === data.username)
    )
      fail("Elegí un usuario de prueba nuevo, sin espacios.");
    if (
      !["docente", "preceptor", "directivo", "orientacion", "admin"].includes(
        data.role,
      )
    )
      fail("Rol inválido.");
    // Never store passwords in a browser demo.
    return value(
      add("users", {
        username: data.username,
        name: text(data.name, 3, 120),
        role: data.role,
        active: data.role === "admin",
        zone: null,
      }),
    );
  }
  if ((m = p.match(/^\/accounts\/(\d+)\/disable$/))) {
    allow("admin");
    const r = own("users", +m[1]);
    if (r.id === u.id) fail("Conservá tu acceso de administración.");
    return value(change("users", r, { active: false }));
  }
  if ((m = p.match(/^\/accounts\/(\d+)\/(assignments|support-grants)$/))) {
    allow("directivo");
    const r = own("users", +m[1]);
    text(data.reason || data.purpose, 10);
    if (m[2] === "support-grants") {
      student(data.student_id);
      add("support_grants", {
        staff_id: r.id,
        student_id: data.student_id,
        expires: text(data.expires, 10, 10),
        purpose: data.purpose,
      });
    } else {
      course(data.course_id);
      if (r.role === "docente")
        add("teacher_assignments", {
          teacher_id: r.id,
          course_id: data.course_id,
          subject_id: own("subjects", data.subject_id).id,
          term_id: own("terms", data.term_id).id,
        });
      else
        add("role_assignments", {
          user_id: r.id,
          role: r.role,
          course_id: data.course_id,
        });
    }
    return value(change("users", r, { active: true }));
  }
  if (p === "/school/config") {
    allow("admin", "directivo");
    return value({
      policies: state.schools.find((s: Row) => s.id === u.school_id).policies,
      subjects: rows("subjects").filter((r) => r.school_id === u.school_id),
      terms: rows("terms").filter((r) => r.school_id === u.school_id),
      assignments: rows("role_assignments").filter(
        (r) => r.school_id === u.school_id,
      ),
      teacher_assignments: rows("teacher_assignments").filter(
        (r) => r.school_id === u.school_id,
      ),
      support_grants: rows("support_grants").filter(
        (r) => r.school_id === u.school_id,
      ),
    });
  }
  if (p === "/school/policies" && method === "PATCH") {
    allow("directivo");
    text(data.reason, 10);
    const limits: Row = {
      note_edit_business_days: [1, 10],
      feedback_min_sample: [5, 30],
      grade_low: [1, 10],
      attendance_low: [0, 100],
      missing_work_low: [1, 20],
    };
    const policies = {
      ...state.schools.find((s: Row) => s.id === u.school_id).policies,
    };
    for (const [key, [min, max]] of Object.entries(limits) as [
      string,
      number[],
    ][]) {
      if (!Number.isFinite(data[key]) || data[key] < min || data[key] > max)
        fail("Revisá el rango de " + key);
      policies[key] = data[key];
    }
    state.schools.find((s: Row) => s.id === u.school_id).policies = policies;
    log(
      "policies",
      1,
      "Políticas simuladas actualizadas",
      {},
      policies,
      data.reason,
    );
    return value(policies);
  }
  if (
    (m = p.match(
      /^\/school\/grants\/(course|teaching|support)\/(\d+)\/revoke$/,
    ))
  ) {
    allow("directivo");
    text(data.reason, 10);
    const name = {
      course: "role_assignments",
      teaching: "teacher_assignments",
      support: "support_grants",
    }[m[1]]!;
    own(name, +m[2]);
    state[name] = rows(name).filter((r) => r.id !== +m![2]);
    log(name, +m[2], "Permiso simulado revocado", {}, {}, data.reason);
    return value({ ok: true });
  }
  if (p === "/audit") {
    allow("admin", "directivo");
    return value(rows("audit").slice(-200).reverse());
  }
  return undefined;
}
