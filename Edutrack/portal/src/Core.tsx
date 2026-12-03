// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
import { useEffect, useState } from "react";
import { api, DEMO, download, Row } from "./api";
import {
  useApp,
  useData,
  Panel,
  State,
  Field,
  Form,
  value,
  num,
  Badge,
  Risk,
  Trend,
  ErrorBox,
  pct,
  date,
  time,
  statuses,
} from "./ui";
import { CorrectionWizard, InterventionForm } from "./Workflows";
export function AttendanceCards({ items }: { items: Row[] }) {
  return (
    <div className="grid3">
      {items.map((c) => (
        <Panel key={c.id}>
          <div className="row between">
            <h3>{c.name}</h3>
            <span className="emoji" aria-hidden="true">
              📈
            </span>
          </div>
          <div className="big-number">{pct(c.percentage)}</div>
          <p className="muted">Asistencia del curso</p>
          <p className="small mt">
            {c.present} presencias / {c.eligible} oportunidades
          </p>
          <p className="small muted">
            {date(c.from)} – {date(c.to)}
          </p>
          <p className="small muted">Actualizado: {date(c.updated_at)}</p>
          <details>
            <summary>Cómo se calcula</summary>
            <p>{c.formula}</p>
            <p>
              Justificados: {c.excused}. Tardías: {c.late}. El porcentaje
              individual usa solo los registros del alumno.
            </p>
          </details>
        </Panel>
      ))}
    </div>
  );
}
export function Dashboard() {
  const a = useApp(),
    students = useData<Row[]>("/students", a.rev),
    cards = useData<Row[]>(
      ["preceptor", "directivo", "docente"].includes(a.user.role)
        ? "/attendance/summary"
        : null,
      a.rev,
    ),
    alerts = useData<Row[]>("/alerts", a.rev);
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Una mirada a cada trayectoria</h2>
          <p>Asistencia, aprendizajes y apoyos para avanzar.</p>
        </div>
        <span className="emoji" aria-hidden="true">
          🎯
        </span>
      </div>
      {cards.data && <AttendanceCards items={cards.data} />}
      <State query={students}>
        <Panel
          title="Alertas tempranas"
          action={
            <button className="link" onClick={() => a.go("students")}>
              Ver todo →
            </button>
          }
        >
          <div className="row between">
            <p>
              {students.data?.filter((s) => s.risk.severity !== "Bajo")
                .length || 0}{" "}
              trayectorias con factores activos
            </p>
            <Badge value="Acompañamiento" />
          </div>
          {students.data
            ?.filter((s) => s.risk.severity !== "Bajo")
            .sort(
              (x, y) =>
                ({ Alto: 0, Medio: 1, Bajo: 2 })[
                  x.risk.severity as "Alto" | "Medio" | "Bajo"
                ] -
                { Alto: 0, Medio: 1, Bajo: 2 }[
                  y.risk.severity as "Alto" | "Medio" | "Bajo"
                ],
            )
            .slice(0, 6)
            .map((s) => (
              <div className="student-row" key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <p className="muted small">
                    {s.course} · {s.risk.metrics.missing_tp} TPs sin presentar
                  </p>
                </div>
                <Badge value={s.risk.severity} />
                <button
                  className="btn secondary"
                  onClick={() => a.go("profile/" + s.id)}
                >
                  Ver explicación
                </button>
                {["preceptor", "directivo", "orientacion"].includes(
                  a.user.role,
                ) &&
                  alerts.data?.find(
                    (x) => x.student_id === s.id && !x.acknowledged_by,
                  ) && (
                    <button
                      className="link"
                      onClick={() =>
                        a.act(() =>
                          api(
                            "/alerts/" +
                              alerts.data!.find((x) => x.student_id === s.id)!
                                .id +
                              "/acknowledge",
                            "POST",
                          ),
                        )
                      }
                    >
                      Registrar revisión
                    </button>
                  )}
              </div>
            ))}
        </Panel>
      </State>
      <div className="callout">
        Las alertas combinan calificaciones, asistencia de los últimos 30 días y
        entregas vencidas. Revisa las causas con la persona; una regla no
        sustituye el acompañamiento.
      </div>
    </div>
  );
}
export function Attendance() {
  const a = useApp(),
    courses = useData<Row[]>("/courses"),
    [cid, setCid] = useState(0),
    [search, setSearch] = useState(""),
    [edits, setEdits] = useState<Record<string, string>>({}),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [key, setKey] = useState(crypto.randomUUID()),
    [elapsed, setElapsed] = useState(0),
    query = useData<Row>(cid ? "/attendance/" + cid : null, a.rev);
  useEffect(() => {
    if (!cid && courses.data?.length) setCid(courses.data[0].id);
  }, [courses.data, cid]);
  useEffect(() => {
    if (query.data) {
      setEdits(
        Object.fromEntries(
          query.data.rows.map((r: Row) => [
            r.student_id,
            r.record?.status || "",
          ]),
        ),
      );
      setDirty(false);
      a.dirty.current = false;
      setKey(crypto.randomUUID());
      const began = performance.now();
      setElapsed(0);
      if (!a.user.simulated_clock) {
        const timer = setInterval(
          () => setElapsed(performance.now() - began),
          1000,
        );
        return () => clearInterval(timer);
      }
    }
  }, [query.data]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(
    () => () => {
      a.dirty.current = false;
    },
    [],
  );
  function change(id: number, status: string) {
    setEdits((e) => ({ ...e, [id]: status }));
    setDirty(true);
    a.dirty.current = true;
    setKey(crypto.randomUUID());
  }
  const s = query.data,
    rows: Row[] = s?.rows || [],
    marked = Object.values(edits).filter(Boolean).length,
    remaining = s?.deadline
      ? Math.max(
          0,
          new Date(s.deadline).getTime() -
            new Date(s.server_now).getTime() -
            elapsed,
        )
      : 0,
    editable = s?.editable && remaining > 0;
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(
        "/attendance/" + cid,
        "PUT",
        {
          version: s?.version,
          records: Object.entries(edits).map(([id, status]) => ({
            student_id: Number(id),
            status,
          })),
          reason: "Carga diaria verificada por preceptoría",
        },
        key,
      );
      setDirty(false);
      a.dirty.current = false;
      a.refresh();
      a.toast(
        DEMO
          ? "Asistencia guardada en este navegador."
          : "Asistencia guardada en la base de datos.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Tomar asistencia</h2>
          <p>Una lista completa, un guardado atómico.</p>
        </div>
      </div>
      <div className="row" aria-label="Seleccionar curso">
        {courses.data?.map((c) => (
          <button
            className={"btn " + (cid === c.id ? "primary" : "secondary")}
            aria-pressed={cid === c.id}
            key={c.id}
            onClick={() => {
              if (
                !dirty ||
                confirm(
                  "Hay cambios sin guardar. ¿Descartarlos y cambiar de curso?",
                )
              ) {
                setCid(c.id);
                setDirty(false);
                a.dirty.current = false;
                setError("");
              }
            }}
          >
            {c.name}
          </button>
        ))}
      </div>
      <State query={query}>
        {s && (
          <>
            <div className={"callout " + (!editable ? "warning" : "")}>
              <strong>
                {editable
                  ? "Sesión abierta"
                  : "🔒 Sesión cerrada · Solo lectura"}
              </strong>
              <p>
                {date(s.day)} ·{" "}
                {s.deadline
                  ? "Cierre: " + time(s.deadline)
                  : "Sin actividad escolar"}{" "}
                ·{" "}
                {editable
                  ? Math.ceil(remaining / 60000) +
                    " minutos disponibles según el servidor"
                  : "Solicite una corrección desde el perfil del alumno."}
              </p>
              {a.user.simulated_clock && (
                <p className="small">
                  Reloj de prueba fijado por el operador; no usa la hora del
                  navegador.
                </p>
              )}
            </div>
            <Panel
              title={
                "Lista de " + courses.data?.find((c) => c.id === cid)?.name
              }
              action={<Badge value={rows.length + " alumnos"} />}
            >
              <div className="filters">
                <Field label="Buscar alumno">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nombre del alumno"
                  />
                </Field>
                {editable && (
                  <button
                    className="btn secondary"
                    onClick={() =>
                      a.open(
                        "Marcar presentes a todos",
                        <div className="stack">
                          <p>
                            Se seleccionarán {rows.length} presentes. Revisa las
                            excepciones antes de guardar.
                          </p>
                          <button
                            className="btn primary"
                            onClick={() => {
                              setEdits(
                                Object.fromEntries(
                                  rows.map((r) => [r.student_id, "presente"]),
                                ),
                              );
                              setDirty(true);
                              a.dirty.current = true;
                              setKey(crypto.randomUUID());
                              a.close();
                            }}
                          >
                            Confirmar selección
                          </button>
                        </div>,
                      )
                    }
                  >
                    Marcar todos presentes
                  </button>
                )}
              </div>
              <p className="small muted mt">
                {marked} de {rows.length} seleccionados
              </p>
              <progress
                value={marked}
                max={Math.max(1, rows.length)}
                aria-label="Progreso de la asistencia"
              />
              <div className="row mt">
                {Object.entries(statuses).map(([key, label]) => (
                  <Badge
                    key={key}
                    value={
                      label +
                      ": " +
                      Object.values(edits).filter((v) => v === key).length
                    }
                  />
                ))}
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Alumno</th>
                      <th>Asistencia</th>
                      <th>Perfil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows
                      .filter((r) =>
                        r.name.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((r) => (
                        <tr key={r.student_id}>
                          <td>
                            <strong>{r.name}</strong>
                          </td>
                          <td>
                            {editable ? (
                              <div
                                className="attendance-options"
                                role="group"
                                aria-label={"Asistencia de " + r.name}
                              >
                                {Object.entries(statuses).map(([k, v]) => (
                                  <button
                                    key={k}
                                    aria-pressed={edits[r.student_id] === k}
                                    onClick={() => change(r.student_id, k)}
                                  >
                                    {v}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              statuses[edits[r.student_id]] || "Sin registrar"
                            )}
                          </td>
                          <td>
                            <button
                              className="link"
                              onClick={() => a.go("profile/" + r.student_id)}
                            >
                              Ver perfil
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            {error && <ErrorBox message={error} retry={save} />}
            <div className="save-bar">
              <div>
                <strong>
                  {dirty
                    ? "Cambios sin guardar"
                    : s.id
                      ? "Último registro recuperado"
                      : "Completa y revisa la lista"}
                </strong>
                <p className="small muted">
                  El guardado incluye a todo el curso.
                </p>
              </div>
              <button
                className="btn primary"
                disabled={
                  !editable ||
                  !dirty ||
                  marked !== rows.length ||
                  busy ||
                  !rows.length
                }
                onClick={save}
              >
                {busy ? "Guardando…" : "Guardar asistencia"}
              </button>
            </div>
          </>
        )}
      </State>
    </div>
  );
}
function History({ id }: { id: number }) {
  const q = useData<Row>("/students/" + id);
  return (
    <State query={q}>
      <div className="history">
        {q.data?.history.map((h: Row) => (
          <p key={h.id}>
            <strong>{h.title}</strong> · {date(h.at)} · {h.source}
            <br />
            {h.text}
          </p>
        ))}
        {q.data?.notes.map((n: Row) => (
          <p key={n.id}>
            <strong>Nota docente</strong> · {n.author} · {date(n.created_at)}
            <br />
            {n.text}
          </p>
        ))}
        {!q.data?.notes.length && !q.data?.history.length && (
          <p>No hay actas ni notas visibles para tu rol.</p>
        )}
      </div>
    </State>
  );
}
export function Students() {
  const a = useApp(),
    [course, setCourse] = useState(""),
    [severity, setSeverity] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [search, setSearch] = useState(""),
    [expanded, setExpanded] = useState<number[]>([]),
    courses = useData<Row[]>("/courses"),
    q = useData<Row[]>(
      "/students?" +
        new URLSearchParams(
          Object.fromEntries(
            Object.entries({ course_id: course, severity, start, end }).filter(
              ([, v]) => v,
            ),
          ),
        ),
      a.rev,
    ),
    list =
      q.data?.filter((s) =>
        s.name.toLowerCase().includes(search.toLowerCase()),
      ) || [];
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>
            {a.user.role === "tutor"
              ? "Mis hijos vinculados"
              : a.user.role === "docente"
                ? "Mis cursos"
                : "Todos los alumnos"}
          </h2>
          <p>Historias y entregas agrupadas por curso.</p>
        </div>
        {a.user.role === "docente" && <TeacherCreate />}
      </div>
      <div className="filters">
        <Field label="Curso">
          <select value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">Todos mis cursos</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nivel de acompañamiento">
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="">Todos</option>
            {["Bajo", "Medio", "Alto"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Fecha de cálculo desde">
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="Fecha de cálculo hasta">
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
        <Field label="Buscar por nombre">
          <input value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
      </div>
      <State query={q}>
        {[...new Set(list.map((s) => s.course))].map((course) => (
          <Panel title={course} key={course}>
            {list
              .filter((s) => s.course === course)
              .map((s) => (
                <div key={s.id}>
                  <div className="student-row">
                    <button
                      className="icon-button"
                      aria-expanded={expanded.includes(s.id)}
                      aria-label={"Historial de " + s.name}
                      onClick={() =>
                        setExpanded((x) =>
                          x.includes(s.id)
                            ? x.filter((id) => id !== s.id)
                            : [...x, s.id],
                        )
                      }
                    >
                      {expanded.includes(s.id) ? "−" : "+"}
                    </button>
                    <div className="grow">
                      <strong>{s.name}</strong>{" "}
                      <span className="tp-count">
                        {s.risk.metrics.missing_tp} TPs sin presentar
                      </span>
                    </div>
                    <Badge value={s.risk.severity} />
                    <button
                      className="link"
                      onClick={() => a.go("profile/" + s.id)}
                    >
                      Ver perfil
                    </button>
                  </div>
                  {expanded.includes(s.id) && <History id={s.id} />}
                </div>
              ))}
          </Panel>
        ))}
        {!list.length && (
          <p className="empty">No hay alumnos que coincidan con los filtros.</p>
        )}
      </State>
    </div>
  );
}
function TeacherCreate() {
  const a = useApp(),
    q = useData<Row[]>("/teaching", a.rev);
  function open(tp: boolean) {
    a.open(
      tp ? "Crear trabajo práctico" : "Crear evaluación",
      <Form
        submit={(f) => {
          const assignment = q.data!.find(
            (t) => t.id === num(f, "assignment"),
          )!;
          return api(tp ? "/assignments" : "/assessments", "POST", {
            course_id: assignment.course_id,
            subject_id: assignment.subject_id,
            title: value(f, "title"),
            [tp ? "due" : "day"]: value(f, "day"),
          });
        }}
        done={() => {
          a.close();
          a.refresh();
        }}
      >
        <Field label="Curso y materia">
          <select name="assignment" required>
            {q.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.course} · {t.subject}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Título">
          <input name="title" required minLength={3} maxLength={150} />
        </Field>
        <Field label={tp ? "Vencimiento" : "Fecha de evaluación"}>
          <input type="date" name="day" required />
        </Field>
      </Form>,
    );
  }
  return (
    <div className="row">
      <button className="btn secondary" onClick={() => open(false)}>
        Nueva evaluación
      </button>
      <button className="btn primary" onClick={() => open(true)}>
        Nuevo TP
      </button>
    </div>
  );
}
export function Profile({ id }: { id: number }) {
  const a = useApp(),
    q = useData<Row>("/students/" + id, a.rev),
    p = q.data,
    teacher = useData<Row[]>(
      a.user.role === "docente" ? "/teaching" : null,
      a.rev,
    );
  function correct(kind: string, r: Row) {
    a.open(
      "Solicitar corrección",
      <CorrectionWizard initial={{ kind, record: r, student: id }} />,
    );
  }
  function edit(kind: string, r: Row) {
    a.open(
      kind === "note" ? "Editar nota docente" : "Editar calificación",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api((kind === "note" ? "/notes/" : "/grades/") + r.id, "PATCH", {
            version: r.version,
            [kind === "note" ? "text" : "value"]:
              kind === "note" ? value(f, "entry") : num(f, "entry"),
            reason: value(f, "reason"),
          })
        }
      >
        <Field label={kind === "note" ? "Texto" : "Calificación (1 a 10)"}>
          {kind === "note" ? (
            <textarea
              name="entry"
              defaultValue={r.text}
              minLength={3}
              maxLength={2000}
              required
            />
          ) : (
            <input
              type="number"
              name="entry"
              defaultValue={r.value}
              min={1}
              max={10}
              step="0.1"
              required
            />
          )}
        </Field>
        <Field label="Motivo del cambio">
          <textarea name="reason" required minLength={10} />
        </Field>
      </Form>,
    );
  }
  function create(kind: string) {
    a.open(
      kind === "note" ? "Nueva nota docente" : "Registrar calificación",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(
            kind === "note" ? "/notes" : "/grades",
            "POST",
            kind === "note"
              ? {
                  student_id: id,
                  course_id: p!.course_id,
                  text: value(f, "entry"),
                  visibility: value(f, "visibility"),
                }
              : {
                  student_id: id,
                  assessment_id: num(f, "assessment"),
                  value: num(f, "entry"),
                },
          )
        }
      >
        {kind === "note" ? (
          <>
            <Field label="Texto">
              <textarea name="entry" required minLength={3} maxLength={2000} />
            </Field>
            <Field label="Visibilidad">
              <select name="visibility">
                <option value="familia">
                  Alumno, familia y personal autorizado
                </option>
                <option value="personal">Solo el autor</option>
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label="Evaluación">
              <select name="assessment" required>
                <option value="">Seleccionar</option>
                {teacher.data
                  ?.filter((t) => t.course_id === p?.course_id)
                  .flatMap((t) =>
                    t.assessments.map((r: Row) => (
                      <option key={r.id} value={r.id}>
                        {t.subject} · {r.title}
                      </option>
                    )),
                  )}
              </select>
            </Field>
            <Field label="Calificación (1 a 10)">
              <input
                type="number"
                name="entry"
                min={1}
                max={10}
                step="0.1"
                required
              />
            </Field>
          </>
        )}
      </Form>,
    );
  }
  const canCorrect = ["alumno", "tutor", "preceptor", "docente"].includes(
    a.user.role,
  );
  return (
    <State query={q}>
      {p && (
        <div className="stack">
          <div className="intro">
            <div>
              <h2>{p.name}</h2>
              <p>{p.course} · Trayectoria académica</p>
            </div>
            <div className="row">
              <button
                className="btn secondary"
                onClick={() =>
                  a.act(() =>
                    download("/reports/student/" + id, "perfil-sintetico.json"),
                  )
                }
              >
                Exportar mi vista
              </button>
              {
                <button
                  className="btn secondary"
                  onClick={() => a.go("messages")}
                >
                  Comunicaciones
                </button>
              }
              {["preceptor", "directivo", "orientacion"].includes(
                a.user.role,
              ) &&
                p.risk.severity !== "Bajo" && (
                  <button
                    className="btn primary"
                    onClick={() =>
                      a.open(
                        "Proponer apoyo",
                        <InterventionForm student={id} />,
                      )
                    }
                  >
                    Proponer acción
                  </button>
                )}
            </div>
          </div>
          <div className="grid3">
            <Panel title="Acompañamiento">
              <Risk risk={p.risk} />
            </Panel>
            <Panel title="Asistencia individual">
              <div className="big-number">
                {pct(p.attendance_summary.percentage)}
              </div>
              <p>
                {p.attendance_summary.present} / {p.attendance_summary.eligible}{" "}
                oportunidades
              </p>
              <p className="small muted">
                Solo los registros de este alumno.{" "}
                {p.attendance_summary.formula}
              </p>
            </Panel>
            <Panel title="Trabajos prácticos">
              <div className="big-number">{p.risk.metrics.missing_tp}</div>
              <p>Vencidos sin presentar</p>
              <p className="small muted">
                El detalle aparece debajo de las calificaciones.
              </p>
            </Panel>
          </div>
          <div className="callout">{p.recommendation}</div>
          <Panel
            title="Calificaciones y evolución"
            action={
              a.user.role === "docente" ? (
                <button className="btn primary" onClick={() => create("grade")}>
                  Registrar calificación
                </button>
              ) : null
            }
          >
            <div className="row">
              {p.subject_averages?.map((s: Row) => (
                <Badge key={s.subject} value={`${s.subject}: ${s.average}`} />
              ))}
            </div>
            <Trend
              labels={p.grades.map((g: Row) => g.period_label || date(g.created_at))}
              values={p.grades.map((g: Row) => g.value)}
              title="Calificaciones"
              max={10}
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Evaluación</th>
                    <th>Fecha o período</th>
                    <th>Nota</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(p.report_rows ?? p.grades).map((g: Row) => (
                    <tr key={g.id}>
                      <td>
                        {g.period_label ? g.subject : [g.subject, g.title].join(" · ")}
                      </td>
                      <td>{g.period_label || date(g.created_at)}</td>
                      <td>{g.value}</td>
                      <td>
                        {!g.transcript_only && (
                          <div className="row">
                            {a.user.role === "docente" &&
                              (g.editable ? (
                                <button
                                  className="link"
                                  onClick={() => edit("grade", g)}
                                >
                                  Editar
                                </button>
                              ) : (
                                <span>🔒 Plazo vencido</span>
                              ))}
                            {canCorrect && a.user.role !== "preceptor" && (
                              <button
                                className="link"
                                onClick={() => correct("grade", g)}
                              >
                                Reportar error
                              </button>
                            )}
                            <button
                              className="link"
                              onClick={() =>
                                a.open(
                                  "Historial de calificación",
                                  <RecordHistory kind="grade" id={g.id} />,
                                )
                              }
                            >
                              Historial
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel
            title="Notas docentes"
            action={
              a.user.role === "docente" ? (
                <button className="btn primary" onClick={() => create("note")}>
                  Nueva nota docente
                </button>
              ) : null
            }
          >
            <div className="stack">
              {p.notes.map((n: Row) => (
                <div className="note" key={n.id}>
                  <p className="small muted">
                    {n.author} · {date(n.created_at)} ·{" "}
                    {n.visibility === "personal"
                      ? "Privada del autor"
                      : "Compartida con familia"}
                  </p>
                  <p>{n.text}</p>
                  <div className="row">
                    {a.user.role === "docente" &&
                      (n.editable ? (
                        <button
                          className="link"
                          onClick={() => edit("note", n)}
                        >
                          Editar nota
                        </button>
                      ) : (
                        <span>🔒 Plazo vencido</span>
                      ))}
                    {canCorrect && a.user.role === "docente" && (
                      <button
                        className="link"
                        onClick={() => correct("note", n)}
                      >
                        Solicitar corrección
                      </button>
                    )}
                    <button
                      className="link"
                      onClick={() =>
                        a.open(
                          "Historial de nota",
                          <RecordHistory kind="note" id={n.id} />,
                        )
                      }
                    >
                      Historial
                    </button>
                  </div>
                </div>
              ))}
              {!p.notes.length && (
                <p className="empty">No hay notas visibles para tu rol.</p>
              )}
            </div>
          </Panel>
          <Panel title="Entregas y vencimientos">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>TP</th>
                    <th>Vence</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {p.work.map((w: Row) => (
                    <tr key={w.id}>
                      <td>{w.title}</td>
                      <td>{date(w.due)}</td>
                      <td>
                        {w.status === "presentado"
                          ? "Presentado"
                          : w.overdue
                            ? "Vencido sin presentar"
                            : "Pendiente"}
                      </td>
                      <td>
                        {a.user.role === "docente" && (
                          <div className="row">
                            <button
                              className="link"
                              onClick={() =>
                                a.open(
                                  "Confirmar entrega",
                                  <Form
                                    submit={() =>
                                      api("/submissions/" + w.id, "PATCH", {
                                        version: w.version,
                                        status:
                                          w.status === "presentado"
                                            ? "pendiente"
                                            : "presentado",
                                      })
                                    }
                                    done={() => {
                                      a.close();
                                      a.refresh();
                                    }}
                                    label="Confirmar cambio"
                                  >
                                    <p>
                                      Se registrará la entrega como{" "}
                                      {w.status === "presentado"
                                        ? "pendiente"
                                        : "presentada"}
                                      . Verifica el trabajo recibido.
                                    </p>
                                  </Form>,
                                )
                              }
                            >
                              Cambiar estado
                            </button>
                            <button
                              className="link"
                              onClick={() =>
                                a.open(
                                  "Cambiar vencimiento",
                                  <DueForm work={w} />,
                                )
                              }
                            >
                              Vencimiento
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Historial de asistencia">
            <Trend
              labels={p.attendance.map((r: Row) => date(r.day))}
              values={p.attendance.map((r: Row) =>
                r.status === "justificado"
                  ? null
                  : r.status === "ausente"
                    ? 0
                    : 100,
              )}
              title="Asistencia por fecha"
            />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {p.attendance.map((r: Row) => (
                    <tr key={r.id}>
                      <td>{date(r.day)}</td>
                      <td>{statuses[r.status]}</td>
                      <td>
                        {canCorrect &&
                          a.user.role !== "docente" &&
                          (a.user.role !== "preceptor" ||
                            r.author_id === a.user.id) && (
                            <button
                              className="link"
                              onClick={() => correct("attendance", r)}
                            >
                              Reportar error
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          {p.history.length > 0 && (
            <Panel title="Actas formales revisadas">
              {p.history.map((h: Row) => (
                <p key={h.id}>
                  {date(h.at)} · {h.title}: {h.text}
                </p>
              ))}
            </Panel>
          )}
        </div>
      )}
    </State>
  );
}
function DueForm({ work }: { work: Row }) {
  const a = useApp();
  return (
    <Form
      submit={async (f) => {
        const p = await api("/students/" + work.student_id);
        const w = p.work.find(
          (w: Row) => w.assignment_id === work.assignment_id,
        );
        return api("/assignments/" + work.assignment_id, "PATCH", {
          version: w.assignment_version,
          due: value(f, "due"),
          reason: value(f, "reason"),
        });
      }}
      done={() => {
        a.close();
        a.refresh();
      }}
    >
      <Field label="Nuevo vencimiento">
        <input type="date" name="due" required defaultValue={work.due} />
      </Field>
      <Field label="Motivo">
        <textarea name="reason" minLength={10} required />
      </Field>
    </Form>
  );
}
function RecordHistory({ kind, id }: { kind: string; id: number }) {
  const q = useData<Row[]>(`/records/${kind}/${id}/history`);
  return (
    <State query={q}>
      <div className="stack">
        {q.data?.map((r) => (
          <div className="note" key={r.id}>
            <p>
              {date(r.at)} · {r.reason}
            </p>
            <p>
              Original: {Object.values(r.before).join(" · ") || "Sin registro"}
            </p>
            <p>Nuevo: {Object.values(r.after).join(" · ")}</p>
          </div>
        ))}
        {!q.data?.length && <p>No hay revisiones registradas.</p>}
      </div>
    </State>
  );
}
