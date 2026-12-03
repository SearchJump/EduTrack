import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const evidence = "../../docs/edutrack/evidence";
async function ready(p: Page) {
  await expect(
    p.getByText("Cargando información…", { exact: true }),
  ).toHaveCount(0);
  await expect(p.locator("[role=alert]")).toHaveCount(0);
}
async function login(p: Page, role: string) {
  await p.goto("./");
  await p.getByLabel("Usuario", { exact: true }).fill(role + "1");
  await p
    .getByLabel("Contraseña", { exact: true })
    .fill(process.env.SEED_PASSWORD || "SyntheticTest!2026");
  await p.getByRole("button", { name: "Iniciar sesión", exact: true }).click();
  await expect(p.locator(".sidebar")).toBeVisible();
  await ready(p);
}
async function nav(p: Page, label: string) {
  if (
    await p.getByRole("button", { name: "Abrir menú", exact: true }).isVisible()
  )
    await p.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await p
    .locator("nav")
    .getByRole("button", { name: label, exact: true })
    .click();
  await ready(p);
}
async function axe(p: Page) {
  const r = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    r.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
}
async function help(p: Page) {
  const b = p.getByRole("button", { name: "Ayuda de la pantalla" });
  await b.click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await axe(p);
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(b).toBeFocused();
}
test("login accessibility and keyboard dialog", async ({ page }) => {
  await page.goto("./");
  await expect(
    page.getByRole("button", { name: "Iniciar sesión" }),
  ).toBeVisible();
  await axe(page);
  await help(page);
});
for (const role of [
  "preceptor",
  "directivo",
  "docente",
  "alumno",
  "tutor",
  "orientacion",
  "admin",
])
  test(`${role}: every permitted page and contextual help`, async ({
    page,
  }) => {
    test.setTimeout(150000);
    await login(page, role);
    await axe(page);
    const labels = await page.locator("nav button").allTextContents();
    for (const label of labels) {
      await nav(page, label);
      await help(page);
      await axe(page);
    }
  });
