// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
import {
  useEffect,
  useState,
  useRef,
  useId,
  createContext,
  useContext,
} from "react";
import type { ReactNode, FormEvent } from "react";
import { api, Row } from "./api";
export const roles: Record<string, string> = {
  preceptor: "Preceptor / Coordinador",
  directivo: "Directivo",
  docente: "Docente",
  alumno: "Alumno / Estudiante",
  tutor: "Tutor / Familia",
  orientacion: "Equipo de orientación",
  admin: "Administrador técnico",
};
export const statuses: Record<string, string> = {
  presente: "Presente",
  ausente: "Ausente",
  tarde: "Llegada tardía",
  justificado: "Ausente justificado",
};
export const Context = createContext<any>(null);
export const useApp = () => useContext(Context);
export function useData<T = any>(path: string | null, revision = 0) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(!!path),
    [counter, setCounter] = useState(0);
  useEffect(() => {
    let active = true;
    if (!path) {
      setLoading(false);
      setData(null);
      return;
    }
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, revision, counter]);
  return { data, error, loading, reload: () => setCounter((n) => n + 1) };
}
export function Panel({
  title,
  children,
  action,
}: {
  title?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel">
      {title && (
        <div className="panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      <div className="panel-body">{children}</div>
    </section>
  );
}
export function ErrorBox({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="error">
      <span>{message}</span>
      {retry && (
        <button className="btn secondary" onClick={retry}>
          Reintentar
        </button>
      )}
    </div>
  );
}
export function Loading() {
  return (
    <p role="status" className="empty">
      Cargando información…
    </p>
  );
}
export function State({
  query,
  children,
}: {
  query: any;
  children: ReactNode;
}) {
  return query.loading ? (
    <Loading />
  ) : query.error ? (
    <ErrorBox message={query.error} retry={query.reload} />
  ) : (
    <>{children}</>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Form({
  children,
  submit,
  label = "Guardar",
  done,
}: {
  children: ReactNode;
  submit: (f: FormData) => Promise<unknown>;
  label?: string;
  done?: () => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      await submit(new FormData(form));
      setSaved(true);
      done?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} className="stack">
      {children}
      {error && <ErrorBox message={error} />}
      <div className="row end">
        {saved && <span role="status">Guardado</span>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Guardando…" : label}
        </button>
      </div>
    </form>
  );
}
export const value = (f: FormData, key: string) => String(f.get(key) || "");
export const num = (f: FormData, key: string) => Number(value(f, key));
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modal-head">
        <h2 id={id}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Cerrar diálogo"
          onClick={close}
        >
          ×
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </dialog>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span
      className={
        "badge " +
        (value === "Alto"
          ? "danger"
          : value === "Medio"
            ? "warning"
            : value === "Bajo"
              ? "success"
              : "neutral")
      }
    >
      {value === "Alto" ? "⚠️ " : value === "Bajo" ? "🎯 " : ""}
      {value}
    </span>
  );
}
export const date = (d: string | undefined | null) =>
  d
    ? new Date(d.length === 10 ? d + "T12:00:00Z" : d).toLocaleDateString(
        "es-AR",
        { timeZone: "America/Argentina/Buenos_Aires" },
      )
    : "Sin datos";
export const time = (d: string) =>
  new Date(d).toLocaleTimeString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
  });
export const pct = (n: number | null | undefined) =>
  n == null ? "Sin datos" : n.toLocaleString("es-AR") + "%";
export function Trend({
  values,
  labels,
  title,
  max = 100,
}: {
  values: (number | null)[];
  labels: string[];
  title: string;
  max?: number;
}) {
  return (
    <figure>
      <svg
        className="trend"
        viewBox="0 0 600 150"
        role="img"
        aria-label={title}
      >
        <title>{title}</title>
        {[0, 0.5, 1].map((n) => (
          <g key={n}>
            <line
              x1="35"
              x2="585"
              y1={125 - n * 100}
              y2={125 - n * 100}
              stroke="#cbd5e1"
            />
            <text x="2" y={129 - n * 100} fill="#475569" fontSize="12">
              {Math.round(n * max)}
            </text>
          </g>
        ))}
        <polyline
          fill="none"
          stroke="#047857"
          strokeWidth="3"
          points={values
            .map((v, i) =>
              v == null
                ? ""
                : `${45 + (i * 535) / Math.max(1, values.length - 1)},${125 - (v / max) * 100}`,
            )
            .join(" ")}
        />
        {values.map(
          (v, i) =>
            v != null && (
              <circle
                key={i}
                cx={45 + (i * 535) / Math.max(1, values.length - 1)}
                cy={125 - (v / max) * 100}
                r="4"
                fill="#047857"
              />
            ),
        )}
      </svg>
      <details>
        <summary>Ver datos del gráfico: {title}</summary>
        <table>
          <thead>
            <tr>
              <th>Período</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={i}>
                <td>{l}</td>
                <td>{values[i] ?? "Sin datos"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
export function Risk({ risk }: { risk: Row }) {
  return (
    <div className="stack">
      <div className="row">
        <Badge value={risk.severity} />
        <span className="muted small">
          Calculado: {date(risk.calculated_at)}
        </span>
      </div>
      <ul>
        {risk.factors.map((f: string) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <p className="small muted">
        Regla explicable de acompañamiento. Verifique el contexto; no es una
        predicción de abandono.
      </p>
    </div>
  );
}
