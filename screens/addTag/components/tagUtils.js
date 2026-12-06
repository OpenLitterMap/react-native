/**
 * Shared utilities for the AddTag feature.
 */

/** Maximum quantity per tag — trusted users get a higher limit. */
export const MAX_QUANTITY_TRUSTED = 100;
export const MAX_QUANTITY_DEFAULT = 10;

/**
 * Build a unique key for a (cloId, typeId) pair.
 * Used for Set lookups, React keys, and detail sheet state.
 */
export const makeTagKey = (cloId, typeId) => `${cloId}-${typeId ?? ''}`;

export const makePrimaryTagKey = tag => {
    if (tag?.brandOnly && tag?.brandId != null) {
        return `brand-${tag.brandId}`;
    }
    return makeTagKey(tag?.cloId, tag?.typeId);
};

/**
 * Parse a tag key back into (cloId, typeId).
 * Companion to makeTagKey — keeps the format in one place.
 */
export const parseTagKey = key => {
    const dash = key.indexOf('-');
    const cloId = Number(key.slice(0, dash));
    const rest = key.slice(dash + 1);
    const typeId = rest !== '' ? Number(rest) : null;
    return [cloId, typeId];
};

/**
 * Choose which tags the "used on your other photos" row should offer.
 *
 * rankedKeys are tag keys from the other photos, most used first. A key is
 * left out if the tag is already on the current photo, or if the quick tags
 * row above already offers it — otherwise tagging one photo with a quick tag
 * makes that tag appear in both rows on the next photo.
 */
export const pickSuggestionKeys = ({
    rankedKeys,
    currentTags,
    quickTagPresets,
    limit = 10
}) => {
    const excluded = new Set();
    for (const tag of currentTags || []) {
        excluded.add(makeTagKey(tag.cloId, tag.typeId));
    }
    for (const preset of quickTagPresets || []) {
        excluded.add(makeTagKey(preset.cloId, preset.typeId));
    }
    return rankedKeys.filter(key => !excluded.has(key)).slice(0, limit);
};

/**
 * Resolve the display entry for a tag from the lookup tables.
 * Type entries take priority when typeId is present.
 */
export const resolveTagEntry = (
    cloId,
    typeId,
    entriesByCloId,
    typeEntriesByKey
) => {
    if (typeId != null) {
        return (
            typeEntriesByKey?.[`${cloId}-${typeId}`] || entriesByCloId?.[cloId]
        );
    }
    return entriesByCloId?.[cloId];
};