test("roster save persists; course A changes independently; reports download", async ({
  page,
}) => {
  await login(page, "preceptor");
  for (const n of ["90%", "95%", "85%"])
    await expect(page.getByText(n, { exact: true })).toBeVisible();
  await nav(page, "Tomar asistencia");
  await expect(
    page.getByRole("heading", { name: "Lista de 6to A" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Marcar todos presentes" }).click();
  await page.getByRole("button", { name: "Confirmar selección" }).click();
  await page
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: "Ausente", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Guardar asistencia", exact: true })
    .click();
  await expect(
    page.getByText("Asistencia guardada en la base de datos."),
  ).toBeVisible();
  await page.reload();
  await expect(
    page
      .locator("tbody tr")
      .first()
      .getByRole("button", { name: "Ausente", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await nav(page, "Alertas tempranas");
  await expect(page.getByText("91,7%", { exact: true })).toBeVisible();
  await expect(page.getByText("95%", { exact: true })).toBeVisible();
  await nav(page, "Informes de asistencia");
  await page
    .getByRole("combobox", { name: "Curso", exact: true })
    .selectOption({ label: "6to A" });
  await expect(page.getByText("95%", { exact: true })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  expect((await download).suggestedFilename()).toBe("asistencia-sintetica.csv");
});
test("student selects score two and reload blocks repeat", async ({ page }) => {
  await login(page, "alumno");
  await nav(page, "Evaluar docentes");
  await page.getByLabel("Docente y curso").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Puntuación 2", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Puntuación 2", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByLabel("Comentario constructivo (opcional)")
    .fill("Ayuda explicar con ejemplos antes de practicar.");
  await page
    .getByRole("button", { name: "Enviar evaluación", exact: true })
    .click();
  await expect(
    page.getByText("Evaluación registrada", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText(
      "Ya respondiste todas las evaluaciones habilitadas para este período.",
    ),
  ).toBeVisible();
});
for (const [role, count] of [
  ["preceptor", 4],
  ["directivo", 3],
  ["orientacion", 3],
] as const)
  test(`${role}: scoped intervention options and save`, async ({ page }) => {
    await login(page, role);
    await nav(page, "Intervenciones");
    await page.getByRole("button", { name: "Proponer acción" }).click();
    await expect(
      page.getByLabel("Acción propuesta").locator("option"),
    ).toHaveCount(count);
    await page
      .getByLabel("Alumno con factores activos")
      .selectOption({ index: 1 });
    await expect(page.getByLabel("Responsable asignado")).toBeVisible();
    await page.getByLabel("Responsable asignado").selectOption({ index: 1 });
    await page
      .getByLabel("Motivo y apoyo propuesto")
      .fill("Coordinar apoyos de estudio con la familia ficticia.");
    await page.getByRole("button", { name: "Registrar propuesta" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page
        .getByText("Coordinar apoyos de estudio con la familia ficticia.")
        .first(),
    ).toBeVisible();
  });
test("responsive evidence, grouped students and permitted history", async ({
  page,
}) => {
  await mkdir(evidence, { recursive: true });
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.context().clearCookies();
    await page.goto("./");
    await expect(
      page.getByRole("button", { name: "Iniciar sesión", exact: true }),
    ).toBeVisible();
    {
      await page.screenshot({
        path: `${evidence}/pilot-login-${width}.png`,
        fullPage: false,
      });
      await login(page, "preceptor");
    }
    await nav(page, "Alertas tempranas");
    await expect(page.getByText("95%", { exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await axe(page);
    await page.screenshot({
      path: `${evidence}/pilot-dashboard-${width}.png`,
      fullPage: false,
    });
    await nav(page, "Alumnos (Ver todo)");
    await expect(page.getByText(/Sofía Gómez/).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await axe(page);
    await page.screenshot({
      path: `${evidence}/pilot-students-${width}.png`,
      fullPage: false,
    });
    await nav(page, "Tomar asistencia");
    await expect(
      page.getByRole("heading", { name: "Lista de 6to A", exact: true }),
    ).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(20);
    await page.evaluate(() => document.fonts.ready);
    if (width >= 640) {
      const saveBox = await page
        .getByRole("button", { name: "Guardar asistencia", exact: true })
        .boundingBox();
      const helpBox = await page
        .getByRole("button", { name: "Ayuda de la pantalla" })
        .boundingBox();
      expect(saveBox!.x + saveBox!.width).toBeLessThan(helpBox!.x);
    }
    await page.screenshot({
      path: `${evidence}/pilot-attendance-${width}.png`,
      fullPage: false,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await axe(page);
  }
});

test("teacher literal text and old-note correction reach director review", async ({
  page,
}) => {
  await login(page, "docente");
  await page.goto("./#profile/13");
  await ready(page);
  await page
    .getByRole("button", { name: "Nueva nota docente", exact: true })
    .click();
  const literal =
    '<img src=x onerror="window.edutrackInjected=true"> Nota de prueba literal';
  await page
    .getByRole("dialog")
    .getByLabel("Texto", { exact: true })
    .fill(literal);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Guardar", exact: true })
    .click();
  await expect(page.getByText(literal, { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => (window as any).edutrackInjected),
  ).toBeUndefined();
  await page.goto("./#profile/14");
  const old = page
    .locator(".note")
    .filter({ hasText: "Plazo vencido" })
    .first();
  await old.getByRole("button", { name: "Solicitar corrección" }).click();
  const corrected = "Nota antigua corregida mediante revisión institucional.";
  await page.getByLabel("Valor propuesto").fill(corrected);
  await page
    .getByLabel("Motivo y evidencia de la corrección")
    .fill("Prueba sintética: rectificar la transcripción original verificada.");
  const submitted = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/corrections") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Enviar solicitud", exact: true })
    .click();
  const result = await submitted;
  expect(result.status(), await result.text()).toBe(201);
  await expect(
    page.getByText("Solicitud enviada al revisor asignado."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Iniciar sesión", exact: true }),
  ).toBeVisible();
  await login(page, "directivo");
  await nav(page, "Solicitudes de corrección");
  await page
    .getByRole("button", { name: "Revisar solicitud", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Fundamento de la decisión")
    .fill("Verificada la evidencia sintética; corresponde rectificación.");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Guardar", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("./#profile/14");
  await expect(page.getByText(corrected, { exact: true })).toBeVisible();
});

test("staff message is accepted by the real local SMTP worker and Mailpit", async ({
  page,
}) => {
  test.skip(
    !process.env.MAILPIT_API,
    "Mailpit is required for SMTP acceptance evidence",
  );
  await login(page, "preceptor");
  await nav(page, "Comunicaciones");
  await page
    .getByRole("button", { name: "Nueva comunicación", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /tutor/ }).first().check();
  await dialog.getByLabel("Asunto").fill("Mensaje E2E sintético");
  await dialog
    .getByLabel("Mensaje", { exact: true })
    .fill("Seguimiento ficticio de estudio y asistencia.");
  await dialog
    .getByRole("checkbox", { name: "Entregar también a Mailpit local" })
    .check();
  await dialog.getByRole("button", { name: "Guardar y poner en cola" }).click();
  await expect(dialog).toHaveCount(0);
  // Exercise the actual worker once after enqueue. PGlite multiplexes one database
  // connection; background polling would not represent native PostgreSQL concurrency.
  execFileSync(
    process.env.EDUTRACK_TEST_PYTHON || resolve("../backend/.venv/bin/python"),
    ["-c", "from app.worker import deliver_batch; deliver_batch()"],
    { cwd: resolve("../backend"), env: process.env, timeout: 20000 },
  );
  await page.reload();
  await expect(
    page
      .locator("section")
      .filter({
        has: page.getByRole("heading", {
          name: "Mensaje E2E sintético",
          exact: true,
        }),
      })
      .getByText("Correo: aceptado", { exact: true }),
  ).toBeVisible();
  const response = await page.request.get(
    process.env.MAILPIT_API + "/api/v1/messages",
  );
  expect(response.ok()).toBe(true);
  expect(
    (await response.json()).messages.some(
      (m: any) => m.Subject === "Mensaje E2E sintético",
    ),
  ).toBe(true);
});
