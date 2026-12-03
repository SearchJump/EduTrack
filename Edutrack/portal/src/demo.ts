/** Isolated synthetic browser showcase; this module is never an authorization boundary. */
import { enrich, operation, withinEditWindow } from "./demo-operations";
import fixture from "./demo-fixture.json";
import { ApiError } from "./api";
import type { Row } from "./api";
const KEY = "edutrack-showcase-v2";
let state: Row;
try {
  state = JSON.parse(localStorage.getItem(KEY) || "null");
  if (state?.dataset_revision !== fixture.dataset_revision) {
    if (state) {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem("edutrack_demo_user");
    }
    state = structuredClone(fixture);
  }
} catch {
  state = structuredClone(fixture);
}
enrich(state);
// Refresh the school label for returning visitors without resetting their saved work.
const school = state.schools?.find((s: Row) => s.id === 1);
if (school) school.name = fixture.schools.find((s) => s.id === 1)!.name;
const rows = (name: string): Row[] => state[name] || [];
const next = (name: string) => Math.max(0, ...rows(name).map((r) => r.id)) + 1;
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    throw new ApiError(
      "El navegador no pudo guardar. Revise el espacio disponible.",
    );
  }
}
function current() {
  const u = rows("users").find(
    (u) => u.username === sessionStorage.getItem("edutrack_demo_user"),
  );
  if (!u || !u.active)
    throw new ApiError("Seleccione una identidad ficticia.", 401);
  return u;
}
function linked(u: Row) {
  if (u.role === "alumno") return [u.id];
  if (u.role === "tutor")
    return rows("guardian_student_links")
      .filter((l) => l.guardian_id === u.id)
      .map((l) => l.student_id);
  if (u.role === "orientacion")
    return rows("support_grants")
      .filter(
        (l) => l.staff_id === u.id && l.expires >= state.clock.slice(0, 10),
      )
      .map((l) => l.student_id);
  return [];
}
function courses(u: Row): number[] {
  if (u.role === "admin") return [];
  if (u.role === "directivo")
    return rows("courses")
      .filter((c) => c.school_id === u.school_id)
      .map((c) => c.id);
  if (u.role === "preceptor")
    return rows("role_assignments")
      .filter((a) => a.user_id === u.id && a.role === "preceptor")
      .map((a) => a.course_id);
  if (u.role === "docente")
    return [
      ...new Set(
        rows("teacher_assignments")
          .filter(
            (a) =>
              a.teacher_id === u.id &&
              rows("terms").some(
                (t) =>
                  t.id === a.term_id &&
                  t.starts <= state.clock.slice(0, 10) &&
                  t.ends >= state.clock.slice(0, 10),
              ),
          )
          .map((a) => a.course_id),
      ),
    ];
  return [
    ...new Set(
      rows("enrollments")
        .filter((e) => linked(u).includes(e.student_id))
        .map((e) => e.course_id),
    ),
  ];
}
function students(u: Row): number[] {
  const ids = ["alumno", "tutor", "orientacion"].includes(u.role)
    ? linked(u)
    : rows("enrollments")
        .filter(
          (e) =>
            e.school_id === u.school_id && courses(u).includes(e.course_id),
        )
        .map((e) => e.student_id);
  return [...new Set(ids)];
}
function requireCourse(u: Row, id: number) {
  if (!courses(u).includes(id))
    throw new ApiError("Curso fuera del ámbito ficticio.", 404);
}
function identity(u: Row) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    school: rows("schools").find((s) => s.id === u.school_id)!.name,
    synthetic: true,
    timezone: "America/Argentina/Buenos_Aires",
    course_ids: courses(u),
    server_now: state.clock,
    simulated_clock: true,
  };
}
function attendance(
  u: Row,
  cid?: number,
  sid?: number,
  start?: string | null,
  end?: string | null,
) {
  const sessions = rows("attendance_sessions").filter(
    (s) =>
      s.school_id === u.school_id &&
      (!cid || s.course_id === cid) &&
      (!start || s.day >= start) &&
      (!end || s.day <= end),
  );
  return rows("attendance_records")
    .filter(
      (r) =>
        r.school_id === u.school_id &&
        sessions.some((s) => s.id === r.session_id) &&
        (!sid || r.student_id === sid),
    )
    .map((r) => ({
      ...r,
      day: sessions.find((s) => s.id === r.session_id)!.day,
    }));
}
function metric(rs: Row[]) {
  const n = rs.filter((r) => ["presente", "tarde"].includes(r.status)).length,
    d = rs.filter((r) => r.status !== "justificado").length,
    days = rs.map((r) => r.day).sort();
  return {
    percentage: d ? Math.round((n / d) * 1000) / 10 : null,
    present: n,
    eligible: d,
    recorded: rs.length,
    excused: rs.length - d,
    late: rs.filter((r) => r.status === "tarde").length,
    formula: "100 × (presentes + tardías) / (registros − justificados)",
    from: days[0] || null,
    to: days.at(-1) || null,
    updated_at:
      rs
        .map((r) => r.updated_at)
        .sort()
        .at(-1) || null,
  };
}
function summary(
  u: Row,
  cid: number,
  start?: string | null,
  end?: string | null,
) {
  return {
    ...rows("courses").find((c) => c.id === cid),
    ...metric(attendance(u, cid, undefined, start, end)),
  };
}
function work(sid: number) {
  return rows("submissions")
    .filter((s) => s.student_id === sid)
    .map((s) => {
      const a = rows("assignments").find((a) => a.id === s.assignment_id)!;
      return {
        ...s,
        title: a.title,
        due: a.due,
        teacher_id: a.teacher_id,
        subject_id: a.subject_id,
        assignment_version: a.version,
        overdue: s.status === "pendiente" && a.due < state.clock.slice(0, 10),
      };
    });
}
function risk(u: Row, sid: number) {
  const gs = rows("grades")
      .filter((g) => g.student_id === sid)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id),
    average = gs.length
      ? Math.round((gs.reduce((n, g) => n + g.value, 0) / gs.length) * 100) /
        100
      : null,
    decline = Math.max(
      0,
      ...[
        ...new Set(
          gs.map(
            (g) =>
              rows("assessments").find((a) => a.id === g.assessment_id)
                ?.subject_id,
          ),
        ),
      ].map((subject) => {
        const same = gs.filter(
          (g) =>
            rows("assessments").find((a) => a.id === g.assessment_id)
              ?.subject_id === subject,
        );
        return same.length > 1 ? same.at(-2)!.value - same.at(-1)!.value : 0;
      }),
    ),
    att = metric(attendance(u, undefined, sid)).percentage,
    missing = work(sid).filter((w) => w.overdue).length;
  const policy = state.schools.find((s: Row) => s.id === u.school_id).policies;
  let score = 0;
  const factors: string[] = [];
  if (average !== null && average < policy.grade_low) {
    score += 2;
    factors.push(`Promedio inferior a ${policy.grade_low}`);
  }
  if (decline >= policy.decline_points) {
    score++;
    factors.push(`Descenso reciente de ${decline.toFixed(1)} puntos`);
  }
  if (att !== null && att < policy.attendance_low) {
    score += 2;
    factors.push(`Asistencia inferior al ${policy.attendance_low}%`);
  }
  if (missing >= policy.missing_work_low) {
    score += 2;
    factors.push(`${missing} TPs vencidos sin presentar`);
  }
  return {
    severity:
      score >= policy.risk_high_score ? "Alto" : score ? "Medio" : "Bajo",
    factors: factors.length
      ? factors
      : ["Sin umbrales de acompañamiento activados"],
    metrics: { average, decline, attendance: att, missing_tp: missing },
    calculated_at: state.clock,
  };
}
function brief(u: Row, id: number) {
  const enrollments = rows("enrollments").filter((e) => e.student_id === id),
    enrollment = enrollments.find(
      (e) => e.starts <= state.clock.slice(0, 10) && e.ends >= state.clock.slice(0, 10),
    ) || enrollments.at(-1),
    s = rows("users").find((s) => s.id === id)!,
    c = rows("courses").find(
      (c) =>
        c.id ===
        enrollment?.course_id,
    );
  return {
    id,
    name: s.name,
    course_id: c?.id,
    course: c?.name || "",
    risk: risk(u, id),
  };
}
function profile(u: Row, id: number) {
  if (!students(u).includes(id))
    throw new ApiError("Alumno fuera del ámbito ficticio.", 404);
  const reportRows: Row[] = [...rows("grades"), ...rows("report_entries")]
    .filter(
      (g) =>
        g.student_id === id && (u.role !== "docente" || g.author_id === u.id),
    )
    .map((g): Row => {
      const a = rows("assessments").find((a) => a.id === g.assessment_id)!;
      return {
        ...g,
        title: a.title,
        period_label: a.period_label
          ? `${a.period_label} · ${g.data_origin === "synthetic" ? "simulado" : "referencia"}`
          : undefined,
        subject: rows("subjects").find((s) => s.id === a.subject_id)?.name,
        editable:
          u.role === "docente" &&
          g.author_id === u.id &&
          withinEditWindow(state, g),
      };
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.assessment_id - b.assessment_id);
  const gs = reportRows.filter((g) => !g.transcript_only);
  return {
    ...brief(u, id),
    grades: gs,
    report_rows: reportRows,
    subject_averages: [...new Set(gs.map((g) => g.subject))].map((subject) => ({
      subject,
      average:
        Math.round(
          (gs
            .filter((g) => g.subject === subject)
            .reduce((n, g) => n + g.value, 0) /
            gs.filter((g) => g.subject === subject).length) *
            100,
        ) / 100,
    })),
    notes: rows("teacher_notes")
      .filter(
        (n) =>
          n.student_id === id &&
          (n.visibility === "familia" || n.author_id === u.id) &&
          (u.role !== "docente" || n.author_id === u.id),
      )
      .map((n) => ({
        ...n,
        author: rows("users").find((u) => u.id === n.author_id)?.name,
        editable:
          u.role === "docente" &&
          n.author_id === u.id &&
          withinEditWindow(state, n),
      })),
    work: work(id).filter((w) => u.role !== "docente" || w.teacher_id === u.id),
    attendance: attendance(u, undefined, id),
    attendance_summary: metric(attendance(u, undefined, id)),
    history: [],
    recommendation:
      "Revisá los factores y probá un apoyo. Las notas, intervenciones y correcciones de este espacio son simuladas.",
  };
}
async function executeDemo(
  path: string,
  method = "GET",
  raw?: unknown,
  key?: string,
): Promise<any> {
  const data = (raw || {}) as Row,
    url = new URL(path, "https://showcase.invalid"),
    p = url.pathname,
    q = url.searchParams;
  if (p === "/auth/login") {
    const u = rows("users").find(
      (u) => u.username === data.username && u.school_id === 1 && u.active,
    );
    if (!u) throw new ApiError("Identidad ficticia no disponible.");
    sessionStorage.setItem("edutrack_demo_user", u.username);
    return { user: identity(u), csrf: "showcase" };
  }
  if (p === "/auth/logout") {
    sessionStorage.removeItem("edutrack_demo_user");
    return {};
  }
  const u = current(),
    today = state.clock.slice(0, 10);
  const cacheKey = key ? `extended:${u.id}:${p}:${key}` : "";
  const signature = JSON.stringify({ method, data });
  if (cacheKey && state.saved_keys[cacheKey]) {
    if (state.saved_keys[cacheKey].digest !== signature)
      throw new ApiError("Clave usada con otros datos.", 409);
    return state.saved_keys[cacheKey].result;
  }
  const extra = operation(path, method, data, {
    state,
    user: u,
    studentIds: students(u),
    courseIds: courses(u),
  });
  if (extra) {
    if (cacheKey && method !== "GET")
      state.saved_keys[cacheKey] = { digest: signature, result: extra.value };
    return extra.value;
  }
  if (p === "/auth/me") return identity(u);
  if (p === "/courses")
    return rows("courses").filter((c) => courses(u).includes(c.id));
  if (p === "/students") {
    let ids = students(u);
    if (q.get("course_id")) {
      const cid = Number(q.get("course_id"));
      requireCourse(u, cid);
      ids = ids.filter((id) =>
        rows("enrollments").some(
          (e) => e.student_id === id && e.course_id === cid,
        ),
      );
    }
    return ids
      .map((id) => brief(u, id))
      .filter(
        (s) =>
          (!q.get("severity") || s.risk.severity === q.get("severity")) &&
          (!q.get("start") || today >= q.get("start")!) &&
          (!q.get("end") || today <= q.get("end")!),
      );
  }
  if (/^\/students\/\d+$/.test(p)) return profile(u, Number(p.split("/")[2]));
  if (p.startsWith("/reports/student/"))
    return profile(u, Number(p.split("/")[3]));
  if (p === "/alerts")
    return students(u)
      .filter((id) => risk(u, id).severity !== "Bajo")
      .map((id) => ({
        id,
        student_id: id,
        severity: risk(u, id).severity,
        acknowledged_by:
          rows("acknowledgements").find((r) => r.student_id === id)
            ?.author_id || null,
      }));
  if (p === "/attendance/summary" || p === "/reports/attendance.csv") {
    if (!["docente", "preceptor", "directivo"].includes(u.role))
      throw new ApiError("Vista reservada al personal asignado.", 403);
    let ids = courses(u);
    if (q.get("course_id")) {
      const cid = Number(q.get("course_id"));
      requireCourse(u, cid);
      ids = [cid];
    }
    return ids.map((id) => summary(u, id, q.get("start"), q.get("end")));
  }
  const match = p.match(/^\/attendance\/(\d+)(\/history)?$/);
  if (match) {
    const cid = Number(match[1]);
    requireCourse(u, cid);
    if (!["docente", "preceptor", "directivo"].includes(u.role))
      throw new ApiError("Vista no habilitada.", 403);
    if (match[2])
      return rows("attendance_sessions")
        .filter(
          (s) =>
            s.course_id === cid &&
            (!q.get("start") || s.day >= q.get("start")!) &&
            (!q.get("end") || s.day <= q.get("end")!),
        )
        .map((s) => ({
          ...summary(u, cid, s.day, s.day),
          ...s,
          day: s.day,
          id: s.id,
        }))
        .sort((a, b) => b.day.localeCompare(a.day));
    if (u.role === "docente")
      throw new ApiError("Solo agregados para el docente.", 403);
    const day = q.get("day") || today;
    let session = rows("attendance_sessions").find(
      (s) => s.course_id === cid && s.day === day,
    );
    const ids = rows("enrollments")
        .filter((e) => e.course_id === cid && e.starts <= day && e.ends >= day)
        .map((e) => e.student_id),
      schedule = rows("course_schedules").find(
        (s) =>
          s.course_id === cid &&
          s.weekday === (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7,
      ),
      deadline = schedule ? day + "T" + schedule.ends + "-03:00" : null,
      editable =
        u.role === "preceptor" &&
        day === today &&
        deadline &&
        new Date(state.clock) < new Date(deadline);
    if (method === "PUT") {
      if (u.role !== "preceptor") throw new ApiError("Solo preceptoría.", 403);
      state.saved_keys ??= {};
      const digest = JSON.stringify({ cid, day, data });
      if (key && state.saved_keys[key]) {
        if (state.saved_keys[key].digest !== digest)
          throw new ApiError("Clave usada con otros datos.", 409);
        return state.saved_keys[key].result;
      }
      if (!editable) throw new ApiError("Sesión cerrada.", 423);
      if (data.version !== (session?.version || 0))
        throw new ApiError("La sesión cambió. Recargue.", 409);
      if (
        data.records?.length !== ids.length ||
        new Set(data.records.map((r: Row) => r.student_id)).size !==
          ids.length ||
        data.records.some(
          (r: Row) =>
            !ids.includes(r.student_id) ||
            !["presente", "ausente", "tarde", "justificado"].includes(r.status),
        )
      )
        throw new ApiError(
          "Complete exactamente una asistencia por alumno.",
          422,
        );
      if (!session) {
        session = {
          id: next("attendance_sessions"),
          school_id: u.school_id,
          course_id: cid,
          day,
          author_id: u.id,
          version: 0,
          created_at: state.clock,
          updated_at: state.clock,
        };
        state.attendance_sessions.push(session);
      }
      session.version++;
      session.updated_at = state.clock;
      for (const entry of data.records) {
        const r = rows("attendance_records").find(
          (r) =>
            r.session_id === session!.id && r.student_id === entry.student_id,
        );
        if (r) {
          r.status = entry.status;
          r.version++;
          r.updated_at = state.clock;
        } else
          state.attendance_records.push({
            id: next("attendance_records"),
            school_id: u.school_id,
            session_id: session.id,
            student_id: entry.student_id,
            author_id: u.id,
            status: entry.status,
            version: 1,
            created_at: state.clock,
            updated_at: state.clock,
          });
      }
      const result = {
        session_id: session.id,
        version: session.version,
        saved: ids.length,
      };
      if (key) state.saved_keys[key] = { digest, result };
      persist();
      return result;
    }
    return {
      id: session?.id || null,
      version: session?.version || 0,
      day,
      course_id: cid,
      server_now: state.clock,
      deadline,
      editable: !!editable,
      rows: ids.map((id) => ({
        student_id: id,
        name: rows("users").find((u) => u.id === id)!.name,
        record:
          rows("attendance_records").find(
            (r) => r.session_id === session?.id && r.student_id === id,
          ) || null,
      })),
    };
  }
  if (p === "/evaluations/eligibility")
    return rows("teacher_evaluation_eligibility")
      .filter((e) => e.student_id === u.id)
      .map((e) => ({
        ...e,
        teacher: rows("users").find((t) => t.id === e.teacher_id)?.name,
        course: rows("courses").find((c) => c.id === e.course_id)?.name,
        term: rows("terms").find((t) => t.id === e.term_id)?.name,
        responses: rows("feedback_responses").filter(
          (r) =>
            r.teacher_id === e.teacher_id &&
            r.course_id === e.course_id &&
            r.term_id === e.term_id &&
            r.moderation === "aprobado",
        ),
      }));
  if (p === "/evaluations" && method === "POST") {
    const e = rows("teacher_evaluation_eligibility").find(
      (e) => e.id === data.eligibility_id && e.student_id === u.id,
    );
    if (!e || u.role !== "alumno")
      throw new ApiError("Docente no elegible.", 403);
    if (e.used) throw new ApiError("Ya enviaste esta evaluación.", 409);
    if (!Number.isInteger(data.score) || data.score < 1 || data.score > 5)
      throw new ApiError("Puntuación no válida.", 422);
    e.used = true;
    state.teacher_evaluations.push({
      id: next("teacher_evaluations"),
      school_id: u.school_id,
      teacher_id: e.teacher_id,
      course_id: e.course_id,
      term_id: e.term_id,
      score: data.score,
      comment: data.comment,
      approved_comment: "",
      moderation: "pendiente",
    });
    persist();
    return { receipt: crypto.randomUUID() };
  }
  if (p === "/feedback") {
    if (!["preceptor", "directivo", "docente"].includes(u.role))
      throw new ApiError("No habilitado.", 403);
    const groups: Row[] = [];
    for (const a of rows("teacher_assignments").filter(
      (a) =>
        courses(u).includes(a.course_id) &&
        (u.role !== "docente" || a.teacher_id === u.id),
    )) {
      if (
        groups.some(
          (g) =>
            g.teacher_id === a.teacher_id &&
            g.course_id === a.course_id &&
            g.term_id === a.term_id,
        )
      )
        continue;
      const answers = rows("teacher_evaluations").filter(
          (r) =>
            r.teacher_id === a.teacher_id &&
            r.course_id === a.course_id &&
            r.term_id === a.term_id,
        ),
        suppressed =
          answers.length <
          state.schools.find((s: Row) => s.id === u.school_id).policies
            .feedback_min_sample;
      groups.push({
        ...a,
        teacher: rows("users").find((u) => u.id === a.teacher_id)?.name,
        course: rows("courses").find((c) => c.id === a.course_id)?.name,
        term: rows("terms").find((t) => t.id === a.term_id)?.name,
        suppressed,
        score: suppressed
          ? null
          : Math.round(
              (answers.reduce((n, r) => n + r.score, 0) / answers.length) * 100,
            ) / 100,
        sample: suppressed ? null : answers.length,
        minimum: state.schools.find((s: Row) => s.id === u.school_id).policies
          .feedback_min_sample,
        comments:
          suppressed || u.role === "preceptor"
            ? []
            : answers
                .filter(
                  (r) => r.moderation === "aprobado" && r.approved_comment,
                )
                .map((r) => r.approved_comment),
        responses: rows("feedback_responses").filter(
          (r) =>
            r.teacher_id === a.teacher_id &&
            r.course_id === a.course_id &&
            r.term_id === a.term_id &&
            (r.moderation === "aprobado" || u.role === "docente"),
        ),
      });
    }
    return {
      groups,
      classroom_adjustment: rows("misconduct")
        .filter(
          (r) =>
            r.school_id === u.school_id &&
            (u.role !== "docente" || r.author_id === u.id),
        )
        .reduce((n, r) => n + r.adjustment, 0),
      can_moderate: u.role === "directivo",
      privacy:
        "Muestra sintética. Se muestran grupos de al menos cinco respuestas. Las respuestas y la moderación se prueban dentro de esta demo.",
    };
  }
  if (p === "/sociology") {
    if (!["directivo", "orientacion"].includes(u.role))
      throw new ApiError("No habilitado.", 403);
    const ids = students(u).filter(
        (id) =>
          !q.get("course_id") ||
          rows("enrollments").some(
            (e) =>
              e.student_id === id && e.course_id === Number(q.get("course_id")),
          ),
      ),
      zones = [
        ...new Set(
          rows("users")
            .filter((s) => ids.includes(s.id))
            .map((s) => s.zone || "Sin zona"),
        ),
      ];
    return {
      minimum: 5,
      zones: zones.map((zone) => {
        const group = ids.filter(
            (id) =>
              (rows("users").find((s) => s.id === id)?.zone || "Sin zona") ===
              zone,
          ),
          rs = group.flatMap((id) =>
            attendance(u, undefined, id, q.get("start"), q.get("end")),
          );
        return group.length < 5
          ? {
              zone,
              suppressed: true,
              sample: null,
              percentage: null,
              trend: [],
            }
          : {
              zone,
              suppressed: false,
              sample: group.length,
              ...metric(rs),
              trend: [...new Set(rs.map((r) => r.day))].sort().map((day) => ({
                day,
                ...metric(rs.filter((r) => r.day === day)),
              })),
            };
      }),
    };
  }
  if (p === "/notices")
    return rows("institutional_notices").filter(
      (n) => n.school_id === u.school_id,
    );
  throw new ApiError(
    "Esta operación no está disponible en la demo. Lumi puede orientarte.",
    403,
  );
}

// Each request is atomic in the browser; no real records or credentials are stored here.
export async function demoRequest(
  path: string,
  method = "GET",
  raw?: unknown,
  key?: string,
): Promise<any> {
  const before = structuredClone(state);
  try {
    const result = await executeDemo(path, method, raw, key);
    if (method !== "GET") persist();
    return structuredClone(result);
  } catch (error) {
    state = before;
    throw error;
  }
}
export function resetDemo() {
  state = structuredClone(fixture);
  enrich(state);
  persist();
  sessionStorage.removeItem("edutrack_demo_user");
}
