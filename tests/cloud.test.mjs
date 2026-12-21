import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { cloudStatus, cloudAuth, cloudRead, cloudWrite } from "../src/lib/cloud-backup.server.ts";
import { validBackup } from "../src/lib/cloud-backup-validation.ts";
import { empty, createSession, parseBackup, submit } from "../src/lib/study.ts";
import { vocabulary } from "../src/lib/bank.ts";

const [word] = vocabulary;
const session = createSession("商务词汇", [word], "practice", 0, true);
const state = {
  ...empty,
  favorites: [word.id],
  knownWords: [word.id],
  sessions: [submit({ ...session, answers: { [word.id]: "A" }, checked: { [word.id]: Date.now() } })],
};

test("Local imports validate question IDs and reject inconsistent backups", () => {
  assert.equal(validBackup(state), true);
  const saved = JSON.parse(JSON.stringify(state));
  assert.deepEqual(parseBackup(saved), saved);
  assert.throws(() => parseBackup({ ...state, favorites: ["missing"] }));
  assert.throws(() => parseBackup({ ...state, sessions: [session, session] }));
  assert.equal(validBackup({ ...state, sessions: [{ ...session, index: 1 }] }), false);
  assert.equal(validBackup({ ...state, sessions: [{ ...session, checked: { [word.id]: 1234 } }] }), false);
  assert.equal(validBackup({ ...state, settings: { ...state.settings, fontSize: 29 } }), false);
});

test("D1 API handles local mode, accounts, backup revisions and session expiry offline", async (t) => {
  const env = ["ACCOUNT_ID", "D1_DATABASE_ID", "D1_API_TOKEN"].map((k) => "TOEIC_CLOUDFLARE_" + k);
  const previous = new Map(env.map((k) => [k, process.env[k]]));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  db.exec(readFileSync(new URL("../migrations/0001-cloud-backup.sql", import.meta.url), "utf8"));
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/test/d1/database/test/query");
    assert.equal(options.headers.Authorization, "Bearer test");
    const { sql, params } = JSON.parse(options.body);
    const results = db.prepare(sql).all(...params);
    return Response.json({ success: true, result: [{ success: true, results }] });
  });
  let cookie = "";
  const origin = "https://toeic.test";
  function req(body, headers = {}, query = "") {
    return new Request(origin + "/api/cloud-backup" + query, {
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: { origin, cookie, "Content-Type": "application/json", ...headers },
    });
  }
  for (const key of env) delete process.env[key];
  assert.deepEqual(await (await cloudStatus(req())).json(), { configured: false, user: null, backup: null });
  for (const key of env) process.env[key] = "test";
  const username = "tester_1",
    password = "local-test-password";
  const registration = { action: "register", username, password, confirmPassword: password };
  assert.equal((await cloudAuth(req(registration, { origin: "https://different.test" }))).status, 403);
  assert.equal((await cloudAuth(req({ ...registration, confirmPassword: "" }))).status, 400);
  const login = await cloudAuth(req(registration));
  assert.equal(login.status, 200);
  const header = login.headers.get("set-cookie");
  assert.match(header, /toeic-cloud-session=/);
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  cookie = header.split(";")[0];
  assert.equal((await (await cloudStatus(req())).json()).user.username, username);
  const payload = { expectedUsername: username, expectedRevision: null, data: state };
  const write = await cloudWrite(req(payload));
  assert.equal(write.status, 200);
  const {
    backup: { revision },
  } = await write.json();
  assert.equal((await cloudWrite(req(payload))).status, 409);
  assert.equal((await cloudWrite(req({ ...payload, data: { version: 2 } }))).status, 422);
  assert.equal((await cloudRead(req(undefined, {}, "?account=another"))).status, 409);
  const read = await (await cloudRead(req(undefined, {}, "?account=" + username))).json();
  assert.deepEqual(read.data, JSON.parse(JSON.stringify(state)));
  assert.equal((await cloudWrite(req({ ...payload, expectedRevision: revision }))).status, 200);
  assert.equal((await cloudWrite(req({ ...payload, expectedRevision: revision }))).status, 409);
  assert.equal((await cloudAuth(req({ action: "logout" }))).status, 200);
  assert.equal((await cloudRead(req(undefined, {}, "?account=" + username))).status, 401);
  const secondLogin = await cloudAuth(req({ action: "login", username, password }));
  assert.equal(secondLogin.status, 200);
  cookie = secondLogin.headers.get("set-cookie").split(";")[0];
  db.exec("UPDATE toeic_cloud_sessions SET expires_at = 0");
  assert.equal((await cloudRead(req(undefined, {}, "?account=" + username))).status, 401);
});
