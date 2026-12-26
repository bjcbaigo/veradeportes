export type Product = {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  color?: string;
  price: string;
  priceOld?: string;
  image: string;
  images?: string[];
  badge?: string;
  description?: string;
  idealFor?: string;
  features?: string;
  seals?: string[];
  sizes?: string[];
  stockManaged?: boolean;
  /** ID de la ficha del panel vinculada (para enlaces estables). */
  fichaId?: string;
};
