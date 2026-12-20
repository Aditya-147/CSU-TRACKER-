import { createContext, useContext } from 'react';

// Shared, read-mostly portal state and actions consumed by the role views.
export const PortalContext = createContext(null);
export const usePortal = () => useContext(PortalContext);
