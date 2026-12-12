import { createContext, useContext } from 'react';
import { DOCK_CLEARANCE } from '../components/glass/lens';

/**
 * Bottom padding that lets a tab screen's last row scroll clear of the floating
 * dock and any session capsule above it. The shell provides the live value;
 * screens rendered on their own fall back to the dock alone.
 */
export const DockInsetContext = createContext(DOCK_CLEARANCE);

export function useDockInset(): number {
  return useContext(DockInsetContext);
}
