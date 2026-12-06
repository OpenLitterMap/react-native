import {makeTagKey, pickSuggestionKeys} from '../../screens/addTag/components/tagUtils';

const BUTTS = {cloId: 10, typeId: null};
const BOTTLE = {cloId: 20, typeId: 3};
const CAN = {cloId: 30, typeId: null};
const key = tag => makeTagKey(tag.cloId, tag.typeId);

describe('pickSuggestionKeys', () => {
    it('suggests tags used on other photos, most used first', () => {
        const picked = pickSuggestionKeys({
            rankedKeys: [key(BOTTLE), key(CAN)],
            currentTags: [],
            quickTagPresets: []
        });
        expect(picked).toEqual([key(BOTTLE), key(CAN)]);
    });

    it('leaves out a tag already shown in the quick tags row', () => {
        // Tag photo 1 with a quick tag, swipe to photo 2: the quick tags row
        // still offers it, so the suggestions row must not repeat it.
        const picked = pickSuggestionKeys({
            rankedKeys: [key(BUTTS), key(BOTTLE)],
            currentTags: [],
            quickTagPresets: [BUTTS]
        });
        expect(picked).toEqual([key(BOTTLE)]);
    });

    it('leaves out tags already on the current photo', () => {
        const picked = pickSuggestionKeys({
            rankedKeys: [key(BOTTLE), key(CAN)],
            currentTags: [BOTTLE],
            quickTagPresets: []
        });
        expect(picked).toEqual([key(CAN)]);
    });

    it('treats the same object with a different type as a different tag', () => {
        const picked = pickSuggestionKeys({
            rankedKeys: [key(BOTTLE)],
            currentTags: [],
            quickTagPresets: [{cloId: BOTTLE.cloId, typeId: null}]
        });
        expect(picked).toEqual([key(BOTTLE)]);
    });

    it('fills the limit after exclusions, not before', () => {
        const ranked = Array.from({length: 12}, (_, i) => makeTagKey(100 + i, null));
        const picked = pickSuggestionKeys({
            rankedKeys: ranked,
            currentTags: [],
            quickTagPresets: [{cloId: 100, typeId: null}, {cloId: 101, typeId: null}]
        });
        expect(picked).toHaveLength(10);
        expect(picked[0]).toBe(makeTagKey(102, null));
    });
});
