import type {
  ProductModel,
  CategoryModel,
  RecipeItemModel,
  ProductType,
  CategoryType,
} from "@/app/models/product.model";

export interface ProductDto {
  id?: string;
  _id?: string;
  name: string;
  description?: string | null;
  price?: number;
  image_url?: string | null;
  image?: string | null;
  category_id?: string | null;
  categoryId?: string | null;
  category_name?: string | null;
  categoryName?: string | null;
  category?: CategoryDto | { id?: number | string; name?: string } | null;
  branch_id?: string | null;
  branchId?: string | null;
  available?: boolean;
  is_available?: boolean;
  requires_recipe?: boolean;
  requiresRecipe?: boolean;
  print_stations?: string[] | null;
  printStations?: string[] | null;
  print_station?: string | null;
  printStation?: string | null;
  product_type?: ProductType | string | null;
  productType?: ProductType | string | null;
  prep_time?: string | null;
  prepTime?: string | null;
  recipe_item_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CategoryDto {
  id?: string;
  _id?: string;
  name: string;
  description?: string | null;
  branch_id?: string | null;
  branchId?: string | null;
  is_active?: boolean;
  isActive?: boolean;
  category_type?: CategoryType | string | null;
  categoryType?: CategoryType | string | null;
  display_order?: number;
}

export interface RecipeItemDto {
  id?: string;
  product_id?: string;
  raw_item_id?: number | null;
  prep_definition_id?: number | null;
  quantity_required: number;
  uom_symbol?: string | null;
  name?: string | null;
}

export interface CreateProductRequestDto {
  name: string;
  categoryId?: string;
  description?: string;
  prepTime?: string;
  available: boolean;
  productType?: ProductType;
  branchId: string;
  image?: string | File;
}

export interface UpdateProductRequestDto {
  name?: string;
  categoryId?: string;
  description?: string;
  prepTime?: string;
  available?: boolean;
  productType?: ProductType;
  image?: string | File;
}

export interface CreateCategoryRequestDto {
  name: string;
  branchId: string;
  sortOrder?: number;
  categoryType?: CategoryType;
}

export interface UpdateCategoryRequestDto {
  name: string;
  sortOrder?: number;
  categoryType?: CategoryType;
}

export function mapCreateCategoryInputToDto(input: {
  name: string;
  branchId: string;
  sortOrder?: number;
  categoryType?: CategoryType;
}): { name: string; branchId: string; sortOrder?: number; categoryType?: CategoryType } {
  return {
    name: input.name.trim(),
    branchId: input.branchId,
    sortOrder: input.sortOrder ?? 0,
    categoryType: input.categoryType ?? 'BOTH',
  };
}

export function mapUpdateCategoryInputToDto(input: {
  name: string;
  sortOrder?: number;
  categoryType?: CategoryType;
}): { name: string; sortOrder?: number; categoryType?: CategoryType } {
  return {
    name: input.name.trim(),
    sortOrder: input.sortOrder ?? 0,
    ...(input.categoryType ? { categoryType: input.categoryType } : {}),
  };
}

// Mappers
export function mapProductDtoToModel(dto: ProductDto): ProductModel {
  const resolvedId = String(dto.id || dto._id || '');
  const resolvedCategoryName =
    dto.category_name ||
    dto.categoryName ||
    dto.category?.name ||
    undefined;

  return {
    id: resolvedId,
    _id: resolvedId,
    name: dto.name,
    description: dto.description ?? undefined,
    price: dto.price ? Number(dto.price) : undefined,
    imageUrl: dto.image_url || dto.image || undefined,
    image: dto.image || dto.image_url || undefined,
    categoryId: String(dto.category_id || dto.categoryId || (dto.category as any)?.id || ''),
    categoryName: resolvedCategoryName,
    branchId: String(dto.branch_id || dto.branchId || ''),
    available: dto.available ?? dto.is_available ?? true,
    requiresRecipe: dto.requires_recipe ?? dto.requiresRecipe ?? true,
    printStations: Array.isArray(dto.print_stations)
      ? dto.print_stations
      : Array.isArray(dto.printStations)
        ? dto.printStations
        : [],
    printStation: dto.print_station ?? dto.printStation ?? null,
    productType: (dto.product_type || dto.productType || 'FOOD') as ProductType,
    prepTime: dto.prep_time || dto.prepTime || undefined,
    recipeItemCount: dto.recipe_item_count ?? 0,
    createdAt: dto.created_at ?? undefined,
    updatedAt: dto.updated_at ?? undefined,
  };
}

export function mapCategoryDtoToModel(dto: CategoryDto): CategoryModel {
  const resolvedId = String(dto.id || dto._id || '');
  return {
    id: resolvedId,
    _id: resolvedId,
    name: dto.name,
    description: dto.description ?? undefined,
    branchId: String(dto.branch_id || dto.branchId || ''),
    isActive: dto.is_active ?? dto.isActive ?? true,
    categoryType: (dto.category_type || dto.categoryType || 'BOTH') as CategoryType,
    displayOrder: dto.display_order ?? 0,
  };
}

export function mapRecipeItemDtoToModel(dto: RecipeItemDto): RecipeItemModel {
  return {
    id: dto.id,
    productId: String(dto.product_id || ''),
    rawItemId: dto.raw_item_id ?? undefined,
    prepDefinitionId: dto.prep_definition_id ?? undefined,
    quantityRequired: Number(dto.quantity_required),
    uomSymbol: dto.uom_symbol ?? undefined,
    name: dto.name ?? undefined,
  };
}
