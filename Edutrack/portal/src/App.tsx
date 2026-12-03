// EduTrack · Ideas del equipo estudiantil. Diseño e implementación: Nicolás Medina, exalumno del Colegio Nacional Bartolomé Mitre.
// https://www.linkedin.com/in/nmedina777/ · nikcyberintel@gmail.com
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  GraduationCap,
  LayoutDashboard,
  Users,
  CalendarCheck,
  ClipboardList,
  ShieldCheck,
  MessageSquare,
  Star,
  BookOpen,
  Map,
  Settings,
  LogOut,
  Menu,
  Bug,
  Bell,
  TriangleAlert,
} from "lucide-react";
import { api, DEMO, Row } from "./api";
import {
  Context,
  Modal,
  Field,
  Form,
  value,
  Loading,
  roles,
  ErrorBox,
} from "./ui";
import { Documents } from "./Documents";
import { Dashboard, Attendance, Students, Profile } from "./Core";
import {
  Corrections,
  CorrectionWizard,
  Interventions,
  Messages,
} from "./Workflows";
import { Evaluation, Feedback } from "./Feedback";
import {
  Reports,
  Sociology,
  Resources,
  Misconduct,
  Notices,
  Account,
} from "./Supporting";
const academic = [
    "preceptor",
    "directivo",
    "docente",
    "orientacion",
    "alumno",
    "tutor",
  ],
  all = [...academic, "admin"];
