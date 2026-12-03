export type Row = Record<string, any>;
export const DEMO = true; // This package is public simulation only; the private app is separate.
export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  method = "GET",
  data?: unknown,
  key?: string,
): Promise<T> {
  if (DEMO)
    return (await import("./demo")).demoRequest(path, method, data, key);
  let r: Response;
  try {
    r = await fetch("/api" + path, {
      method,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": sessionStorage.getItem("edutrack_csrf") || "",
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
  } catch {
    throw new ApiError(
      "No hay conexión. Los cambios no se guardaron. Reintente.",
    );
  }
  const body = await r
    .json()
    .catch(() => ({ detail: "Respuesta del servidor no válida." }));
  if (!r.ok)
    throw new ApiError(
      typeof body.detail === "string"
        ? body.detail
        : body.detail
            ?.map((e: Row) => `${e.loc?.slice(1).join(".")}: ${e.msg}`)
            .join("; ") || "No se pudo completar la acción.",
      r.status,
    );
  return body;
}
export async function download(path: string, name: string) {
  const blob = DEMO
    ? await (async () => {
        const data = await api(path);
        if (name.endsWith(".csv")) {
          const fields = [
            "data_origin",
            "name",
            "percentage",
            "present",
            "eligible",
            "from",
            "to",
          ];
          const escape = (value: unknown) =>
            `"${String(/^[=+@\-]/.test(String(value ?? "").trimStart()) ? "\'" + value : (value ?? "")).replaceAll('"', '""')}"`;
          return new Blob(
            [
              "\ufeff" +
                [
                  fields.join(","),
                  ...data.map((r: Row) =>
                    fields
                      .map((k) =>
                        escape(k === "data_origin" ? "SIMULADO" : r[k]),
                      )
                      .join(","),
                  ),
                ].join("\r\n"),
            ],
            { type: "text/csv;charset=utf-8" },
          );
        }
        return new Blob([JSON.stringify(data, null, 2)], {
          type: "application/json",
        });
      })()
    : await (async () => {
        const r = await fetch("/api" + path, { credentials: "same-origin" });
        if (!r.ok)
          throw new Error("No se pudo exportar. Compruebe sus permisos.");
        return r.blob();
      })();
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
