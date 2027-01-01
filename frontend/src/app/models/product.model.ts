export type ProductType = 'FOOD' | 'BEVERAGE';
export type CategoryType = 'FOOD' | 'BEVERAGE' | 'BOTH';

export interface ProductModel {
  id: string;
  _id?: string;
  name: string;
  description?: string;
  price?: number;
  imageUrl?: string;
  image?: string;
  categoryId: string;
  categoryName?: string;
  branchId: string;
  available: boolean;
  requiresRecipe?: boolean;
  printStations?: string[];
  printStation?: string | null;
  productType: ProductType;
  prepTime?: string;
  recipeItemCount?: number;
  featuredSectionIds?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryModel {
  id: string;
  _id?: string;
  name: string;
  description?: string;
  branchId: string;
  isActive: boolean;
  categoryType: CategoryType;
  displayOrder?: number;
}

export interface RecipeItemModel {
  id?: string;
  productId: string;
  rawItemId?: number;
  prepDefinitionId?: number;
  quantityRequired: number;
  uomSymbol?: string;
  name?: string;
}
