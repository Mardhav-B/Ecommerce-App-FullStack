import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

process.env.ACCESS_SECRET = "test-access-secret";
process.env.REFRESH_SECRET = "test-refresh-secret";

const inject = (modulePath: string, exports: any) => {
  const resolved = require.resolve(modulePath);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports,
  } as any;
};

const stubCalls = { create: 0, update: 0, remove: 0 };

inject("../config/prisma", {
  __esModule: true,
  default: {
    user: {
      findUnique: ({ where }: any) =>
        Promise.resolve(where.id === "ghost" ? null : { id: "user-1", name: "U", email: "u@x.com" }),
    },
  },
});
inject("../services/product.service", {
  getProducts: () => Promise.resolve({ products: [] }),
  getProductById: () => Promise.resolve({ id: "p1" }),
  createProduct: () => {
    stubCalls.create++;
    return Promise.resolve({ id: "p1" });
  },
  updateProduct: () => {
    stubCalls.update++;
    return Promise.resolve({ id: "p1" });
  },
  deleteProduct: () => {
    stubCalls.remove++;
    return Promise.resolve({ id: "p1" });
  },
});

const express = require("express") as typeof import("express");
const router = (require("./product.routes") as typeof import("./product.routes")).default;
const { generateAccessToken } = require("../utils/token") as typeof import("../utils/token");

const runCase = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    process.exitCode = 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
};

const run = async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/products", router);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/products`;

  const call = (method: string, path: string, token?: string) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ name: "x" }),
    });

  try {
    for (const [method, path, key] of [
      ["POST", "/", "create"],
      ["PUT", "/p1", "update"],
      ["DELETE", "/p1", "remove"],
    ] as const) {
      await runCase(`${method} ${path} without token: 401 and service not called`, async () => {
        const res = await call(method, path);
        assert.equal(res.status, 401);
        assert.deepEqual(await res.json(), { message: "No token provided" });
        assert.equal(stubCalls[key], 0);
      });
    }

    const token = generateAccessToken("user-1");

    const jwt = require("jsonwebtoken") as typeof import("jsonwebtoken");
    const badTokens: [string, string, () => Record<string, string>][] = [
      ["malformed token", "Invalid token", () => ({ Authorization: "Bearer not-a-jwt" })],
      ["Bearer with no token", "Invalid token", () => ({ Authorization: "Bearer" })],
      [
        "token signed with wrong secret",
        "Invalid token",
        () => ({ Authorization: `Bearer ${jwt.sign({ userId: "user-1" }, "wrong")}` }),
      ],
      [
        "expired token",
        "Invalid token",
        () => ({ Authorization: `Bearer ${jwt.sign({ userId: "user-1" }, "test-access-secret", { expiresIn: -10 })}` }),
      ],
      [
        "token for nonexistent user",
        "User not found",
        () => ({ Authorization: `Bearer ${generateAccessToken("ghost")}` }),
      ],
    ];
    for (const [method, path, key] of [
      ["POST", "/", "create"],
      ["PUT", "/p1", "update"],
      ["DELETE", "/p1", "remove"],
    ] as const) {
      for (const [label, message, headers] of badTokens) {
        await runCase(`${method} ${path} ${label}: 401 ${message}, service not called`, async () => {
          const res = await fetch(`${base}${path}`, {
            method,
            headers: { "Content-Type": "application/json", ...headers() },
            body: method === "DELETE" ? undefined : JSON.stringify({ name: "x" }),
          });
          assert.equal(res.status, 401);
          assert.deepEqual(await res.json(), { message });
          assert.equal(stubCalls[key], 0);
        });
      }
    }

    await runCase("POST / with valid token: 201", async () => {
      assert.equal((await call("POST", "/", token)).status, 201);
    });
    await runCase("PUT /:id with valid token: 200", async () => {
      assert.equal((await call("PUT", "/p1", token)).status, 200);
    });
    await runCase("DELETE /:id with valid token: 200 Product deleted", async () => {
      const res = await call("DELETE", "/p1", token);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { message: "Product deleted" });
    });

    await runCase("GET / without token: not 401", async () => {
      assert.notEqual((await call("GET", "/")).status, 401);
    });
    await runCase("GET /:id without token: not 401", async () => {
      assert.notEqual((await call("GET", "/p1")).status, 401);
    });
  } finally {
    server.close();
  }
};

if (require.main === module) {
  run();
}
