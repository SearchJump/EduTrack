// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
import { useState } from "react";
import { api, DEMO, Row } from "./api";
import {
  useApp,
  useData,
  Panel,
  State,
  Field,
  Form,
  value,
  Badge,
  Trend,
} from "./ui";
export function Evaluation() {
  const a = useApp(),
    q = useData<Row[]>("/evaluations/eligibility", a.rev),
    [score, setScore] = useState(0),
    [receipt, setReceipt] = useState("");
  return (
    <div className="stack narrow">
      <div className="intro">
        <div>
          <h2>Evaluar docentes</h2>
          <p>Tu experiencia ayuda a mejorar las clases.</p>
        </div>
        <span aria-hidden="true">⭐</span>
      </div>
      <div className="callout">
        <strong>Privacidad con límites claros</strong>
        <p>
          La elegibilidad está separada de las respuestas. Se publican grupos de
          al menos cinco evaluaciones. No incluyas nombres ni detalles que te
          identifiquen: no podemos prometer anonimato absoluto en grupos
          pequeños o texto libre.
        </p>
      </div>
      <State query={q}>
        <Panel>
          <Form
            label="Enviar evaluación"
            submit={async (f) => {
              if (!score)
                throw new Error("Selecciona una puntuación del 1 al 5.");
              const r = await api("/evaluations", "POST", {
                eligibility_id: Number(value(f, "eligibility")),
                score,
                comment: value(f, "comment"),
              });
              setReceipt(r.receipt);
              setScore(0);
              a.refresh();
            }}
          >
            <Field label="Docente y curso">
              <select name="eligibility" required>
                <option value="">Seleccionar docente habilitado</option>
                {q.data
                  ?.filter((e) => !e.used)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.teacher} · {e.course} · {e.term}
                    </option>
                  ))}
              </select>
            </Field>
            <fieldset>
              <legend>Puntuación (1 a 5)</legend>
              <div className="row mt">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="rating"
                    aria-label={"Puntuación " + n}
                    aria-pressed={score === n}
                    onClick={() => setScore(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label="Comentario constructivo (opcional)">
              <textarea
                name="comment"
                maxLength={1000}
                placeholder="¿Qué ayuda a aprender? ¿Qué podría mejorar?"
              />
            </Field>
          </Form>
          {!q.data?.some((e) => !e.used) && (
            <p className="muted mt">
              Ya respondiste todas las evaluaciones habilitadas para este
              período.
            </p>
          )}
        </Panel>
        {q.data?.flatMap((e) =>
          (e.responses || []).map((r: Row) => (
            <Panel key={r.id} title={"Respuesta de " + e.teacher + " al curso"}>
              <p>{r.text}</p>
            </Panel>
          )),
        )}
      </State>
      {receipt && (
        <div className="callout" role="status">
          <strong>Evaluación registrada</strong>
          <p>Comprobante: {receipt}</p>
          <p className="small">
            No se muestra al docente ni identifica tu respuesta.
          </p>
        </div>
      )}
    </div>
  );
}
export function Feedback() {
  const a = useApp(),
    q = useData<Row>("/feedback", a.rev),
    [course, setCourse] = useState(""),
    [term, setTerm] = useState(""),
    groups: Row[] = q.data?.groups || [],
    visible = groups.filter(
      (g) => (!course || g.course_id == course) && (!term || g.term_id == term),
    );
  function reply(g: Row) {
    a.open(
      "Responder al curso",
      <Form
        label="Enviar a moderación"
        done={() => {
          a.close();
          a.refresh();
          a.toast("Respuesta enviada a revisión de privacidad.");
        }}
        submit={(f) =>
          api("/feedback/responses", "POST", {
            course_id: g.course_id,
            term_id: g.term_id,
            text: value(f, "text"),
          })
        }
      >
        <p>
          El curso verá la respuesta después de la revisión. No puedes conocer
          la identidad de los evaluadores.
        </p>
        <Field label="Respuesta respetuosa y plan de mejora">
          <textarea name="text" required minLength={10} maxLength={1000} />
        </Field>
      </Form>,
    );
  }
  return (
    <div className="stack">
      <div className="intro">
        <div>
          <h2>
            {a.user.role === "docente"
              ? "Mi desempeño docente"
              : "Desempeño docente"}
          </h2>
          <p>Valoraciones agregadas y comentarios revisados.</p>
        </div>
        {a.user.role === "docente" && (
          <button className="btn primary" onClick={() => a.go("resources")}>
            Recursos pedagógicos
          </button>
        )}
      </div>
      <State query={q}>
        <div className="callout">{q.data?.privacy}</div>
        <div className="filters">
          <Field label="Curso">
            <select value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">Todos mis cursos</option>
              {[...new Set(groups.map((g) => g.course_id))].map((id) => (
                <option key={id} value={id}>
                  {groups.find((g) => g.course_id === id)?.course}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Período">
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              <option value="">Todos los períodos</option>
              {[...new Set(groups.map((g) => g.term_id))].map((id) => (
                <option key={id} value={id}>
                  {groups.find((g) => g.term_id === id)?.term}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid2">
          {visible.map((g) => (
            <Panel
              key={`${g.teacher_id}/${g.course_id}/${g.term_id}`}
              title={g.teacher}
              action={<Badge value={g.course} />}
            >
              <p className="eyebrow">{g.term}</p>
              <div className="big-number">
                {g.suppressed ? "—" : g.score}
                <span className="small muted"> / 5</span>
              </div>
              <p className="muted small">
                {g.suppressed
                  ? `Resultado reservado: se necesitan al menos ${g.minimum} respuestas.`
                  : `Basado en ${g.sample} respuestas. Una valoración no mide todo el desempeño.`}
              </p>
              {g.comments.map((c: string, i: number) => (
                <div className="note mt" key={i}>
                  “{c}”
                </div>
              ))}
              {g.responses.map((r: Row) => (
                <div className="callout mt" key={r.id}>
                  <strong>Respuesta al curso</strong>
                  <p>{r.text}</p>
                </div>
              ))}
              {a.user.role === "docente" && !g.suppressed && (
                <button className="btn secondary mt" onClick={() => reply(g)}>
                  Responder al curso
                </button>
              )}
            </Panel>
          ))}
        </div>
        <Panel title="Tendencia de valoraciones">
          <Trend
            labels={visible.map((g) => g.course + " / " + g.term)}
            values={visible.map((g) => g.score)}
            title="Valoración agregada"
            max={5}
          />
        </Panel>
        {a.user.role === "docente" && (
          <Panel title="Indicador separado de manejo de aula">
            <p>
              Ajuste revisado del piloto:{" "}
              <strong>{q.data?.classroom_adjustment}</strong>. No altera las
              valoraciones anónimas. Solo se demuestra con datos sintéticos y
              existe apelación/revocación.
            </p>
          </Panel>
        )}
        {q.data?.can_moderate && <Moderation />}
      </State>
    </div>
  );
}
function Moderation() {
  const a = useApp(),
    q = useData<Row>("/feedback/moderation", a.rev);
  function review(r: Row, kind: string) {
    a.open(
      "Revisión de privacidad",
      <Form
        done={() => {
          a.close();
          a.refresh();
        }}
        submit={(f) =>
          api(`/feedback/moderation/${kind}/${r.id}`, "POST", {
            approve: value(f, "decision") === "approve",
            screened_text: value(f, "text"),
          })
        }
      >
        <div className="callout warning">
          Permiso explícito. Elimina nombres y detalles identificatorios. No
          intentes identificar al autor.
        </div>
        <Field label="Texto revisado">
          <textarea
            name="text"
            defaultValue={r.comment || r.text}
            maxLength={1000}
          />
        </Field>
        <Field label="Decisión">
          <select name="decision">
            <option value="approve">Aprobar texto revisado</option>
            <option value="reject">No publicar</option>
          </select>
        </Field>
      </Form>,
    );
  }
  return (
    <Panel title="Moderación de privacidad autorizada">
      <State query={q}>
        {["comments", "responses"].flatMap((key) =>
          (q.data?.[key] || []).map((r: Row) => (
            <div className="note" key={key + r.id}>
              <p>{r.comment || r.text}</p>
              <button
                className="link"
                onClick={() =>
                  review(r, key === "comments" ? "comment" : "response")
                }
              >
                Revisar para publicación
              </button>
            </div>
          )),
        )}
        {!q.data?.comments.length && !q.data?.responses.length && (
          <p>No hay textos pendientes.</p>
        )}
      </State>
    </Panel>
  );
}
