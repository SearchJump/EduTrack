import { useEffect, useState } from "react";
import { api, Row, DEMO } from "./api";
import {
  useApp,
  useData,
  Panel,
  State,
  ErrorBox,
  Field,
  Form,
  value,
  num,
  Badge,
  date,
  statuses,
} from "./ui";
export function CorrectionWizard({
  initial,
}: {
  initial?: { kind: string; record: Row; student: number };
}) {
  const a = useApp(),
    students = useData<Row[]>("/students"),
    [sid, setSid] = useState(initial?.student || 0),
    [kind, setKind] = useState(
      initial?.kind || (a.user.role === "preceptor" ? "attendance" : "grade"),
    ),
    [rid, setRid] = useState(initial?.record.id || 0),
    profile = useData<Row>(sid ? "/students/" + sid : null, a.rev);
  useEffect(() => {
    if (!sid && students.data?.length === 1) setSid(students.data[0].id);
  }, [students.data, sid]);
  const records: Row[] = initial
    ? [initial.record]
    : (
        profile.data?.[
          kind === "grade" ? "grades" : kind === "note" ? "notes" : "attendance"
        ] || []
      ).filter(
        (r: Row) =>
          !["preceptor", "docente"].includes(a.user.role) ||
          r.author_id === a.user.id,
      );
  return (
    <Form
      label="Enviar solicitud"
      done={() => {
        a.close();
        a.refresh();
        a.toast("Solicitud enviada al revisor asignado.");
      }}
      submit={(f) =>
        api("/corrections", "POST", {
          record_type: kind,
          record_id: rid,
          reason: value(f, "reason"),
          proposal:
            kind === "grade"
              ? { value: num(f, "proposal") }
              : kind === "note"
                ? { text: value(f, "proposal") }
                : { status: value(f, "proposal") },
        })
      }
    >
      {!initial && (
        <>
          <Field label="Alumno">
            <select
              value={sid}
              onChange={(e) => {
                setSid(Number(e.target.value));
                setRid(0);
              }}
              required
            >
              <option value="0">Seleccione un alumno</option>
              {students.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tipo de registro">
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setRid(0);
              }}
            >
              {a.user.role !== "preceptor" && (
                <option value="grade">Calificación</option>
              )}
              {a.user.role === "docente" && (
                <option value="note">Nota docente</option>
              )}
              {a.user.role !== "docente" && (
                <option value="attendance">Asistencia</option>
              )}
            </select>
          </Field>
          <Field label="Registro a corregir">
            <select
              value={rid || ""}
              onChange={(e) => setRid(Number(e.target.value))}
              required
            >
              <option value="">Seleccione un registro</option>
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.id} · {r.title || date(r.day || r.created_at)} ·{" "}
                  {r.value ?? r.text?.slice(0, 55) ?? statuses[r.status]}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
      {initial && (
        <p>
          Registro #{rid} ·{" "}
          {kind === "grade"
            ? "Calificación"
            : kind === "note"
              ? "Nota docente"
              : "Asistencia"}
        </p>
      )}
      {kind === "note" && (
        <div className="callout">
          Al solicitar revisión compartes el texto de esta nota con el directivo
          revisor asignado, incluida una nota personal.
        </div>
      )}
      <Field label="Valor propuesto">
        {kind === "grade" ? (
          <input
            name="proposal"
            type="number"
            min={1}
            max={10}
            step="0.1"
            required
          />
        ) : kind === "note" ? (
          <textarea name="proposal" minLength={3} maxLength={2000} required />
        ) : (
          <select name="proposal">
            {Object.entries(statuses).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Motivo y evidencia de la corrección">
        <textarea name="reason" minLength={10} maxLength={2000} required />
      </Field>
      <p className="small muted">
        La solicitud conserva el original. El envío no modifica el registro;
        requiere una decisión fundamentada.
      </p>
    </Form>
  );
}
export function Corrections() {
  const a = useApp(),
    q = useData<Row[]>("/corrections", a.rev);
  function review(r: Row) {
    a.open(
      "Revisar solicitud #" + r.id,
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(`/corrections/${r.id}/review`, "POST", {
            version: r.version,
            approve: value(f, "decision") === "approve",
            reason: value(f, "reason"),
          })
        }
      >
        <p>{r.reason}</p>
        <p>Original: {Object.values(r.original || {}).join(" · ")}</p>
        <p>Propuesta: {Object.values(r.proposal).join(" · ")}</p>
        <Field label="Decisión">
          <select name="decision">
            <option value="approve">Aprobar corrección excepcional</option>
            <option value="reject">Rechazar solicitud</option>
          </select>
        </Field>
        <Field label="Fundamento de la decisión">
          <textarea name="reason" required minLength={10} />
        </Field>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Solicitudes de corrección</h2>
          <p>Original, propuesta, revisión y decisión.</p>
        </div>
        {a.user.role !== "directivo" && (
          <button
            className="btn primary"
            onClick={() => a.open("Reportar error", <CorrectionWizard />)}
          >
            Reportar error
          </button>
        )}
      </div>
      <State query={q}>
        {q.data?.map((r) => (
          <Panel
            key={r.id}
            title={`Solicitud #${r.id} · ${r.record_type} #${r.record_id}`}
            action={<Badge value={r.status} />}
          >
            <p>{r.reason}</p>
            <p>Propuesta: {Object.values(r.proposal).join(" · ")}</p>
            <p className="small muted">
              Revisor asignado #{r.reviewer_id} · {date(r.created_at)}
            </p>
            {r.decision_reason && (
              <div className="callout">Decisión: {r.decision_reason}</div>
            )}
            {a.user.role === "directivo" && r.status === "pendiente" && (
              <button className="btn primary mt" onClick={() => review(r)}>
                Revisar solicitud
              </button>
            )}
          </Panel>
        ))}
        {!q.data?.length && (
          <p className="empty">No hay solicitudes en tu ámbito.</p>
        )}
      </State>
    </div>
  );
}
export const actions: Record<string, string> = {
  llamada: "Avisar a los tutores mediante llamada",
  reunion: "Organizar una reunión con los padres",
  aviso: "Llamado de atención",
  conversacion: "Solicitar hablar a solas con el alumno",
};
export function InterventionForm({ student }: { student?: number }) {
  const a = useApp(),
    students = useData<Row[]>("/students"),
    [sid, setSid] = useState(student || 0),
    [action, setAction] = useState("llamada"),
    contacts = useData<Row>(sid ? `/students/${sid}/contacts` : null, a.rev),
    [key] = useState(crypto.randomUUID());
  return (
    <Form
      label="Registrar propuesta"
      done={() => {
        a.close();
        a.refresh();
      }}
      submit={(f) =>
        api(
          "/interventions",
          "POST",
          {
            student_id: sid,
            assigned_id: num(f, "assigned"),
            action,
            reason: value(f, "reason"),
            recipient_ids: f.getAll("recipient").map(Number),
            scheduled_at: value(f, "scheduled")
              ? value(f, "scheduled") + ":00-03:00"
              : null,
          },
          key,
        )
      }
    >
      <Field label="Alumno con factores activos">
        <select
          value={sid || ""}
          onChange={(e) => setSid(Number(e.target.value))}
          required
        >
          <option value="">Seleccionar</option>
          {students.data
            ?.filter((s) => s.risk.severity !== "Bajo")
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Acción propuesta">
        <select value={action} onChange={(e) => setAction(e.target.value)}>
          {Object.entries(actions)
            .filter(
              ([key]) => key !== "conversacion" || a.user.role === "preceptor",
            )
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
      </Field>
      <State query={contacts}>
        <Field label="Responsable asignado">
          <select name="assigned" required>
            <option value="">Seleccionar responsable</option>
            {contacts.data?.staff
              .filter(
                (u: Row) => action !== "conversacion" || u.role === "preceptor",
              )
              .map((u: Row) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </Field>
        <fieldset>
          <legend>Destinatarios autorizados</legend>
          {contacts.data?.family.map((u: Row) => (
            <label className="check" key={u.id}>
              <input type="checkbox" name="recipient" value={u.id} />
              {u.name}
            </label>
          ))}
        </fieldset>
      </State>
      <Field label="Motivo y apoyo propuesto">
        <textarea name="reason" minLength={10} required />
      </Field>
      <Field label="Fecha propuesta (opcional, hora de Argentina)">
        <input name="scheduled" type="datetime-local" />
      </Field>
      <div className="callout">
        Seleccionar una acción crea una propuesta. Una llamada se marca
        completada solo cuando se registra su resultado. No se realiza una
        llamada automáticamente. Respeta los protocolos escolares de
        acompañamiento y privacidad.
      </div>
    </Form>
  );
}
export function Interventions() {
  const a = useApp(),
    q = useData<Row[]>("/interventions", a.rev);
  function transition(r: Row) {
    const options =
      r.status === "propuesta"
        ? ["aprobada", "cancelada"]
        : r.status === "aprobada"
          ? ["programada", "completada", "cancelada"]
          : ["completada", "cancelada"];
    a.open(
      "Actualizar acción #" + r.id,
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api("/interventions/" + r.id, "PATCH", {
            version: r.version,
            status: value(f, "status"),
            follow_up: value(f, "follow"),
            scheduled_at: value(f, "scheduled")
              ? value(f, "scheduled") + ":00-03:00"
              : null,
          })
        }
      >
        <Field label="Nuevo estado">
          <select name="status">
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Cita (requerida al programar, hora de Argentina)">
          <input name="scheduled" type="datetime-local" />
        </Field>
        <Field label="Seguimiento y resultado verificado">
          <textarea name="follow" required minLength={10} />
        </Field>
        <p className="small">
          La aprobación o programación añade notificaciones y correo local a la
          cola para los destinatarios previamente seleccionados.
        </p>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Intervenciones institucionales</h2>
          <p>Propuestas y seguimiento; no es una votación colectiva.</p>
        </div>
        <button
          className="btn primary"
          onClick={() => a.open("Proponer apoyo", <InterventionForm />)}
        >
          Proponer acción
        </button>
      </div>
      <State query={q}>
        {q.data?.map((r) => (
          <Panel
            key={r.id}
            title={actions[r.action]}
            action={<Badge value={r.status} />}
          >
            <p>
              <strong>{r.student}</strong> · Responsable: {r.assigned}
            </p>
            <p>{r.reason}</p>
            {r.follow_up && <p>Seguimiento: {r.follow_up}</p>}
            <details className="mt">
              <summary>Historial inmutable</summary>
              {r.events.map((e: Row) => (
                <p key={e.id}>
                  {date(e.at)} · {e.before || "Inicio"} → {e.after}: {e.note}
                </p>
              ))}
            </details>
            {!["completada", "cancelada"].includes(r.status) && (
              <button
                className="btn secondary mt"
                onClick={() => transition(r)}
              >
                Actualizar seguimiento
              </button>
            )}
          </Panel>
        ))}
        {!q.data?.length && (
          <p className="empty">Todavía no hay propuestas en tu ámbito.</p>
        )}
      </State>
    </div>
  );
}
export function Messages() {
  const a = useApp(),
    canSend = ["preceptor", "directivo", "orientacion"].includes(a.user.role),
    q = useData<Row[]>("/messages", a.rev),
    contacts = useData<Row[]>(canSend ? "/recipients" : null);
  function compose() {
    const key = crypto.randomUUID();
    a.open(
      "Nueva comunicación",
      <Form
        label="Guardar y poner en cola"
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(
            "/messages",
            "POST",
            {
              recipient_ids: f.getAll("recipient").map(Number),
              title: value(f, "title"),
              body: value(f, "body"),
              email: f.has("email"),
            },
            key,
          )
        }
      >
        <fieldset className="recipient-list">
          <legend>Selecciona destinatarios de tu ámbito</legend>
          {contacts.data?.map((u) => (
            <label key={u.id} className="check">
              <input type="checkbox" name="recipient" value={u.id} />
              {u.name} · {u.role}
            </label>
          ))}
        </fieldset>
        <Field label="Asunto">
          <input name="title" required minLength={3} maxLength={150} />
        </Field>
        <Field label="Mensaje">
          <textarea name="body" required minLength={10} maxLength={2000} />
        </Field>
        <label className="check">
          <input type="checkbox" name="email" />
          Entregar también a Mailpit local
        </label>
        <p className="small muted">
          Todos los destinatarios son ficticios. La entrega se informa después
          de la aceptación SMTP.
        </p>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>Comunicaciones</h2>
          <p>Bandeja interna y estado real de correo local.</p>
        </div>
        {canSend && (
          <button
            className="btn primary"
            onClick={compose}
            disabled={contacts.loading || !contacts.data?.length}
          >
            Nueva comunicación
          </button>
        )}
      </div>
      {canSend && contacts.error && (
        <ErrorBox message={contacts.error} retry={contacts.reload} />
      )}
      {canSend &&
        !contacts.loading &&
        !contacts.error &&
        !contacts.data?.length && (
          <p className="empty">
            No hay destinatarios autorizados en tu ámbito.
          </p>
        )}
      {canSend && (
        <div className="callout">
          <a href="http://localhost:8025" target="_blank" rel="noreferrer">
            Abrir vista previa de Mailpit
          </a>
          <p className="small">
            Solo el operador local puede abrir este buzón de prueba. «Aceptado»
            confirma SMTP, no lectura del destinatario.
          </p>
        </div>
      )}
      <State query={q}>
        {q.data?.map((r) => (
          <Panel
            key={r.id}
            title={r.title}
            action={<Badge value={r.read ? "Leído" : "Sin leer"} />}
          >
            <p className="small muted">
              {date(r.at)} · Para: {r.recipient}
            </p>
            <p>{r.body}</p>
            <div className="row mt">
              {r.recipient_id === a.user.id && !r.read && (
                <button
                  className="link"
                  onClick={() =>
                    a.act(() => api(`/messages/${r.id}/read`, "POST"))
                  }
                >
                  Marcar leído
                </button>
              )}
              {r.outbox && (
                <>
                  <Badge value={"Correo: " + r.outbox.status} />
                  <span className="small">Intentos: {r.outbox.attempts}</span>
                  {r.outbox.error && <span>{r.outbox.error}</span>}
                  {["error", "fallido"].includes(r.outbox.status) && (
                    <button
                      className="btn secondary"
                      onClick={() =>
                        a.act(() => api(`/outbox/${r.outbox.id}/retry`, "POST"))
                      }
                    >
                      Reintentar entrega
                    </button>
                  )}
                </>
              )}
            </div>
          </Panel>
        ))}
        {!q.data?.length && (
          <p className="empty">No hay comunicaciones disponibles.</p>
        )}
      </State>
    </div>
  );
}
