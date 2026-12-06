/**
 * Background tag saves (server_photos_reducer): ordering per photo, failed
 * edits kept until retried or discarded, and queue fetches tied to a session.
 */
import {Alert} from 'react-native';
import {configureStore} from '@reduxjs/toolkit';

jest.mock('../../utils/apiClient', () => ({
    __esModule: true,
    default: {post: jest.fn(), put: jest.fn(), get: jest.fn(), delete: jest.fn()}
}));
jest.mock('@sentry/react-native', () => ({captureException: jest.fn()}));
jest.mock('../../utils/config', () => ({IS_PRODUCTION: false, URL: 'http://localhost:8000'}));

import api from '../../utils/apiClient';
import photosReducer, {clearEditingPhoto} from '../../reducers/photos_reducer';
import serverPhotosReducer, {
    fetchAndLoadUntagged,
    fetchUntaggedCount,
    saveTagsInBackground
} from '../../reducers/server_photos_reducer';

const t = key => key;
const tagsV1 = [{category_litter_object_id: 1, quantity: 1}];
const tagsV2 = [{category_litter_object_id: 2, quantity: 5}];

const makeStore = () =>
    configureStore({
        reducer: {
            photos: photosReducer,
            serverPhotos: serverPhotosReducer,
            auth: (state = {token: 'test-token'}) => state
        },
        middleware: getDefault =>
            getDefault({serializableCheck: false, immutableCheck: false})
    });

// Every PUT stays pending until the test settles it, in call order.
let pending;
const flush = () => new Promise(resolve => setImmediate(resolve));
const settle = async (index, outcome) => {
    if ('error' in outcome) {
        pending[index].reject(outcome.error);
    } else {
        pending[index].resolve({data: {photoTags: []}});
    }
    await flush();
};
const ok = {};
const fail = {error: new Error('boom')};
const sentTags = () => api.put.mock.calls.map(call => call[1].data);
const alertButton = (text, call = 0) =>
    Alert.alert.mock.calls[call][2].find(button => button.text === text);

beforeEach(() => {
    pending = [];
    api.put.mockReset();
    api.get.mockReset();
    api.get.mockRejectedValue(new Error('not under test'));
    api.put.mockImplementation(
        () => new Promise((resolve, reject) => pending.push({resolve, reject}))
    );
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('saveTagsInBackground — one photo edited twice', () => {
    it('sends the second edit only after the first has finished', async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV2, t}));
        await flush();
        expect(sentTags()).toEqual([{photo_id: 1, tags: tagsV1}]);

        await settle(0, ok);
        expect(sentTags()).toEqual([
            {photo_id: 1, tags: tagsV1},
            {photo_id: 1, tags: tagsV2}
        ]);

        await settle(1, ok);
        expect(store.getState().serverPhotos.tagSaves).toEqual({});
    });

    it('drops an older failure once a newer edit is waiting', async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV2, t}));
        await flush();

        await settle(0, fail);

        expect(Alert.alert).not.toHaveBeenCalled();
        expect(sentTags()[1]).toEqual({photo_id: 1, tags: tagsV2});
    });

    it('Retry on an old failure never resends tags a newer save replaced', async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        await flush();
        await settle(0, fail);
        expect(Alert.alert).toHaveBeenCalledTimes(1);

        // The user reopens the photo and saves a newer edit, which succeeds.
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV2, t}));
        await flush();
        await settle(1, ok);

        alertButton('Retry').onPress();
        await flush();

        expect(sentTags()).toEqual([
            {photo_id: 1, tags: tagsV1},
            {photo_id: 1, tags: tagsV2}
        ]);
    });

    it('saves different photos at the same time', async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        store.dispatch(saveTagsInBackground({photoId: 2, tags: tagsV2, t}));
        await flush();
        expect(sentTags().map(d => d.photo_id)).toEqual([1, 2]);
    });
});

