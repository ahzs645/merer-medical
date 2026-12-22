import { RxDatabase } from 'rxdb';

import { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import {
  SummaryPagePreferences,
  SummaryPagePreferencesCard,
} from '../../models/summary-page-preferences/SummaryPagePreferences.type';
import {
  getDataClient,
  isDexieReposEnabled,
} from '../../repositories/dexie-bridge';
import uuid4 from '../../shared/utils/UUIDUtils';
import {
  cardsToDomain,
  cardsToLegacy,
} from './hooks/useSummaryPagePreferences';

type Cards = SummaryPagePreferencesCard[];

/**
 * Allergies and medications first: they are what someone else needs in an
 * emergency, and what every new prescription is checked against.
 */
export const DEFAULT_CARD_ORDER: Cards = (
  [
    'allergies',
    'medications',
    'pinned',
    'conditions',
    'immunizations',
    'careplans',
  ] as const
).map((type, index) => ({ type, order: index + 1, is_visible: true }));

/**
 * A saved layout in order, without cards that no longer exist and with any it
 * does not mention at the end — a card added later must not stay unseen
 * because the layout was saved before it.
 */
export function completeLayout(saved?: SummaryPagePreferences['cards']): Cards {
  const known = new Map(DEFAULT_CARD_ORDER.map((card) => [card.type, card]));
  const layout: Cards = [];
  for (const card of [...(saved || [])].sort((a, b) => a.order - b.order)) {
    if (known.delete(card.type)) layout.push(card);
  }
  return [...layout, ...known.values()].map((card, index) => ({
    ...card,
    order: index + 1,
  }));
}

const findPreferences = (db: RxDatabase<DatabaseCollections>, userId: string) =>
  db.summary_page_preferences.findOne({ selector: { user_id: userId } }).exec();

export async function readSummaryLayout(
  db: RxDatabase<DatabaseCollections>,
  userId: string,
): Promise<Cards> {
  if (isDexieReposEnabled()) {
    const saved =
      await getDataClient().summaryPagePreferences.getForUser(userId);
    return completeLayout(cardsToLegacy(saved?.cards));
  }
  const saved = await findPreferences(db, userId);
  return completeLayout(saved?.toMutableJSON().cards);
}

let lastSave: Promise<unknown> = Promise.resolve();

/** Saved beside the bookmarked labs, which it leaves as they are. */
export function saveSummaryLayout(
  db: RxDatabase<DatabaseCollections>,
  userId: string,
  cards: Cards,
): Promise<void> {
  const save = async () => {
    if (isDexieReposEnabled()) {
      await getDataClient().summaryPagePreferences.upsert(userId, {
        cards: cardsToDomain(cards),
      });
      return;
    }
    const saved = await findPreferences(db, userId);
    if (saved) await saved.atomicPatch({ cards });
    else {
      await db.summary_page_preferences.insert({
        id: uuid4(),
        user_id: userId,
        cards,
      });
    }
  };
  // One at a time and in order: two quick changes must not both find nothing
  // saved yet and each create a layout, nor finish the wrong way round.
  const result = lastSave.then(save, save);
  lastSave = result.catch(() => undefined);
  return result;
}
