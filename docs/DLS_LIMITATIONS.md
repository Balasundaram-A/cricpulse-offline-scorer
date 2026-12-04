# Duckworth-Lewis-Stern (DLS) Implementation & Limitations

## 1. Published Standard Table Used

CricPulse implements the **published ICC Duckworth-Lewis Standard Edition (G50 = 245)** resource percentage model (`src/engine/dlsTable.ts`, `src/engine/dlsCalculator.ts`) covering `0` to `50` overs remaining and `0` to `9` wickets lost, with linear interpolation for fractional balls (`overs.balls`).

### Formulas Implemented

- **Resources Remaining**: $Z(u, w)$ interpolated from the 51×10 Standard Edition table.
- **Multiple Interruptions**: Each rain stoppage deducts lost resources $Z(u_{\text{before}}, w) - Z(u_{\text{after}}, w)$ from the innings starting resource.
- **Revised Target**:
  - When $R_2 \le R_1$: $\text{Target} = \lfloor S_1 \times \frac{R_2}{R_1} \rfloor + 1$
  - When $R_2 > R_1$: $\text{Target} = \lfloor S_1 + G_{50} \times \frac{R_2 - R_1}{100} \rfloor + 1$ ($G_{50} = 245$ by default, configurable)

## 2. Documented Limitations vs ICC DLS Professional Edition

1. **Stern High-Scoring Adjustments**: Since 2014, ICC international competitions use the proprietary **DLS Professional Edition** (Stern algorithm), which dynamically scales resource curves upward when Team 1 achieves unusually high scoring rates (e.g., 350+ in ODI or 210+ in T20) and accelerates powerplay/death-over weighting. That proprietary software is closed-source and licensed exclusively through the ICC.
2. **External Official DLS Target Override**: To ensure official tournament compliance offline, the Rain Interruption dialog (`DlsInterruptionDialog.tsx`) explicitly displays `"D/L Standard Edition"` alongside an **"Official External DLS Target Override"** field so match officials can record an externally computed DLS target while preserving original targets, revised overs, and all stoppage timestamps in SQLite.