const menu = [
  {
    id: "documents",
    label: "Planillas de ejemplo",
    icon: BookOpen,
    roles: academic,
  },
  {
    id: "dashboard",
    label: "Alertas tempranas",
    icon: LayoutDashboard,
    roles: ["preceptor", "directivo", "docente", "orientacion"],
  },
  { id: "students", label: "Alumnos (Ver todo)", icon: Users, roles: academic },
  {
    id: "attendance",
    label: "Tomar asistencia",
    icon: CalendarCheck,
    roles: ["preceptor"],
  },
  {
    id: "reports",
    label: "Informes de asistencia",
    icon: ClipboardList,
    roles: ["preceptor", "directivo", "docente"],
  },
  {
    id: "corrections",
    label: "Solicitudes de corrección",
    icon: Bug,
    roles: ["preceptor", "directivo", "docente", "alumno", "tutor"],
  },
  {
    id: "interventions",
    label: "Intervenciones",
    icon: ShieldCheck,
    roles: ["preceptor", "directivo", "orientacion"],
  },
  { id: "messages", label: "Comunicaciones", icon: MessageSquare, roles: all },
  {
    id: "feedback",
    label: "Desempeño docente",
    icon: Star,
    roles: ["preceptor", "directivo", "docente"],
  },
  {
    id: "evaluation",
    label: "Evaluar docentes",
    icon: Star,
    roles: ["alumno"],
  },
  {
    id: "resources",
    label: "Recursos pedagógicos",
    icon: BookOpen,
    roles: ["docente"],
  },
  {
    id: "misconduct",
    label: "Incidentes y revisión",
    icon: TriangleAlert,
    roles: ["preceptor", "directivo", "docente", "orientacion"],
  },
  {
    id: "sociology",
    label: "Sociología / Territorio",
    icon: Map,
    roles: ["directivo", "orientacion"],
  },
  { id: "notices", label: "Avisos institucionales", icon: Bell, roles: all },
  { id: "account", label: "Mi cuenta y ayuda", icon: Settings, roles: all },
];
const help: Record<string, string[]> = {
  login: [
    "Elegí un perfil de ejemplo y tocá Entrar a la demostración. No necesitás contraseña para explorar los datos simulados.",
    "Podés cambiar de perfil al salir y volver a entrar. Reiniciar demo recupera todos los ejemplos originales en este navegador.",
  ],
  dashboard: [
    "Los porcentajes de curso usan todos los registros de alumnos y fechas cargadas. Una fecha sin carga no cuenta como ausencia.",
    "Ver todo agrupa los alumnos autorizados por curso, con entregas pendientes y un historial expandible.",
    "Las alertas combinan calificaciones, tendencia de asistencia y TPs vencidos. Registrar revisión reconoce la alerta; no modifica los factores.",
  ],
  students: [
    "Filtra por curso, nivel, nombre y fecha de cálculo. El + muestra únicamente actas y notas permitidas para tu identidad.",
    "TPs sin presentar cuenta entregas vencidas y pendientes. Abre el perfil para consultar su detalle. El docente asignado puede crear evaluaciones y TPs.",
  ],
  attendance: [
    "Solo preceptores asignados cargan asistencia. Selecciona un curso, marca cada alumno y revisa las excepciones después de marcar presentes a todos.",
    "Guardar asistencia escribe toda la lista en una sola transacción. Los cambios sin guardar se advierten al salir.",
    "La demo usa una fecha de ejemplo fija para que puedas repetir la prueba. Un error en una asistencia ya cerrada se puede enviar a dirección como solicitud de corrección.",
  ],
  profile: [
    "Consulta calificaciones, promedios por materia, entregas, asistencia e historial permitido. Los datos del docente se limitan a su asignación.",
    "El docente puede editar los registros de ejemplo que creó. Cada cambio pide un motivo y conserva un historial para revisar lo ocurrido.",
    "Reportar error solicita revisión sin cambiar el original. Una nota privada compartida para revisión solo se revela al directivo asignado. Las revisiones preservan el valor anterior.",
  ],
  corrections: [
    "Selecciona alumno, tipo de registro, valor propuesto y evidencia. El revisor recibe una notificación.",
    "Dirección aprueba o rechaza con fundamento. Si el original cambió, la aprobación se bloquea y hace falta una nueva solicitud.",
  ],
  interventions: [
    "Seleccionar una acción crea una propuesta, no un voto ni una llamada automática. El responsable y destinatarios deben estar autorizados.",
    "Aprobar permite programar o completar con resultado verificado. El historial conserva cada transición.",
    "Hablar a solas está reservado a preceptoría. Sigue los protocolos escolares para menores; las notificaciones no revelan detalles sensibles.",
  ],
  messages: [
    "Nueva comunicación guarda mensajes simulados en la bandeja de los perfiles elegidos. No se envían correos ni mensajes externos.",
    "Cambiá al perfil destinatario para leer la comunicación de prueba. Todo permanece en este navegador.",
  ],
  feedback: [
    "El docente ve sus grupos; dirección los grupos autorizados; preceptoría solo agregados. Se reservan muestras menores que el umbral mínimo.",
    "Los comentarios requieren revisión de privacidad. Responder al curso crea una respuesta pendiente de moderación. La respuesta aprobada aparece a los alumnos elegibles.",
    "El indicador de manejo de aula es separado de las valoraciones anónimas.",
  ],
  evaluation: [
    "Selecciona un docente habilitado y una puntuación de 1 a 5; el botón elegido queda marcado.",
    "Solo se permite un envío por docente, curso y período. El comprobante no contiene el ID de la respuesta. Evita nombres y situaciones identificatorias.",
  ],
  reports: [
    "Filtra por curso y fechas; las exportaciones CSV/PDF respetan tu ámbito.",
    "El porcentaje individual utiliza un solo alumno; el porcentaje del curso reúne todas las oportunidades registradas. Justificados se excluyen y tardías cuentan como presencia en la política inicial.",
  ],
  sociology: [
    "Las zonas son ficticias y se muestran solo como agregados de al menos cinco personas.",
    "Filtra por fechas y curso. No se publican hogares ni diagnósticos. Esta función no admite bases reales.",
  ],
  resources: [
    "Busca una palabra y abre las secciones de la guía. Elige una práctica y registra qué observaste.",
    "La revisión de recursos en incidentes debe documentarse; abrir esta pantalla no prueba haber aplicado una práctica.",
  ],
  misconduct: [
    "Describe hechos verificables, evita etiquetas y conserva la evidencia solo durante el plazo escolar.",
    "El personal autorizado revisa; el docente puede apelar. El ajuste sintético requiere confirmación y revisión documentada de recursos. Apelar o revocar elimina el ajuste.",
  ],
  notices: [
    "Los avisos son comunicaciones generales de la escuela. Dirección puede publicar; las demás identidades consultan.",
  ],
  account: [
    "El administrador crea/desactiva cuentas sin acceso académico rutinario. Dirección autoriza curso/materia o apoyo individual con propósito y vencimiento.",
    "La revocación se aplica en la próxima petición. Los registros históricos se conservan. El despliegue real requiere revisión institucional, privacidad, MFA, TLS y restauración probada.",
  ],
};
export default function App() {
  const [user, setUser] = useState<Row | null>(null),
    [ready, setReady] = useState(false),
    [view, setView] = useState("dashboard"),
    [rev, setRev] = useState(0),
    [mobile, setMobile] = useState(false),
    [modal, setModal] = useState<{ title: string; body: ReactNode } | null>(
      null,
    ),
    [message, setMessage] = useState(""),
    dirty = useRef(false);
  function home(u: Row) {
    return u.role === "alumno"
      ? "profile/" + u.id
      : u.role === "tutor"
        ? "students"
        : u.role === "admin"
          ? "account"
          : "dashboard";
  }
  useEffect(() => {
    api("/auth/me")
      .then((u) => {
        setUser(u);
        setView(location.hash.slice(1) || home(u));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const h = () => {
      if (!dirty.current) setView(location.hash.slice(1) || "dashboard");
    };
    addEventListener("hashchange", h);
    return () => removeEventListener("hashchange", h);
  }, []);
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [message]);
  function go(next: string) {
    if (
      dirty.current &&
      !confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")
    )
      return;
    dirty.current = false;
    setView(next);
    location.hash = next;
    setMobile(false);
    document.querySelector<HTMLElement>("main")?.focus();
    scrollTo(0, 0);
  }
  const close = () => setModal(null),
    open = (title: string, body: ReactNode) => setModal({ title, body }),
    refresh = () => setRev((n) => n + 1);
  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      refresh();
    } catch (e) {
      open(
        "No se pudo completar la acción",
        <ErrorBox message={(e as Error).message} />,
      );
    }
  }
  function guide() {
    const key = !user
      ? "login"
      : view.startsWith("profile/")
        ? "profile"
        : view;
    open(
      "Guía de la pantalla",
      <div className="stack">
        {(help[key] || help.account).map((text, i) => (
          <p key={i}>{text}</p>
        ))}
        <button className="btn emerald" onClick={close}>
          Entendido
        </button>
      </div>,
    );
  }
  async function login(f: FormData) {
    const r = await api("/auth/login", "POST", {
      username: value(f, "custom_username").trim() || value(f, "username"),
      password: DEMO ? "demo" : value(f, "password"),
    });
    sessionStorage.setItem("edutrack_csrf", r.csrf);
    setUser(r.user);
    go(home(r.user));
  }
  async function restart() {
    if (
      !confirm(
        "¿Reiniciar tus pruebas? Se recuperarán los ejemplos simulados de este navegador.",
      )
    )
      return;
    const { resetDemo } = await import("./demo");
    resetDemo();
    location.hash = "";
    location.reload();
  }
  async function logout() {
    try {
      await api("/auth/logout", "POST");
    } catch {}
    sessionStorage.removeItem("edutrack_csrf");
    setUser(null);
    location.hash = "";
    setView("dashboard");
  }
  if (!ready) return <Loading />;
  if (!user)
    return (
      <>
        <div className="login-screen">
          <section className="login-card">
            <GraduationCap size={55} />
            <h1>EduTrack</h1>
            <p className="muted">Aprender, compartir y crecer juntos.</p>
            <div className="callout small mt">
              {DEMO
                ? "DEMOSTRACIÓN · Datos ficticios en este navegador. Seleccionar un rol no autentica una identidad."
                : "PILOTO LOCAL · Inicio de sesión autenticado. Solo datos sintéticos."}
            </div>
            <Form
              label={DEMO ? "Entrar a la demostración" : "Iniciar sesión"}
              submit={login}
            >
              {DEMO ? (
                <>
                  <Field label="Elegí un perfil de ejemplo">
                    <select name="username">
                      {[
                        "preceptor",
                        "directivo",
                        "docente",
                        "alumno",
                        "tutor",
                        "orientacion",
                        "admin",
                      ].map((r) => (
                        <option key={r} value={r + "1"}>
                          {roles[r]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <details className="mt small">
                    <summary>¿Creaste otra cuenta de ejemplo?</summary>
                    <Field label="Usuario ficticio creado en esta demo">
                      <input
                        name="custom_username"
                        placeholder="Por ejemplo: docente_demo"
                        autoComplete="off"
                      />
                    </Field>
                  </details>
                </>
              ) : (
                <>
                  <Field label="Usuario">
                    <input
                      name="username"
                      required
                      autoComplete="username"
                      placeholder="Por ejemplo: preceptor1"
                    />
                  </Field>
                  <Field label="Contraseña">
                    <input
                      type="password"
                      name="password"
                      required
                      autoComplete="current-password"
                    />
                  </Field>
                </>
              )}
            </Form>
            <p className="small muted center mt">
              Elegí cualquier perfil: no necesitás una contraseña.
            </p>
          </section>
          <div className="demo-tools">
            <a className="btn emerald" href="./equipo/">Conocé al equipo ↗</a>
            <button className="btn secondary" onClick={restart}>
              Reiniciar demo
            </button>
            <a
              className="btn secondary"
              href="https://edutrack-test.onrender.com/Edutrack/"
            >
              Acceso del equipo · documentos privados
            </a>
          </div>
          <p className="login-footer">
            Cada trayectoria cuenta. Aprendemos y acompañamos juntos.
          </p>
        </div>
        <button
          className="help"
          aria-label="Ayuda de la pantalla"
          onClick={guide}
        >
          ?
        </button>
        {modal && (
          <Modal title={modal.title} close={close}>
            {modal.body}
          </Modal>
        )}
      </>
    );
  const visible = menu.filter((m) => m.roles.includes(user.role)),
    allowed = view.startsWith("profile/") || visible.some((m) => m.id === view);
  let screen: ReactNode;
  if (!allowed)
    screen = (
      <div className="callout warning">
        Pantalla no habilitada para tu rol.
        <button className="link" onClick={() => go(home(user))}>
          Volver al inicio
        </button>
      </div>
    );
  else if (view.startsWith("profile/"))
    screen = <Profile id={Number(view.split("/")[1])} />;
  else
    screen = (
      {
        dashboard: <Dashboard />,
        documents: <Documents />,
        students: <Students />,
        attendance: <Attendance />,
        reports: <Reports />,
        corrections: <Corrections />,
        interventions: <Interventions />,
        messages: <Messages />,
        feedback: <Feedback />,
        evaluation: <Evaluation />,
        resources: <Resources />,
        misconduct: <Misconduct />,
        sociology: <Sociology />,
        notices: <Notices />,
        account: <Account />,
      } as Record<string, ReactNode>
    )[view];
  const title = view.startsWith("profile/")
    ? "Perfil académico"
    : menu.find((m) => m.id === view)?.label || "EduTrack";
  return (
    <Context.Provider
      value={{
        user,
        rev,
        dirty,
        go,
        open,
        close,
        refresh,
        act,
        toast: setMessage,
      }}
    >
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.querySelector<HTMLElement>("main")?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <div className="shell">
        {mobile && (
          <button
            className="shade"
            aria-label="Cerrar menú"
            onClick={() => setMobile(false)}
          />
        )}
        <aside
          className={"sidebar " + (mobile ? "open" : "")}
          aria-label="Navegación principal"
          id="navigation"
        >
          <div className="brand">
            <GraduationCap size={38} />
            <div>
              <h1>EduTrack</h1>
              <p>{roles[user.role]}</p>
            </div>
          </div>
          <div className="sidebar-user">
            <div className="avatar">
              {user.name
                .split(" ")
                .slice(0, 2)
                .map((s: string) => s[0])
                .join("")}
            </div>
            <div>
              <strong>{user.name.replace(" · demo", "")}</strong>
              <button className="logout" onClick={logout}>
                <LogOut size={13} />
                {DEMO ? "Cambiar identidad" : "Cerrar sesión"}
              </button>
            </div>
          </div>
          <nav>
            {visible.map((m) => (
              <button
                key={m.id}
                className={view === m.id ? "active" : ""}
                aria-current={view === m.id ? "page" : undefined}
                onClick={() => go(m.id)}
              >
                <m.icon size={18} />
                {m.id === "students" && user.role === "docente"
                  ? "Mis cursos"
                  : m.id === "students" && user.role === "tutor"
                    ? "Mis hijos vinculados"
                    : m.id === "feedback" && user.role === "docente"
                      ? "Mi desempeño docente"
                      : m.label}
              </button>
            ))}
          </nav>
          <p className="sidebar-foot">Demo abierta · Datos simulados</p>
        </aside>
        <div className="main-area">
          <header className="topbar">
            <div className="row">
              <button
                className="icon-button menu-toggle"
                aria-label="Abrir menú"
                aria-controls="navigation"
                aria-expanded={mobile}
                onClick={() => setMobile(!mobile)}
              >
                <Menu size={22} />
              </button>
              <div>
                <h1>{title}</h1>
                <p className="small muted">
                  Colegio Nacional Bartolomé Mitre · Acompañar para avanzar
                </p>
              </div>
            </div>
            {!DEMO &&
              ["alumno", "tutor", "docente", "preceptor"].includes(
                user.role,
              ) && (
                <button
                  className="btn secondary global-error"
                  onClick={() => open("Reportar error", <CorrectionWizard />)}
                >
                  <Bug size={16} />
                  Reportar error
                </button>
              )}
          </header>
          <div className="synthetic-banner">
            <button className="demo-reset" onClick={restart}>
              Reiniciar demo
            </button>
            <ShieldCheck size={16} />
            <span>
              {DEMO
                ? "DEMOSTRACIÓN PÚBLICA · Colegio Nacional Bartolomé Mitre · Datos de prueba en este navegador."
                : "DATOS SINTÉTICOS · Piloto local autenticado. No ingresar datos de alumnos reales."}
            </span>
          </div>
          <main id="main" tabIndex={-1}>
            {screen}
          </main>
        </div>
      </div>
      <button
        className="help"
        aria-label="Ayuda de la pantalla"
        onClick={guide}
      >
        ?
      </button>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {modal && (
        <Modal title={modal.title} close={close}>
          {modal.body}
        </Modal>
      )}
    </Context.Provider>
  );
}
