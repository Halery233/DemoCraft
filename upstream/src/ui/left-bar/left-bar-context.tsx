import { createContext, useContext } from 'react';

export const LeftBarContext = createContext(false);

export function useLeftBarCollapsed() {
  return useContext(LeftBarContext);
}
