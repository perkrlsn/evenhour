// The most any animated layer can lift or drop the sea behind the text. The text colours are verified against these
// limits, so every layer in drawScene is clamped to them. Keep them together: they only work as a set.
export const SHIMMER_MAX = 0.10;       // white shimmer streaks
export const REFLECTION_TAIL = 0.08;   // the body's reflection behind the text (a streak can cross it: 0.10 + 0.08 x 0.90 = 0.172)
export const WHITE_LIFT = 0.18;        // what the contrast check assumes: white at 18% over the sea
export const BLACK_DROP = 0.12;        // and a shadow at 12%

// Weather layers are drawn ABOVE the horizon only (the text sits on the sea), so they cannot touch the text contrast. They are still capped.
export const PRECIP_MAX = 0.55;        // rain streaks and snowflakes
export const FOG_MAX = 0.45;           // the low fog wash at the horizon
export const DIM_MAX = 0.35;           // most that cloud can dim the sun or moon (the clouds themselves now cover them too)
export const SNOW_MAX = 0.9;           // snow lying on the ground
