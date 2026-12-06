/**
 * Editing queue (server photos opened for re-tagging) in photos_reducer.
 */
jest.mock('../../utils/apiClient', () => ({
    __esModule: true,
    default: {post: jest.fn(), put: jest.fn(), get: jest.fn()}
}));
jest.mock('@sentry/react-native', () => ({captureException: jest.fn()}));
jest.mock('../../utils/config', () => ({IS_PRODUCTION: false, URL: 'http://localhost:8000'}));

import photosReducer, {
    removeEditingPhoto,
    startEditingSession
} from '../../reducers/photos_reducer';

const editing = id => ({id, photoId: id, uploaded: true, tags: [], customTags: []});

const baseState = (editingPhotos, swiperIndex = 0) => ({
    imagesArray: [],
    uploadedUris: [],
    editingPhotos,
    taggedThisSession: [],
    swiperIndex,
    customTagError: null
});

const serverPhoto = id => ({id, filename: `https://example.test/${id}.jpg`, new_tags: []});

describe('removeEditingPhoto', () => {
    it('keeps the same photo selected when an earlier photo is removed', () => {
        // Saving A finishes after the user has swiped to B.
        const state = baseState([editing(1), editing(2), editing(3)], 1);
        const next = photosReducer(state, removeEditingPhoto(1));
        expect(next.editingPhotos.map(p => p.id)).toEqual([2, 3]);
        expect(next.editingPhotos[next.swiperIndex].id).toBe(2);
    });

    it('moves to the next photo when the selected photo is removed', () => {
        const state = baseState([editing(1), editing(2), editing(3)], 0);
        const next = photosReducer(state, removeEditingPhoto(1));
        expect(next.editingPhotos[next.swiperIndex].id).toBe(2);
    });

    it('leaves the selection alone when a later photo is removed', () => {
        const state = baseState([editing(1), editing(2), editing(3)], 0);
        const next = photosReducer(state, removeEditingPhoto(3));
        expect(next.editingPhotos[next.swiperIndex].id).toBe(1);
    });

    it('stays in bounds when the last selected photo is removed', () => {
        const state = baseState([editing(1), editing(2)], 1);
        const next = photosReducer(state, removeEditingPhoto(2));
        expect(next.swiperIndex).toBe(0);
    });
});

describe('startEditingSession', () => {
    it('opens only the tapped photo, even if an earlier session was left behind', () => {
        // Left A with system Back mid-save, then tapped B in My Uploads.
        const state = {
            ...baseState([editing(1)], 0),
            taggedThisSession: [9]
        };
        const next = photosReducer(state, startEditingSession({photo: serverPhoto(2)}));
        expect(next.editingPhotos.map(p => p.id)).toEqual([2]);
        expect(next.swiperIndex).toBe(0);
        expect(next.taggedThisSession).toEqual([]);
    });

    it('resets a stale selected index from the previous session', () => {
        const state = baseState([editing(1), editing(5), editing(6)], 2);
        const next = photosReducer(state, startEditingSession({photo: serverPhoto(2)}));
        expect(next.editingPhotos[next.swiperIndex].id).toBe(2);
    });
});
