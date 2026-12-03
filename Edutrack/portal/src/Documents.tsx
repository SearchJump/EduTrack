// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
import { useState } from "react";
import { api, type Row } from "./api";
import { useApp, useData, Panel, State, ErrorBox } from "./ui";

export function Documents() {
  const app = useApp(),
    q = useData<Row>("/demo-document", app.rev),
    [draft, setDraft] = useState<Row[] | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [source, setSource] = useState("");
  const rows = draft || q.data?.rows || [],
    approved = q.data?.status === "approved",
    canEdit = ["docente", "directivo", "preceptor"].includes(app.user.role);
  function edit(i: number, key: string, v: any) {
    const next = structuredClone(rows);
    next[i][key] = v;
    if (key !== "checked") next[i].checked = false;
    setDraft(next);
    app.dirty.current = true;
  }
  async function extract() {
    setBusy(true);
    setError("");
    try {
      const origin = ["edutrack-test.onrender.com", "127.0.0.1"].includes(
        location.hostname,
      )
        ? location.origin
        : "https://edutrack-test.onrender.com";
      const r = await fetch(origin + "/Edutrack/api/demo-extract", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: "synthetic-sheet" }),
        signal: AbortSignal.timeout(90000),
      });
      const result = await r.json();
      if (!r.ok)
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "La IA no está disponible ahora. Probá el ejemplo manual.",
        );
      if (!result.draft?.rows?.length)
        throw new Error(
          "La IA no encontró filas. Podés cargar el ejemplo manual.",
        );
      setDraft(
        result.draft.rows.map((x: Row) => ({
          student_key: x.student_key,
          raw_value: x.raw_value,
          checked: false,
        })),
      );
      setSource(
        "Borrador generado con IA: compará legajos y notas con la imagen.",
      );
      app.dirty.current = true;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(approve = false) {
    setBusy(true);
    setError("");
    try {
      await api("/demo-document", "PUT", {
        version: q.data!.version,
        rows,
        approve,
      });
      setDraft(null);
      app.dirty.current = false;
      app.refresh();
      app.toast(
        approve
          ? "Planilla simulada aprobada. Las dos notas se agregaron a los perfiles de ejemplo."
          : "Borrador de prueba guardado.",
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
          <h2>De la planilla al registro</h2>
          <p>
            Probá la transcripción y revisión con un original completamente
            simulado.
          </p>
        </div>
      </div>
      <div className="callout">
        La imagen incluida tiene dos estudiantes de ejemplo. La demo no consulta
        ni sube originales privados.{" "}
        {approved
          ? "Ya fue aprobada; reiniciá la demo para repetir la prueba."
          : "Las notas se incorporan a la demo solo después de tu revisión."}
      </div>
      <Panel title="Planilla de ejemplo (simulada)">
        <a href="./demo-planilla.png" target="_blank" rel="noreferrer">
          <img
            src="./demo-planilla.png"
            alt="Planilla simulada: DEMO-013 tiene nota 8 y DEMO-014 nota 7. Matemática VI, 6° C, trimestre 1 de 2026."
            style={{ width: "100%", height: "auto" }}
          />
        </a>
      </Panel>
      <State query={q}>
        <Panel title={approved ? "Revisión completada" : "Tu borrador"}>
          {canEdit && !approved && (
            <div className="row">
              <button
                className="btn primary"
                disabled={busy || !!rows.length}
                onClick={extract}
              >
                {busy ? "Preparando…" : "Transcribir ejemplo con IA"}
              </button>
              <button
                className="btn secondary"
                disabled={busy || !!rows.length}
                onClick={() => {
                  setDraft([
                    { student_key: "DEMO-013", raw_value: "8", checked: false },
                    { student_key: "DEMO-014", raw_value: "7", checked: false },
                  ]);
                  app.dirty.current = true;
                  setSource("Ejemplo manual cargado: esta opción no usa IA.");
                }}
              >
                Cargar ejemplo manual
              </button>
            </div>
          )}
          {source && <p className="callout mt">{source}</p>}
          {error && <ErrorBox message={error} />}
          {!!rows.length ? (
            <div className="table-wrap mt">
              <table>
                <thead>
                  <tr>
                    <th>Legajo de ejemplo</th>
                    <th>Nota (1–10)</th>
                    <th>Revisión</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: Row, i: number) => (
                    <tr key={i}>
                      <td>
                        <input
                          aria-label={`Legajo de la fila ${i + 1}`}
                          value={r.student_key}
                          disabled={!canEdit || approved}
                          onChange={(e) =>
                            edit(i, "student_key", e.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`Nota de la fila ${i + 1}`}
                          type="number"
                          min="1"
                          max="10"
                          step="0.1"
                          value={r.raw_value}
                          disabled={!canEdit || approved}
                          onChange={(e) => edit(i, "raw_value", e.target.value)}
                        />
                      </td>
                      <td>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={r.checked}
                            disabled={!canEdit || approved}
                            onChange={(e) =>
                              edit(i, "checked", e.target.checked)
                            }
                          />
                          Verificado con el original
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Prepará el borrador para empezar a revisar.</p>
          )}
          {canEdit && !approved && !!rows.length && (
            <div className="row mt">
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => save()}
              >
                Guardar borrador
              </button>
              <button
                className="btn primary"
                disabled={busy || rows.some((r: Row) => !r.checked)}
                onClick={() => save(true)}
              >
                Aprobar planilla simulada
              </button>
            </div>
          )}
          {!canEdit && (
            <p className="small mt">
              Podés consultar el ejemplo. Cambiá a docente, preceptoría o
              dirección para probar la revisión.
            </p>
          )}
        </Panel>
      </State>
    </div>
  );
}
