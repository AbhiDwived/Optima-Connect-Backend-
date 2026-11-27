import { ISeoPhase } from './seoPhase.interface';
import { SeoPhase } from './seoPhase.model';

/**
 * Retrieves all registered SEO phases ordered sequentially by phase number.
 *
 * Why sort by `number: 1`:
 * SEO initiatives must follow a logical dependency order (e.g., Phase 1 foundational indexing must
 * occur before Phase 3 advanced backlinking). Sorting numerically ensures the frontend roadmap
 * accurately displays the intended sequential timeline.
 */
const getAllPhases = async (): Promise<ISeoPhase[]> => {
  return await SeoPhase.find().sort({ number: 1 });
};

/**
 * Idempotently updates or inserts SEO roadmap phases based on their phase number.
 *
 * Why upsert with `Promise.all`:
 * Enables seeding or synchronizing the standard SEO phase roadmap without creating duplicates
 * or wiping out existing configurations. Matches on `number` and applies defaults on insert.
 */
const upsertPhases = async (phases: ISeoPhase[]): Promise<void> => {
  await Promise.all(
    phases.map((phase) =>
      SeoPhase.findOneAndUpdate({ number: phase.number }, phase, {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      })
    )
  );
};

export const SeoPhaseService = {
  getAllPhases,
  upsertPhases,
};

