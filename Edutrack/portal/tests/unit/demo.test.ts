import { beforeEach, expect, test, vi } from "vitest";
function storage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  };
}
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
});
async function account(name = "preceptor1") {
  const { demoRequest: r } = await import("../../src/demo");
  await r("/auth/login", "POST", { username: name });
  return r;
}
test("seed course calculations derive from records", async () => {
  const r = await account();
  const summaries = await r("/attendance/summary");
  for (const [name, percentage] of [["6° A", 90], ["6° B", 95], ["6° F", 85]]) {
    const summary = summaries.find((c: any) => c.name === name);
    expect(summary.percentage).toBe(percentage);
    expect(summary.present * 100).toBe(summary.eligible * Number(percentage));
  }
});
test("teacher masks show assigned courses and aggregate only", async () => {
  const r = await account("docente1");
  expect((await r("/courses")).map((c: any) => c.name)).toEqual([
    "6° A", "6° B", "6° C", "6° D", "6° E", "6° F",
  ]);
  await expect(r("/attendance/1")).rejects.toMatchObject({ status: 403 });
  await expect(r("/attendance/5")).rejects.toMatchObject({ status: 404 });
});
test("atomic roster persists across module reload and key reuse is constrained", async () => {
  let r = await account();
  const roster = await r("/attendance/1");
  const body = {
    version: roster.version,
    records: roster.rows.map((x: any) => ({
      student_id: x.student_id,
      status: "presente",
    })),
  };
  await expect(
    r(
      "/attendance/1",
      "PUT",
      { ...body, records: body.records.slice(1) },
      "bad",
    ),
  ).rejects.toMatchObject({ status: 422 });
  await r("/attendance/1", "PUT", body, "save");
  await r("/attendance/1", "PUT", body, "save");
  await expect(
    r("/attendance/1", "PUT", { ...body, version: roster.version + 1 }, "save"),
  ).rejects.toMatchObject({ status: 409 });
  vi.resetModules();
  r = await account();
  expect((await r("/attendance/1")).version).toBe(roster.version + 1);
  expect((await r(`/attendance/summary?course_id=1&start=${roster.day}&end=${roster.day}`))[0].percentage).toBe(100);
});
test("selected score persists with one response per eligibility", async () => {
  const r = await account("alumno1");
  const e = (await r("/evaluations/eligibility")).find((x: any) => !x.used);
  const receipt = await r("/evaluations", "POST", {
    eligibility_id: e.id,
    score: 2,
    comment: "Más ejemplos",
  });
  expect(receipt.receipt).toBeTruthy();
  await expect(
    r("/evaluations", "POST", { eligibility_id: e.id, score: 5 }),
  ).rejects.toMatchObject({ status: 409 });
  const snapshot = JSON.parse(localStorage.getItem("edutrack-showcase-v2")!);
  expect(snapshot.teacher_evaluations.at(-1).score).toBe(2);
  expect(snapshot.teacher_evaluations.at(-1).student_id).toBeUndefined();
});
test("student cannot inspect another profile and small cohorts remain suppressed", async () => {
  let r = await account("alumno1");
  await expect(r("/students/14")).rejects.toMatchObject({ status: 404 });
  r = await account("directivo1");
  const groups = (await r("/feedback")).groups;
  expect(
    groups
      .filter((g: any) => g.course === "6° F" && g.teacher_id === 105)
      .every((g: any) => g.suppressed && g.score === null && g.sample === null),
  ).toBe(true);
});

test("correction requires direction approval and preserves history across roles", async () => {
  let r = await account("alumno1");
  const grade = (await r("/students/13")).grades[0];
  const proposal = grade.value === 10 ? 9 : grade.value + 1;
  const request = await r("/corrections", "POST", {
    record_type: "grade",
    record_id: grade.id,
    proposal: { value: proposal },
    reason: "Verificación del ejemplo",
  });
  const reviewPath = `/corrections/${request.id}/review`;
  await expect(
    r(reviewPath, "POST", {
      version: 1,
      approve: true,
      reason: "Verificación del ejemplo",
    }),
  ).rejects.toMatchObject({ status: 403 });
  r = await account("directivo1");
  await r(reviewPath, "POST", {
    version: 1,
    approve: true,
    reason: "Verificación del ejemplo",
  });
  await expect(
    r(reviewPath, "POST", {
      version: 1,
      approve: true,
      reason: "Verificación del ejemplo",
    }),
  ).rejects.toMatchObject({ status: 409 });
  r = await account("alumno1");
  expect(
    (await r("/students/13")).grades.find((g: any) => g.id === grade.id).value,
  ).toBe(proposal);
  const history = await r(`/records/grade/${grade.id}/history`);
  expect(history.at(-1).before.value).toBe(grade.value);
  expect(history.at(-1).after.value).toBe(proposal);
});

test("teacher creates assessment and work, validates grades, and tracks submission", async () => {
  const r = await account("docente1");
  const assessment = await r("/assessments", "POST", {
    course_id: 1,
    subject_id: 1,
    title: "Práctica simulada",
    day: "2026-09-29",
  });
  await expect(
    r("/grades", "POST", {
      student_id: 13,
      assessment_id: assessment.id,
      value: 11,
    }),
  ).rejects.toMatchObject({ status: 422 });
  const g = await r("/grades", "POST", {
    student_id: 13,
    assessment_id: assessment.id,
    value: 9,
  });
  await expect(r("/grades", "PATCH", {})).rejects.toBeTruthy();
  await r(`/grades/${g.id}`, "PATCH", {
    version: 1,
    value: 8,
    reason: "Revisada con el original simulado",
  });
  await expect(
    r(`/grades/${g.id}`, "PATCH", {
      version: 1,
      value: 7,
      reason: "Versión anterior de prueba",
    }),
  ).rejects.toMatchObject({ status: 409 });
  const work = await r("/assignments", "POST", {
    course_id: 1,
    subject_id: 1,
    title: "TP de prueba",
    due: "2026-09-30",
  });
  const p = await r("/students/13");
  const item = p.work.find((w: any) => w.assignment_id === work.id);
  await r(`/submissions/${item.id}`, "PATCH", {
    version: item.version,
    status: "presentado",
  });
  expect(
    (await r("/students/13")).work.find((w: any) => w.id === item.id).status,
  ).toBe("presentado");
});

