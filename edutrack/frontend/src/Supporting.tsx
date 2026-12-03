import { useState } from "react";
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
  Trend,
  date,
  pct,
} from "./ui";
import { AttendanceCards } from "./Core";
export function Reports() {
  const a = useApp(),
    courses = useData<Row[]>("/courses"),
    [course, setCourse] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    params = new URLSearchParams(
      Object.fromEntries(
        Object.entries({ course_id: course, start, end }).filter(([, v]) => v),
      ),
    ).toString(),
    q = useData<Row[]>("/attendance/summary?" + params, a.rev),
    history = useData<Row[]>(
      course
        ? `/attendance/${course}/history?${new URLSearchParams(Object.fromEntries(Object.entries({ start, end }).filter(([, v]) => v)))}`
        : null,
      a.rev,
    );
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Informes de asistencia</h2>
          <p>Porcentajes de curso, fechas y exportaciones autorizadas.</p>
        </div>
        <div className="row">
          <button
            className="btn secondary"
            onClick={() =>
              a.act(() =>
                download(
                  "/reports/attendance.csv?" + params,
                  "asistencia-sintetica.csv",
                ),
              )
            }
          >
            Exportar CSV
          </button>
          <button
            className="btn primary"
            onClick={() =>
              DEMO
                ? window.print()
                : a.act(() =>
                    download(
                      "/reports/attendance.pdf?" + params,
                      "asistencia-sintetica.pdf",
                    ),
                  )
            }
          >
            {DEMO ? "Imprimir / PDF" : "Exportar PDF"}
          </button>
        </div>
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
        <Field label="Desde">
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="Hasta">
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
      </div>
      <State query={q}>
        <AttendanceCards items={q.data || []} />
      </State>
      {course && (
        <Panel title="Historial diario">
          <State query={history}>
            <Trend
              labels={history.data?.map((r) => date(r.day)) || []}
              values={history.data?.map((r) => r.percentage) || []}
              title="Asistencia diaria del curso"
            />
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Porcentaje</th>
                  <th>Oportunidades</th>
                </tr>
              </thead>
              <tbody>
                {history.data?.map((r) => (
                  <tr key={r.id}>
                    <td>{date(r.day)}</td>
                    <td>{pct(r.percentage)}</td>
                    <td>{r.eligible}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </State>
        </Panel>
      )}
      <div className="callout">
        El porcentaje del curso agrega oportunidades de todos sus alumnos. El
        porcentaje individual usa solo los registros de un alumno. Una fecha sin
        carga no se cuenta como ausencia.
      </div>
    </div>
  );
}
export function Sociology() {
  const a = useApp(),
    courses = useData<Row[]>("/courses"),
    [course, setCourse] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    q = useData<Row>(
      "/sociology?" +
        new URLSearchParams(
          Object.fromEntries(
            Object.entries({ course_id: course, start, end }).filter(
              ([, v]) => v,
            ),
          ),
        ),
      a.rev,
    );
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Sociología / Territorio</h2>
          <p>Patrones de asistencia de zonas completamente ficticias.</p>
        </div>
      </div>
      <div className="callout">
        Vista sintética y agregada. Muestras inferiores a cinco se reservan. No
        hay domicilios, datos de salud, trabajo familiar ni mapas de hogares.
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
        <Field label="Desde">
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="Hasta">
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
      </div>
      <State query={q}>
        <div className="grid2">
          {q.data?.zones.map((z: Row) => (
            <Panel key={z.zone} title={z.zone}>
              {z.suppressed ? (
                <p>Resultado reservado por muestra insuficiente.</p>
              ) : (
                <>
                  <div className="big-number">{pct(z.percentage)}</div>
                  <p>
                    {z.sample} alumnos sintéticos · {z.eligible} oportunidades
                  </p>
                  <Trend
                    labels={z.trend.map((r: Row) => date(r.day))}
                    values={z.trend.map((r: Row) => r.percentage)}
                    title="Asistencia agregada de la zona"
                  />
                </>
              )}
            </Panel>
          ))}
        </div>
      </State>
    </div>
  );
}
const resources = [
  [
    "Ritmo de la clase",
    "Antes de la clase, elige un objetivo observable. Divide una actividad en inicio, práctica y cierre. Comprueba comprensión con una pregunta breve antes de continuar. Reserva cinco minutos para preguntas y una salida escrita que permita ajustar la próxima clase.",
  ],
  [
    "Manejo de aula",
    "Acuerda expectativas concretas y previsibles. Describe conductas observables, evita etiquetas personales y ofrece opciones de participación. Registra lo que ocurrió y la respuesta aplicada. Si un conflicto se repite, pide apoyo institucional y revisa las condiciones de la actividad.",
  ],
  [
    "Desescalada de conflictos",
    "Mantén un tono tranquilo y deja espacio. Escucha sin interrogar ni prometer confidencialidad absoluta. Separa la conducta de la persona y acuerda un siguiente paso seguro. Ante riesgo inmediato, aplica el protocolo institucional y solicita apoyo; la app no reemplaza ese protocolo.",
  ],
  [
    "Enseñanza diferenciada",
    "Ofrece una explicación oral, un ejemplo escrito y una práctica guiada del mismo objetivo. Ajusta el nivel de apoyo sin publicar etiquetas sobre alumnos. Permite distintas formas de demostrar aprendizaje y acuerda plazos revisables.",
  ],
  [
    "Responder a la retroalimentación",
    "Busca patrones entre opiniones agregadas. Resume lo entendido, elige un cambio concreto y acuerda cuándo revisarlo. Responde al curso con respeto. No investigues identidades ni respondas a situaciones personales en un mensaje público.",
  ],
];
export function Resources() {
  const [search, setSearch] = useState("");
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Recursos pedagógicos</h2>
          <p>Guía práctica para preparar, acompañar y revisar.</p>
        </div>
        <span aria-hidden="true">📚</span>
      </div>
      <Field label="Buscar en la guía">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ritmo, conflicto, apoyo…"
        />
      </Field>
      {resources
        .filter((r) => r.join(" ").toLowerCase().includes(search.toLowerCase()))
        .map(([title, text]) => (
          <Panel title={title} key={title}>
            <p>{text}</p>
            <p className="small muted mt">
              Aplicación: elige un paso, registra qué observaste y revísalo con
              tu equipo. Ajusta esta guía al proyecto institucional.
            </p>
          </Panel>
        ))}
    </div>
  );
}
export function Misconduct() {
  const a = useApp(),
    q = useData<Row[]>("/misconduct", a.rev),
    students = useData<Row[]>(a.user.role === "docente" ? "/students" : null);
  function create() {
    a.open(
      "Reportar situación para revisión",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api("/misconduct", "POST", {
            student_id: num(f, "student"),
            evidence: value(f, "evidence"),
          })
        }
      >
        <Field label="Alumno de mi asignación">
          <select name="student" required>
            {students.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hechos observables y evidencia sintética">
          <textarea name="evidence" minLength={20} maxLength={2000} required />
        </Field>
        <p className="small muted">
          No incluyas datos médicos ni etiquetas permanentes. La evidencia es
          reservada y expira según la política escolar.
        </p>
      </Form>,
    );
  }
  function review(r: Row) {
    const options =
      a.user.role === "docente"
        ? ["apelado"]
        : r.status === "pendiente"
          ? ["confirmado", "rechazado"]
          : r.status === "confirmado"
            ? ["apelado", "revocado"]
            : ["confirmado", "revocado"];
    a.open(
      "Revisión / apelación #" + r.id,
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(`/misconduct/${r.id}/review`, "POST", {
            version: r.version,
            status: value(f, "status"),
            reason: value(f, "reason"),
            resource_reviewed: f.has("reviewed"),
            apply_demo_adjustment: f.has("adjust"),
          })
        }
      >
        <Field label="Decisión">
          <select name="status">
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Fundamento y contraste con las personas involucradas">
          <textarea name="reason" minLength={20} maxLength={2000} required />
        </Field>
        {a.user.role !== "docente" && (
          <>
            <label className="check">
              <input name="reviewed" type="checkbox" />
              Revisión documentada de recursos pedagógicos ofrecidos
            </label>
            <label className="check">
              <input name="adjust" type="checkbox" />
              Demostrar ajuste −0,5 al indicador separado, solo al confirmar
            </label>
          </>
        )}
        <p>
          La apelación o revocación deja el ajuste en cero. Las valoraciones
          anónimas no cambian.
        </p>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Incidentes y revisión</h2>
          <p>Hechos verificables, revisión y posibilidad de apelación.</p>
        </div>
        {a.user.role === "docente" && (
          <button className="btn primary" onClick={create}>
            Reportar situación
          </button>
        )}
      </div>
      <div className="callout warning">
        Solo demostración sintética. Cualquier uso real de un ajuste requiere
        aprobación escolar, legal y pedagógica. No es una sanción automática.
      </div>
      <State query={q}>
        {q.data?.map((r) => (
          <Panel
            key={r.id}
            title={"Reporte #" + r.id}
            action={<Badge value={r.status} />}
          >
            <p>{r.evidence}</p>
            <p>Revisión: {r.review_reason || "Pendiente"}</p>
            <p className="small muted">
              Expira: {date(r.expires)} · Ajuste separado: {r.adjustment}
            </p>
            {!["rechazado", "revocado"].includes(r.status) &&
              (a.user.role !== "docente" || r.status === "confirmado") && (
                <button className="btn secondary mt" onClick={() => review(r)}>
                  {a.user.role === "docente"
                    ? "Apelar revisión"
                    : "Revisar / apelar"}
                </button>
              )}
          </Panel>
        ))}
        {!q.data?.length && <p className="empty">No hay reportes visibles.</p>}
      </State>
    </div>
  );
}
export function Notices() {
  const a = useApp(),
    q = useData<Row[]>("/notices", a.rev);
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Avisos institucionales</h2>
          <p>Comunicaciones generales de la escuela.</p>
        </div>
        {!DEMO && a.user.role === "directivo" && (
          <button
            className="btn primary"
            onClick={() =>
              a.open(
                "Nuevo aviso",
                <Form
                  done={() => {
                    a.close();
                    a.refresh();
                  }}
                  submit={(f) =>
                    api("/notices", "POST", {
                      title: value(f, "title"),
                      body: value(f, "body"),
                    })
                  }
                >
                  <Field label="Título">
                    <input name="title" minLength={3} required />
                  </Field>
                  <Field label="Contenido">
                    <textarea name="body" minLength={10} required />
                  </Field>
                </Form>,
              )
            }
          >
            Publicar aviso
          </button>
        )}
      </div>
      <State query={q}>
        {q.data?.map((n) => (
          <Panel key={n.id} title={n.title}>
            <p className="small muted">{date(n.at)}</p>
            <p>{n.body}</p>
          </Panel>
        ))}
      </State>
    </div>
  );
}
export function Account() {
  const a = useApp(),
    privileged = !DEMO && ["admin", "directivo"].includes(a.user.role),
    users = useData<Row[]>(privileged ? "/accounts" : null, a.rev),
    config = useData<Row>(privileged ? "/school/config" : null, a.rev),
    courses = useData<Row[]>(a.user.role === "directivo" ? "/courses" : null),
    students = useData<Row[]>(a.user.role === "directivo" ? "/students" : null),
    audit = useData<Row[]>(privileged ? "/audit" : null, a.rev);
  function create() {
    a.open(
      "Crear cuenta sintética",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api("/accounts", "POST", {
            username: value(f, "username"),
            name: value(f, "name"),
            role: value(f, "role"),
            password: value(f, "password"),
          })
        }
      >
        <Field label="Usuario">
          <input name="username" pattern="[a-z0-9_]{3,40}" required />
        </Field>
        <Field label="Nombre ficticio">
          <input name="name" minLength={3} required />
        </Field>
        <Field label="Rol">
          <select name="role">
            {["docente", "preceptor", "directivo", "orientacion", "admin"].map(
              (r) => (
                <option key={r}>{r}</option>
              ),
            )}
          </select>
        </Field>
        <Field label="Contraseña inicial">
          <input
            name="password"
            type="password"
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            required
          />
        </Field>
        <p>
          Las cuentas académicas quedan inactivas hasta que dirección aprueba su
          ámbito. La cuenta técnica no obtiene datos académicos.
        </p>
      </Form>,
    );
  }
  function assign(u: Row) {
    a.open(
      "Autorizar ámbito de " + u.name,
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(
            `/accounts/${u.id}/${u.role === "orientacion" ? "support-grants" : "assignments"}`,
            "POST",
            u.role === "orientacion"
              ? {
                  student_id: num(f, "student"),
                  expires: value(f, "expires"),
                  purpose: value(f, "reason"),
                }
              : {
                  course_id: num(f, "course"),
                  ...(u.role === "docente"
                    ? { subject_id: num(f, "subject"), term_id: num(f, "term") }
                    : {}),
                  reason: value(f, "reason"),
                },
          )
        }
      >
        {u.role === "orientacion" ? (
          <>
            <Field label="Alumno autorizado">
              <select name="student" required>
                {students.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vencimiento del permiso">
              <input type="date" name="expires" required />
            </Field>
          </>
        ) : (
          <>
            <Field label="Curso">
              <select name="course" required>
                {courses.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {u.role === "docente" && (
              <>
                <Field label="Materia">
                  <select name="subject">
                    {config.data?.subjects.map((s: Row) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Período">
                  <select name="term">
                    {config.data?.terms.map((t: Row) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
          </>
        )}
        <Field label="Propósito y fundamento">
          <textarea name="reason" minLength={10} required />
        </Field>
      </Form>,
    );
  }
  function policy() {
    const fields: Record<string, string> = {
      note_edit_business_days: "Días hábiles para edición (1–10)",
      feedback_min_sample: "Muestra mínima de opiniones (5–30)",
      grade_low: "Umbral de promedio bajo (1–10)",
      attendance_low: "Umbral de asistencia baja (0–100)",
      missing_work_low: "Umbral de TPs vencidos (1–20)",
    };
    a.open(
      "Políticas escolares",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api("/school/policies", "PATCH", {
            ...Object.fromEntries(
              Object.keys(fields).map((k) => [k, num(f, k)]),
            ),
            reason: value(f, "reason"),
          })
        }
      >
        {Object.entries(fields).map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              name={key}
              type="number"
              step="any"
              defaultValue={config.data?.policies[key]}
              required
            />
          </Field>
        ))}
        <Field label="Fundamento institucional">
          <textarea name="reason" minLength={10} required />
        </Field>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <Panel title="Mi cuenta">
        <p>
          <strong>{a.user.name}</strong> · {a.user.role}
        </p>
        <p>{a.user.school}</p>
        <p className="small muted">
          Hora escolar: {a.user.timezone}.{" "}
          {a.user.simulated_clock
            ? "Reloj simulado de prueba activo."
            : "Reloj del servidor."}
        </p>
        <p className="mt">
          El botón ? explica cada pantalla. Este piloto admite únicamente datos
          sintéticos. Ante un dato incorrecto, usa la solicitud de corrección
          contextual.
        </p>
      </Panel>
      {privileged && (
        <>
          <Panel
            title="Cuentas y autorizaciones"
            action={
              a.user.role === "admin" ? (
                <button className="btn primary" onClick={create}>
                  Crear cuenta
                </button>
              ) : (
                <button className="btn primary" onClick={policy}>
                  Editar políticas
                </button>
              )
            }
          >
            <State query={users}>
              {users.data?.map((u) => (
                <div className="student-row" key={u.id}>
                  <div className="grow">
                    <strong>{u.name}</strong>
                    <p className="small muted">
                      {u.username} · {u.role} ·{" "}
                      {u.active ? "Activa" : "Inactiva"}
                    </p>
                  </div>
                  {a.user.role === "admin" &&
                    u.id !== a.user.id &&
                    u.active && (
                      <button
                        className="link"
                        onClick={() =>
                          a.open(
                            "Desactivar cuenta",
                            <Form
                              label="Confirmar desactivación"
                              done={() => {
                                a.close();
                                a.refresh();
                              }}
                              submit={() =>
                                api(`/accounts/${u.id}/disable`, "POST")
                              }
                            >
                              <p>
                                Se denegarán las sesiones de {u.name} en la
                                próxima petición. Sus registros se conservan.
                              </p>
                            </Form>,
                          )
                        }
                      >
                        Desactivar
                      </button>
                    )}
                  {a.user.role === "directivo" &&
                    [
                      "docente",
                      "preceptor",
                      "directivo",
                      "orientacion",
                    ].includes(u.role) && (
                      <button className="link" onClick={() => assign(u)}>
                        Autorizar ámbito
                      </button>
                    )}
                </div>
              ))}
            </State>
          </Panel>
          {a.user.role === "directivo" && (
            <Panel title="Permisos revocables">
              {[
                ["assignments", "course"],
                ["teacher_assignments", "teaching"],
                ["support_grants", "support"],
              ].flatMap(([key, kind]) =>
                (config.data?.[key] || [])
                  .filter((r: Row) => kind === "support" || r.course_id != null)
                  .map((r: Row) => (
                    <div className="student-row" key={key + r.id}>
                      <p className="grow">
                        {kind} #{r.id} · Persona #
                        {r.user_id || r.teacher_id || r.staff_id} ·{" "}
                        {r.course_id
                          ? "Curso #" + r.course_id
                          : "Alumno #" + r.student_id}
                      </p>
                      <button
                        className="link"
                        onClick={() =>
                          a.open(
                            "Revocar permiso",
                            <Form
                              label="Revocar permiso"
                              done={() => {
                                a.close();
                                a.refresh();
                              }}
                              submit={(f) =>
                                api(
                                  `/school/grants/${kind}/${r.id}/revoke`,
                                  "POST",
                                  { reason: value(f, "reason") },
                                )
                              }
                            >
                              <Field label="Motivo de revocación">
                                <textarea
                                  name="reason"
                                  required
                                  minLength={10}
                                />
                              </Field>
                            </Form>,
                          )
                        }
                      >
                        Revocar
                      </button>
                    </div>
                  )),
              )}
            </Panel>
          )}
          <Panel title="Auditoría (últimos 200 eventos)">
            <State query={audit}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Acción</th>
                      <th>Registro</th>
                      <th>Actor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.data?.map((r) => (
                      <tr key={r.id}>
                        <td>{date(r.at)}</td>
                        <td>{r.action}</td>
                        <td>
                          {r.record_type} #{r.record_id || "—"}
                        </td>
                        <td>#{r.actor_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </State>
          </Panel>
        </>
      )}
    </div>
  );
}
