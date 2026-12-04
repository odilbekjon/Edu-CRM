/* eslint-disable react-refresh/only-export-components */
// src/Context/BranchContext.tsx
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "../AuthContext";
import { useData } from "../DataContext";
import type { Group, Teacher } from "../../types/crm";

export type BranchId = string;

interface BranchContextValue {
  branch: BranchId;
  setBranch: (b: BranchId) => void;
  branchLabel: string;
  /** Header dropdown uchun: "all" + backenddagi filiallar */
  options: { value: BranchId; label: string }[];
  groups: Group[];
  teachers: Teacher[];
}

const BranchContext = createContext<BranchContextValue | null>(null);

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { groups: allGroups, teachers: allTeachers, branches } = useData();
  const { user } = useAuth();
  const [selected, setBranch] = useState<BranchId>("all");

  // Boshqa foydalanuvchi kirganda filial tanlovi "hammasi"ga qaytadi
  const userId = user?.id;
  useEffect(() => {
    setBranch("all");
  }, [userId]);

  const options = useMemo(
    () => [{ value: "all", label: "All branches" }, ...branches.map((b) => ({ value: b.name, label: b.name }))],
    [branches],
  );

  // Tanlangan filial o'chirilgan/nomi o'zgargan bo'lsa ro'yxat bo'sh qolmasligi uchun "all"ga qaytamiz
  const branch = selected === "all" || options.some((o) => o.value === selected) ? selected : "all";

  // Filtrlangan ro'yxatlar memoizatsiya qilingan: filial "all" bo'lmaganda ham har renderda yangi massiv yaratilmaydi
  const groups = useMemo(
    () => (branch === "all" ? allGroups : allGroups.filter((g) => g.branch === branch)),
    [branch, allGroups],
  );
  const teachers = useMemo(
    () => (branch === "all" ? allTeachers : allTeachers.filter((t) => t.branch === branch)),
    [branch, allTeachers],
  );
  const branchLabel = options.find((o) => o.value === branch)?.label ?? "All branches";

  const value = useMemo(
    () => ({ branch, setBranch, branchLabel, options, groups, teachers }),
    [branch, branchLabel, options, groups, teachers],
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
};

export const useBranch = () => {
  const ctx = useContext(BranchContext);
  if (!ctx) throw new Error("useBranch must be used inside BranchProvider");
  return ctx;
};
