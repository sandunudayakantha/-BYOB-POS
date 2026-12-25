export interface CustomerModel {
  id: number;
  restaurantId: number;
  branchId?: number | null;
  name: string;
  phone: string;
  notes?: string;
  smsOptIn: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface StaffUserModel {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  roleId?: number | null;
  roleName?: string | null;
  branchIds?: number[];
  branchNames?: string[];
  status: 'ACTIVE' | 'SUSPENDED';
  restaurantId?: number | null;
  createdAt: string;
}

export interface PermissionModel {
  id: number;
  area: string;
  name: string;
  description?: string | null;
}

export interface RoleModel {
  id: number;
  restaurantId?: number | null;
  name: string;
  description?: string | null;
  isSystem: boolean;
  permissionAreas: string[];
  userCount: number;
}

export interface PrintStationModel {
  id: number;
  restaurantId: number;
  branchId: number;
  code: string;
  name: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface PrintRoutingCategoryModel {
  id: number;
  name: string;
  categoryType: string;
  printStations: string[];
}

export interface PrintRoutingProductModel {
  id: number;
  name: string;
  productType: 'FOOD' | 'BEVERAGE';
  categoryId: number;
  categoryName: string;
  printStations: string[];
  resolvedPrintStations: string[];
}

export interface PrintRoutingDataModel {
  stations: PrintStationModel[];
  categories: PrintRoutingCategoryModel[];
  products: PrintRoutingProductModel[];
}