test("messages remain simulated, reach only recipients, and deduplicate retries", async () => {
  let r = await account();
  const body = {
    recipient_ids: [7],
    title: "Encuentro de ejemplo",
    body: "Podemos revisar juntos este ejemplo simulado.",
  };
  const result = await r("/messages", "POST", body, "message-one");
  expect(result.external_sent).toBe(false);
  await r("/messages", "POST", body, "message-one");
  r = await account("tutor1");
  const messages = await r("/messages");
  expect(messages.filter((m: any) => m.title === body.title)).toHaveLength(1);
  await r(`/messages/${result.created[0].id}/read`, "POST", {});
  expect((await r("/messages")).find((m: any) => m.id === result.created[0].id).read).toBe(true);
  r = await account("alumno1");
  expect((await r("/messages")).some((m: any) => m.title === body.title)).toBe(
    false,
  );
});

test("support has a complete lifecycle and rejects changes after completion", async () => {
  const r = await account();
  const support = await r("/interventions", "POST", {
    student_id: 13, assigned_id: 1, action: "reunion", recipient_ids: [],
    reason: "Proponer un espacio de apoyo en la prueba.",
  });
  const path = `/interventions/${support.id}`;
  await r(path, "PATCH", {
    version: 1,
    status: "aprobada",
    follow_up: "Apoyo simulado acordado",
  });
  await r(path, "PATCH", {
    version: 2,
    status: "programada",
    scheduled_at: "2026-09-30T10:00",
    follow_up: "Encuentro de ejemplo programado",
  });
  await r(path, "PATCH", {
    version: 3,
    status: "completada",
    follow_up: "Se realizó el encuentro de prueba",
  });
  const item = (await r("/interventions")).find((i: any) => i.id === support.id);
  expect(item.events).toHaveLength(4);
  await expect(
    r(path, "PATCH", {
      version: 4,
      status: "aprobada",
      follow_up: "No debe reabrirse al terminar",
    }),
  ).rejects.toMatchObject({ status: 409 });
});

test("new demo account never stores a password and activates after assignment", async () => {
  let r = await account("admin1");
  const u = await r("/accounts", "POST", {
    username: "docente_demo",
    name: "Docente de prueba",
    role: "docente",
    password: "must-not-be-stored",
  });
  expect(u.active).toBe(false);
  expect(localStorage.getItem("edutrack-showcase-v2")).not.toContain(
    "must-not-be-stored",
  );
  r = await account("directivo1");
  await r(`/accounts/${u.id}/assignments`, "POST", {
    course_id: 1,
    subject_id: 1,
    term_id: 1,
    reason: "Asignación de prueba para este curso",
  });
  r = await account("docente_demo");
  expect((await r("/courses")).map((c: any) => c.id)).toContain(1);
  await expect(r("/accounts")).rejects.toMatchObject({ status: 403 });
});

test("synthetic document needs two checked rows and adds grades once", async () => {
  const r = await account("docente1"),
    before = (await r("/students/13")).grades.length;
  const rows = [
    { student_key: "DEMO-013", raw_value: "8", checked: false },
    { student_key: "DEMO-014", raw_value: "7", checked: true },
  ];
  await expect(
    r("/demo-document", "PUT", { version: 1, rows, approve: true }),
  ).rejects.toMatchObject({ status: 422 });
  expect((await r("/students/13")).grades).toHaveLength(before);
  rows[0].checked = true;
  const doc = await r("/demo-document", "PUT", {
    version: 1,
    rows,
    approve: true,
  });
  expect(doc.status).toBe("approved");
  expect((await r("/students/13")).grades).toHaveLength(before + 1);
  await expect(
    r("/demo-document", "PUT", { version: 2, rows, approve: true }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await r("/students/13")).grades).toHaveLength(before + 1);
});

test("feedback response appears only after direction moderation", async () => {
  let r = await account("docente1");
  const response = await r("/feedback/responses", "POST", {
    course_id: 1,
    term_id: 1,
    text: "Vamos a practicar con más ejemplos en clase.",
  });
  r = await account("directivo1");
  expect(
    (await r("/feedback/moderation")).responses.map((x: any) => x.id),
  ).toContain(response.id);
  await r(`/feedback/moderation/responses/${response.id}`, "POST", {
    approve: true,
    screened_text: response.text,
  });
  expect(
    (await r("/feedback/moderation")).responses.map((x: any) => x.id),
  ).not.toContain(response.id);
});

test("reset restores the demo without removing unrelated browser data", async () => {
  const r = await account("docente1");
  localStorage.setItem("unrelated", "keep");
  await r("/notes", "POST", {
    course_id: 1,
    student_id: 13,
    text: "Nota de prueba nueva",
    visibility: "familia",
  });
  const { resetDemo } = await import("../../src/demo");
  resetDemo();
  expect(localStorage.getItem("unrelated")).toBe("keep");
  expect(sessionStorage.getItem("edutrack_demo_user")).toBeNull();
  await account("docente1");
  expect(
    (await r("/students/13")).notes.some(
      (n: any) => n.text === "Nota de prueba nueva",
    ),
  ).toBe(false);
});
