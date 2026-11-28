import React from "react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { Input } from "@/atomic/atm.input";
import { Button } from "@/atomic/atm.button";
import type { CustomerCategoryModel } from "@/app/models/customer-menu.model";

export type CustomerProductTypeFilter = "ALL" | "FOOD" | "BEVERAGE";

interface CustomerSearchBarProps {
  searchQuery: string;
  selectedProductType: CustomerProductTypeFilter;
  selectedCategoryId: string;
  categories: CustomerCategoryModel[];
  onSearchChange: (value: string) => void;
  onProductTypeSelect: (type: CustomerProductTypeFilter) => void;
  onCategorySelect: (categoryId: string) => void;
}

export const CustomerSearchBar: React.FC<CustomerSearchBarProps> = ({
  searchQuery,
  selectedProductType,
  selectedCategoryId,
  categories,
  onSearchChange,
  onProductTypeSelect,
  onCategorySelect,
}) => {
  const visibleCategories = React.useMemo(() => {
    if (selectedProductType === "FOOD") {
      return categories.filter((c) => c.categoryType !== "BEVERAGE");
    }
    if (selectedProductType === "BEVERAGE") {
      return categories.filter((c) => c.categoryType !== "FOOD");
    }
    return categories;
  }, [categories, selectedProductType]);

  const allCategoryLabel =
    selectedProductType === "FOOD"
      ? "All Food"
      : selectedProductType === "BEVERAGE"
      ? "All Beverages"
      : "All Types";

  return (
    <div className="sticky top-0 z-30 bg-customer-bg border-b border-slate-800/90 py-3 shadow-2xl">
      <div className="max-w-md mx-auto px-4 space-y-3">
        <div className="relative flex items-center">
          <MagnifyingGlassIcon className="w-5 h-5 absolute left-4 text-slate-400 pointer-events-none z-10" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search dishes, drinks, ingredients..."
            className="w-full pl-12 pr-11 py-3 rounded-full bg-customer-surface border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/80 text-base sm:text-xs font-medium transition shadow-inner"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => onSearchChange("")}
              className="w-6 h-6 p-0 bg-slate-800/90 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center absolute right-3.5 shadow-sm"
              title="Clear search"
            >
              <XMarkIcon className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        {/* Level 1: All / Food / Beverages Apple-style Segmented Switch */}
        <div className="relative grid grid-cols-3 p-1 rounded-full bg-customer-surface border border-slate-800">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full bg-orange-500 shadow-md shadow-orange-500/25"
            style={{
              width: "calc((100% - 0.5rem) / 3)",
              transform: `translateX(${
                (selectedProductType === "FOOD"
                  ? 1
                  : selectedProductType === "BEVERAGE"
                  ? 2
                  : 0) * 100
              }%)`,
              transition: "transform 320ms cubic-bezier(0.32, 0.72, 0, 1)",
            }}
          />
          {(
            [
              { key: "ALL", label: "All" },
              { key: "FOOD", label: "Foods" },
              { key: "BEVERAGE", label: "Beverages" },
            ] as const
          ).map((tab) => {
            const isActive = selectedProductType === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                variant="ghost"
                size="sm"
                rounded="full"
                onClick={() => onProductTypeSelect(tab.key)}
                className={`relative z-10 py-2 text-xs font-black justify-center hover:bg-transparent ${
                  isActive ? "text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </Button>
            );
          })}
        </div>

        {/* Level 2: Related Sub-Category Pills */}
        <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none items-center">
          <Button
            type="button"
            variant="ghost"
            rounded="full"
            onClick={() => onCategorySelect("ALL")}
            className={`px-5 py-2.5 text-xs font-black whitespace-nowrap flex-shrink-0 inline-flex items-center justify-center text-center ${
              selectedCategoryId === "ALL"
                ? "bg-orange-500 text-white shadow-md shadow-orange-500/30 hover:bg-orange-500"
                : "bg-customer-surface text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-white"
            }`}
          >
            {allCategoryLabel}
          </Button>
          {visibleCategories.map((cat) => (
            <Button
              key={cat._id}
              type="button"
              variant="ghost"
              rounded="full"
              onClick={() => onCategorySelect(cat._id)}
              className={`px-5 py-2.5 text-xs font-black whitespace-nowrap flex-shrink-0 inline-flex items-center justify-center text-center ${
                selectedCategoryId === cat._id
                  ? "bg-orange-500 text-white shadow-md shadow-orange-500/30 hover:bg-orange-500"
                  : "bg-customer-surface text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-white"
              }`}
            >
              {cat.name}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
};