describe('saveTagsInBackground — failures', () => {
    const failTwoPhotos = async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        store.dispatch(saveTagsInBackground({photoId: 2, tags: tagsV2, t}));
        await flush();
        await settle(0, fail);
        await settle(1, fail);
        return store;
    };

    it('raises one alert for two failures, so neither replaces the other', async () => {
        await failTwoPhotos();
        expect(Alert.alert).toHaveBeenCalledTimes(1);
    });

    it('cannot be dismissed without choosing Retry or Discard', async () => {
        await failTwoPhotos();
        expect(Alert.alert.mock.calls[0][3]).toEqual({cancelable: false});
        expect(Alert.alert.mock.calls[0][2].map(b => b.text)).toEqual(['Discard', 'Retry']);
    });

    it('Retry resends every failed edit', async () => {
        await failTwoPhotos();

        alertButton('Retry').onPress();
        await flush();

        expect(sentTags().slice(2)).toEqual([
            {photo_id: 1, tags: tagsV1},
            {photo_id: 2, tags: tagsV2}
        ]);
    });

    it('keeps failed edits until Discard is chosen', async () => {
        const store = await failTwoPhotos();
        expect(Object.keys(store.getState().serverPhotos.tagSaves)).toEqual(['1', '2']);

        alertButton('Discard').onPress();
        await flush();

        expect(store.getState().serverPhotos.tagSaves).toEqual({});
        expect(api.put).toHaveBeenCalledTimes(2);
    });

    it('asks again if a retry fails', async () => {
        await failTwoPhotos();
        alertButton('Retry').onPress();
        await flush();
        await settle(2, ok);
        await settle(3, fail);

        expect(Alert.alert).toHaveBeenCalledTimes(2);
    });

    it('leaves an expired session to the global handler', async () => {
        const store = makeStore();
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        await flush();
        await settle(0, {error: {response: {status: 401, data: {}}}});

        expect(Alert.alert).not.toHaveBeenCalled();
    });
});

describe('untagged count after a tag save', () => {
    const storeWithCount = async previews => {
        const store = makeStore();
        api.get
            .mockResolvedValueOnce({data: {leftToTag: 5}})
            .mockResolvedValueOnce({data: {photos: previews}});
        await store.dispatch(fetchUntaggedCount());
        api.get.mockRejectedValue(new Error('not under test'));
        return store;
    };

    it('is unchanged by editing a photo that was already tagged', async () => {
        const store = await storeWithCount([{id: 50}]);
        store.dispatch(saveTagsInBackground({photoId: 1, tags: tagsV1, t}));
        await flush();
        await settle(0, ok);
        expect(store.getState().serverPhotos.untaggedCount).toBe(5);
    });

    it('drops by one when an untagged photo is tagged', async () => {
        const store = await storeWithCount([{id: 50}]);
        store.dispatch(saveTagsInBackground({photoId: 50, tags: tagsV1, t}));
        await flush();
        await settle(0, ok);
        expect(store.getState().serverPhotos.untaggedCount).toBe(4);
    });
});

describe('fetchAndLoadUntagged', () => {
    const photo = id => ({id, filename: `https://example.test/${id}.jpg`, new_tags: []});

    it('adds photos to the session that asked for them', async () => {
        const store = makeStore();
        api.get.mockResolvedValueOnce({data: {photos: [photo(7)]}});
        await store.dispatch(fetchAndLoadUntagged({perPage: 3}));
        expect(store.getState().photos.editingPhotos.map(p => p.id)).toEqual([7]);
    });

    it('ignores a response that arrives after that session has ended', async () => {
        const store = makeStore();
        let respond;
        api.get.mockReturnValueOnce(new Promise(resolve => (respond = resolve)));
        const fetching = store.dispatch(fetchAndLoadUntagged({perPage: 3}));

        // Queue finished; the user is now tagging a local photo.
        store.dispatch(clearEditingPhoto());
        respond({data: {photos: [photo(7)]}});
        await fetching;

        expect(store.getState().photos.editingPhotos).toEqual([]);
    });
});
