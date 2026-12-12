import { expect, test } from "bun:test";
import { parseMoney, formatMoney, displayPrice, discountPercent } from "../src/lib/money.ts";

test("$89.000 vale 89000 en tienda, carrito y pedido", () => {
  expect(parseMoney("$89.000")).toBe(89000);
  expect(parseMoney("89.000")).toBe(89000);
  expect(parseMoney("89000")).toBe(89000);
  expect(parseMoney(89000)).toBe(89000);
  expect(parseMoney("$1.234.567")).toBe(1234567);
  expect(parseMoney("89.000,50")).toBe(89000.5);
  expect(parseMoney("")).toBe(0);
  expect(parseMoney("consultar")).toBe(0);
});

test("el precio se muestra igual venga con o sin puntos", () => {
  expect(displayPrice("89000")).toBe(formatMoney(89000));
  expect(displayPrice("$89.000")).toBe(formatMoney(89000));
  expect(parseMoney(formatMoney(89000)) * 2).toBe(178000);
});

test("la rebaja se calcula sobre el mismo monto", () => {
  expect(discountPercent("$175.000", "189999")).toBe(8);
  expect(discountPercent("89.000", "89000")).toBe(0);
  expect(discountPercent("89000", "")).toBe(0);
});
