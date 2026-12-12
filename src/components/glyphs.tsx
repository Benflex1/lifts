import React from 'react';
import { Play } from 'lucide-react-native';

// The triangle's visual centre sits left of its box; nudge it right to sit centred in a circle.
const NUDGE = { marginLeft: 2 };

/** A solid play triangle: the outline glyph reads thin inside a chalk drop. */
export function SolidPlay({ size, color }: { size?: number; color?: string }) {
  return <Play size={size} color={color} fill={color} style={NUDGE} />;
}
