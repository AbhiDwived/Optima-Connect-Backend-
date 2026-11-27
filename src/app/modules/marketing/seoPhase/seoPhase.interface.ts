/**
 * Interface representing a sequential phase in the master SEO implementation roadmap.
 * Optima Connect organizes search optimization into 10 structured phases (Phase 0 through 9).
 */
export interface ISeoPhase {
  _id?: string;
  /** Phase order index (e.g., 0 for Critical Fixes, 1 for Technical SEO, up to 9 for GEO) */
  number: number;
  /** Title of the phase */
  name: string;
  /** Suggested timeline window (e.g., 'Week 1-3', 'Month 2 onward') */
  timingLabel: string;
  /** High-level description and technical dependencies */
  description?: string;
}

