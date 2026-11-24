import assert from "node:assert/strict";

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
  fn.mockImplementation = (impl: (...args: any[]) => any) => {
    fn.impl = impl;
  };
  return fn;
};

const loadCartService = (prismaMock: any) => {
  const prismaPath = require.resolve("../config/prisma");
  require.cache[prismaPath] = {
    id: prismaPath,
    filename: prismaPath,
    loaded: true,
    exports: { __esModule: true, default: prismaMock },
  } as any;

  const servicePath = require.resolve("./cart.service");
  delete require.cache[servicePath];
  return require("./cart.service") as typeof import("./cart.service");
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
  await runCase("getCart: returns cart with items and product included", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };

  const { getCart } = loadCartService(prismaMock);
  const userId = "user-1";
  const cart = { id: "cart-1", userId };
  prismaMock.cart.findUnique.mockResolvedValue(cart);

  const result = await getCart(userId);

    assert.equal(prismaMock.cart.findUnique.calls.length, 1);
    assert.deepEqual(prismaMock.cart.findUnique.calls[0][0], {
      where: { userId },
      include: { items: { include: { product: true } } },
    });
    assert.equal(result, cart);
  });

  await runCase("addToCart: creates cart when missing and adds new item", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };

  const { addToCart } = loadCartService(prismaMock);
  const userId = "user-1";
  const productId = "prod-1";
  const quantity = 2;

  prismaMock.cart.findUnique.mockResolvedValue(null);
  prismaMock.cart.create.mockResolvedValue({ id: "cart-1", userId });
  prismaMock.cartItem.findFirst.mockResolvedValue(null);
  prismaMock.cartItem.create.mockResolvedValue({
    id: "item-1",
    cartId: "cart-1",
    productId,
    quantity,
  });

  const result = await addToCart(userId, productId, quantity);

  assert.deepEqual(prismaMock.cart.findUnique.calls[0][0], { where: { userId } });
  assert.deepEqual(prismaMock.cart.create.calls[0][0], { data: { userId } });
  assert.deepEqual(prismaMock.cartItem.findFirst.calls[0][0], {
    where: { cartId: "cart-1", productId },
  });
  assert.deepEqual(prismaMock.cartItem.create.calls[0][0], {
    data: { cartId: "cart-1", productId, quantity },
  });
  assert.deepEqual(result, {
    id: "item-1",
    cartId: "cart-1",
    productId,
    quantity,
  });
  });

  await runCase("addToCart: increments quantity when item already exists", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };

  const { addToCart } = loadCartService(prismaMock);
  const userId = "user-1";
  const productId = "prod-1";
  const quantity = 2;

  prismaMock.cart.findUnique.mockResolvedValue({ id: "cart-1", userId });
  prismaMock.cartItem.findFirst.mockResolvedValue({
    id: "item-1",
    cartId: "cart-1",
    productId,
    quantity: 3,
  });
  prismaMock.cartItem.update.mockResolvedValue({ id: "item-1", quantity: 5 });

  const result = await addToCart(userId, productId, quantity);

  assert.equal(prismaMock.cart.create.calls.length, 0);
  assert.deepEqual(prismaMock.cartItem.update.calls[0][0], {
    where: { id: "item-1" },
    data: { quantity: 5 },
  });
  assert.equal(prismaMock.cartItem.create.calls.length, 0);
  assert.deepEqual(result, { id: "item-1", quantity: 5 });
  });

  await runCase("addToCart: adds new item when cart exists and item does not", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };
  const { addToCart } = loadCartService(prismaMock);
  const userId = "user-1";
  const productId = "prod-1";
  const quantity = 2;

  prismaMock.cart.findUnique.mockResolvedValue({ id: "cart-1", userId });
  prismaMock.cartItem.findFirst.mockResolvedValue(null);
  prismaMock.cartItem.create.mockResolvedValue({
    id: "item-1",
    cartId: "cart-1",
    productId,
    quantity,
  });

  const result = await addToCart(userId, productId, quantity);

  assert.equal(prismaMock.cart.create.calls.length, 0);
  assert.deepEqual(prismaMock.cartItem.create.calls[0][0], {
    data: { cartId: "cart-1", productId, quantity },
  });
  assert.deepEqual(result, {
    id: "item-1",
    cartId: "cart-1",
    productId,
    quantity,
  });
  });

  await runCase("updateCartItem: updates item quantity", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };

  const { updateCartItem } = loadCartService(prismaMock);
  prismaMock.cartItem.update.mockResolvedValue({ id: "item-1", quantity: 4 });

  const result = await updateCartItem("item-1", 4);

  assert.deepEqual(prismaMock.cartItem.update.calls[0][0], {
    where: { id: "item-1" },
    data: { quantity: 4 },
  });
  assert.deepEqual(result, { id: "item-1", quantity: 4 });
  });

  await runCase("removeCartItem: deletes cart item", async () => {
    const prismaMock = {
      cart: { findUnique: createAsyncMock(), create: createAsyncMock() },
      cartItem: {
      findFirst: createAsyncMock(),
      update: createAsyncMock(),
      create: createAsyncMock(),
      delete: createAsyncMock(),
    },
  };

  const { removeCartItem } = loadCartService(prismaMock);
  prismaMock.cartItem.delete.mockResolvedValue({ id: "item-1" });

  const result = await removeCartItem("item-1");

  assert.deepEqual(prismaMock.cartItem.delete.calls[0][0], {
    where: { id: "item-1" },
  });
  assert.deepEqual(result, { id: "item-1" });
  });
};

if (require.main === module) {
  run();
}
