import assert from "node:assert/strict";
import type { Request, Response } from "express";

const createAsyncMock = () => {
  const fn: any = (...args: any[]) => {
    fn.calls.push(args);
    return fn.impl(...args);
  };
  fn.calls = [] as any[][];
  fn.impl = () => Promise.resolve(undefined);
  fn.mockResolvedValue = (value: any) => {
    fn.impl = () => Promise.resolve(value);
  };
  fn.mockRejectedValue = (error: any) => {
    fn.impl = () => Promise.reject(error);
  };
  return fn;
};

const createRes = () => {
  const res: any = {};
  res.statusCalls = [] as any[];
  res.jsonCalls = [] as any[];
  res.status = (code: number) => {
    res.statusCalls.push(code);
    return res;
  };
  res.json = (body: any) => {
    res.jsonCalls.push(body);
    return res;
  };
  return res as Response & { statusCalls: any[]; jsonCalls: any[] };
};

const loadCartController = (serviceMock: any) => {
  const servicePath = require.resolve("../services/cart.service");
  require.cache[servicePath] = {
    id: servicePath,
    filename: servicePath,
    loaded: true,
    exports: serviceMock,    
  } as any;

  const controllerPath = require.resolve("./cart.controller");
  delete require.cache[controllerPath];
  return require("./cart.controller") as typeof import("./cart.controller");
};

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
  await runCase("fetchCart: returns cart for authenticated user", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { fetchCart } = loadCartController(serviceMock);

  const req = { user: { id: "user-1" } } as unknown as Request;
  const res = createRes();
  const cart = { id: "cart-1" };
  serviceMock.getCart.mockResolvedValue(cart);

  await fetchCart(req, res);

  assert.deepEqual(serviceMock.getCart.calls[0], ["user-1"]);
  assert.equal(res.statusCalls.length, 0);
  assert.deepEqual(res.jsonCalls[0], cart);
  });
  
  await runCase("fetchCart: returns 500 when service throws", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { fetchCart } = loadCartController(serviceMock);

  const req = { user: { id: "user-1" } } as unknown as Request;
  const res = createRes();
  serviceMock.getCart.mockRejectedValue(new Error("boom"));

  await fetchCart(req, res);

  assert.deepEqual(res.statusCalls[0], 500);
  assert.deepEqual(res.jsonCalls[0], { message: "Failed to fetch cart" });
  });

  await runCase("addItemToCart: adds an item and returns 201", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { addItemToCart } = loadCartController(serviceMock);

  const req = {
    user: { id: "user-1" },
    body: { productId: "prod-1", quantity: 2 },
  } as unknown as Request;
  const res = createRes();
  const item = { id: "item-1" };
  serviceMock.addToCart.mockResolvedValue(item);

  await addItemToCart(req, res);

  assert.deepEqual(serviceMock.addToCart.calls[0], ["user-1", "prod-1", 2]);
  assert.deepEqual(res.statusCalls[0], 201);
  assert.deepEqual(res.jsonCalls[0], item);
  });

  await runCase("addItemToCart: returns 500 when service throws", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { addItemToCart } = loadCartController(serviceMock);

  const req = {
    user: { id: "user-1" },
    body: { productId: "prod-1", quantity: 2 },
  } as unknown as Request;
  const res = createRes();
  serviceMock.addToCart.mockRejectedValue(new Error("boom"));

  await addItemToCart(req, res);

  assert.deepEqual(res.statusCalls[0], 500);
  assert.deepEqual(res.jsonCalls[0], { message: "Failed to add to cart" });
  });

  await runCase("updateItem: normalizes array param and updates item", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { updateItem } = loadCartController(serviceMock);

  const req = {
    params: { itemId: ["item-1"] },
    body: { quantity: 4 },
  } as unknown as Request;
  const res = createRes();
  serviceMock.updateCartItem.mockResolvedValue({ id: "item-1", quantity: 4 });

  await updateItem(req, res);

  assert.deepEqual(serviceMock.updateCartItem.calls[0], ["item-1", 4]);
  assert.deepEqual(res.jsonCalls[0], { id: "item-1", quantity: 4 });
  });
  await runCase("updateItem: returns 500 when service throws", async () => {
  const serviceMock = {  
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { updateItem } = loadCartController(serviceMock);

  const req = { params: { itemId: "item-1" }, body: { quantity: 4 } } as unknown as Request;
  const res = createRes();
  serviceMock.updateCartItem.mockRejectedValue(new Error("boom"));

  await updateItem(req, res);

  assert.deepEqual(res.statusCalls[0], 500);
  assert.deepEqual(res.jsonCalls[0], { message: "Failed to update cart item" });
  });

  await runCase("deleteItem: normalizes array param and removes item", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { deleteItem } = loadCartController(serviceMock);

  const req = { params: { itemId: ["item-1"] } } as unknown as Request;
  const res = createRes();
  serviceMock.removeCartItem.mockResolvedValue({ id: "item-1" });``

  await deleteItem(req, res);

  assert.deepEqual(serviceMock.removeCartItem.calls[0], ["item-1"]);
  assert.deepEqual(res.jsonCalls[0], { message: "Item removed from cart" });
  });

  await runCase("deleteItem: returns 500 when service throws", async () => {
  const serviceMock = {
    getCart: createAsyncMock(),
    addToCart: createAsyncMock(),
    updateCartItem: createAsyncMock(),
    removeCartItem: createAsyncMock(),
  };
  const { deleteItem } = loadCartController(serviceMock);

  const req = { params: { itemId: "item-1" } } as unknown as Request;
  const res = createRes();
  serviceMock.removeCartItem.mockRejectedValue(new Error("boom"));

  await deleteItem(req, res);

  assert.deepEqual(res.statusCalls[0], 500);
  assert.deepEqual(res.jsonCalls[0], { message: "Failed to remove item" });
  });
};

if (require.main === module) {
  run();
}
