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
  expect(
    (await r("/attendance/summary")).map((c: any) => c.percentage),
  ).toEqual([90, 95, 85]);
});
test("teacher masks show assigned courses and aggregate only", async () => {
  const r = await account("docente1");
  expect((await r("/courses")).map((c: any) => c.name)).toEqual([
    "6to A",
    "6to B",
  ]);
  await expect(r("/attendance/1")).rejects.toMatchObject({ status: 403 });
  await expect(r("/attendance/3")).rejects.toMatchObject({ status: 404 });
});
test("atomic roster persists across module reload and key reuse is constrained", async () => {
  let r = await account();
  const roster = await r("/attendance/1");
  const body = {
    version: 0,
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
    r("/attendance/1", "PUT", { ...body, version: 1 }, "save"),
  ).rejects.toMatchObject({ status: 409 });
  vi.resetModules();
  r = await account();
  expect((await r("/attendance/1")).version).toBe(1);
  expect(
    (await r("/attendance/summary")).map((c: any) => c.percentage),
  ).toEqual([93.3, 95, 85]);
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
  const snapshot = JSON.parse(localStorage.getItem("edutrack-showcase-v1")!);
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
      .filter((g: any) => g.course === "6to F")
      .every((g: any) => g.suppressed && g.score === null && g.sample === null),
  ).toBe(true);
});
