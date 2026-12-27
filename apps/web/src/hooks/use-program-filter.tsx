import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'ribat-program-filter';

type ProgramFilterContextValue = {
  programId: string | null;
  setProgramId: (id: string | null) => void;
};

const ProgramFilterContext = createContext<ProgramFilterContextValue | null>(
  null,
);

function readStored(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && v !== 'all' ? v : null;
  } catch {
    return null;
  }
}

export function ProgramFilterProvider({ children }: { children: ReactNode }) {
  const [programId, setProgramIdState] = useState<string | null>(readStored);
  const setProgramId = useCallback((id: string | null) => {
    setProgramIdState(id);
    try {
      if (id) localStorage.setItem(STORAGE_KEY, id);
      else localStorage.setItem(STORAGE_KEY, 'all');
    } catch {
      /* ignore */
    }
  }, []);
  const value = useMemo(
    () => ({ programId, setProgramId }),
    [programId, setProgramId],
  );
  return (
    <ProgramFilterContext.Provider value={value}>
      {children}
    </ProgramFilterContext.Provider>
  );
}

export function useProgramFilter() {
  const ctx = useContext(ProgramFilterContext);
  if (!ctx) {
    return {
      programId: null as string | null,
      setProgramId: () => undefined,
    };
  }
  return ctx;
}
