import { test, expect } from "bun:test";
import { stockSizes, validateInitial, applyInventoryVisibility, validPrice } from "../src/lib/stock-r1";
test("calzado exige talla y cantidad real completa",()=>{
  expect(stockSizes("Zapatillas","")).toEqual([]);
  expect(()=>validateInitial("Zapatillas","40|41",{40:2})).toThrow();
  expect(()=>validateInitial("Zapatillas","40|41",{40:0,41:0})).toThrow();
  expect(()=>validateInitial("Zapatillas","40|41",{40:2,41:-1})).toThrow();
  expect(()=>validateInitial("Zapatillas","40|41",{40:2,41:1.5})).toThrow();
  expect(validateInitial("Zapatillas","40|41",{40:2,41:0})).toEqual({40:2,41:0});
});
test("producto no tallado admite stock único",()=>{
  expect(validateInitial("Accesorios","",{Único:2})).toEqual({Único:2});
});
test("relevamiento de stock cero permitido sin publicación",()=>{
  expect(validateInitial("Zapatillas","40",{40:0},false)).toEqual({40:0});
});
test("precio positivo real",()=>{
  for(const p of ["","0","$0","-100","consultar","A100"])expect(validPrice(p)).toBe(false);
  for(const p of ["89000","$89.000","89.000,50"])expect(validPrice(p)).toBe(true);
});
test("catalogo existente se mantiene, no se inventa stock",()=>{
  expect(applyInventoryVisibility(true,false,undefined,"40|41")).toEqual({activo:true,talles_disponibles:"40|41",estado_stock:"sin_relevar"});
});
test("stock no verificable falla cerrado solo para R1",()=>{
  expect(applyInventoryVisibility(true,true,undefined,"40").activo).toBe(false);
});
test("agotamiento de talle, pausa y reposición",()=>{
  expect(applyInventoryVisibility(true,true,{product_id:"x",counts:{40:0,41:2},paused:false},"40|41")).toEqual({activo:true,talles_disponibles:"41",estado_stock:"disponible"});
  expect(applyInventoryVisibility(true,true,{product_id:"x",counts:{40:0,41:0},paused:true},"40|41").activo).toBe(false);
  expect(applyInventoryVisibility(true,true,{product_id:"x",counts:{40:1,41:0},paused:true},"40|41").activo).toBe(false);
  expect(applyInventoryVisibility(false,true,{product_id:"x",counts:{40:1},paused:false},"40").activo).toBe(false);
});
