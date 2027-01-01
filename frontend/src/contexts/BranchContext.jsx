import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useBranchesUseCase } from '@/app/domain/branches/use-branches.use-case';

const BranchContext = createContext(null);

export const BranchProvider = ({ children }) => {
  const { user } = useAuth();
  const isEligible = Boolean(user && user.role !== 'CUSTOMER');
  const { branches: allBranches, isLoading: loading, refetch: fetchBranches } = useBranchesUseCase({ enabled: isEligible });
  const [activeBranch, setActiveBranch] = useState(null);

  const isPrivileged = user?.role === 'SUPER_ADMIN' || user?.role === 'RESTAURANT_OWNER';
  const assignedIds = Array.isArray(user?.branch_ids) ? user.branch_ids.map(String) : [];
  const branches =
    !isPrivileged && assignedIds.length > 0
      ? (allBranches || []).filter((b) => assignedIds.includes(String(b._id || b.id)))
      : allBranches || [];
  const isBranchLocked = !isPrivileged && branches.length === 1;

  useEffect(() => {
    if (branches && branches.length > 0) {
      const savedBranchId = localStorage.getItem('activeBranchId');
      const matched = branches.find(b => String(b._id || b.id) === String(savedBranchId));
      const defaultBranch =
        isBranchLocked
          ? branches[0]
          : matched || branches.find(b => b.isMain) || branches[0];
      setActiveBranch(defaultBranch);
      if (defaultBranch) {
        localStorage.setItem('activeBranchId', String(defaultBranch._id || defaultBranch.id));
      }
    } else if (!loading) {
      setActiveBranch(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allBranches, loading, isBranchLocked, user?.id]);

  const switchBranch = (branch) => {
    if (isBranchLocked) return;
    setActiveBranch(branch);
    if (branch) {
      localStorage.setItem('activeBranchId', String(branch._id || branch.id));
    }
  };

  return (
    <BranchContext.Provider value={{ branches, activeBranch, switchBranch, fetchBranches, loading, isBranchLocked }}>
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = () => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error('useBranch must be used within a BranchProvider');
  }
  return context;
};
