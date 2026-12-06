/**
 * Saving an edited server photo runs in the background: the tagger moves on at
 * once, and the request's outcome must never disturb whatever the user is
 * looking at by the time it finishes.
 */
import React from 'react';
import {Alert} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';

jest.mock('../../utils/apiClient', () => ({
    __esModule: true,
    default: {post: jest.fn(), put: jest.fn(), get: jest.fn(), delete: jest.fn()}
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn()}
}));
jest.mock('@sentry/react-native', () => ({captureException: jest.fn()}));
jest.mock('../../utils/config', () => ({IS_PRODUCTION: false, URL: 'http://localhost:8000'}));
jest.mock('../../i18n', () => ({
    __esModule: true,
    default: {t: key => key, language: 'en'}
}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({t: key => key})
}));

import api from '../../utils/apiClient';
import photosReducer, {loadPhotoForEditing} from '../../reducers/photos_reducer';
import serverPhotosReducer from '../../reducers/server_photos_reducer';
import useTaggingQueue from '../../screens/addTag/hooks/useTaggingQueue';

const makeStore = () =>
    configureStore({
        reducer: {
            photos: photosReducer,
            auth: (state = {token: 'test-token'}) => state,
            serverPhotos: serverPhotosReducer,
            tags: (state = {fetchStatus: 'succeeded', objectEntries: [{}]}) => state
        },
        middleware: getDefault =>
            getDefault({serializableCheck: false, immutableCheck: false})
    });

const makeNavigation = () => ({
    canGoBack: jest.fn(() => true),
    isFocused: jest.fn(() => true),
    goBack: jest.fn()
});

const serverPhoto = id => ({
    id,
    filename: `https://example.test/${id}.jpg`,
    lat: 51.9,
    lon: -8.4,
    new_tags: []
});

const Harness = ({navigation, queueRef}) => {
    queueRef.current = useTaggingQueue(navigation);
    return null;
};

const mountTagger = async (store, navigation) => {
    const queueRef = {current: null};
    let renderer;
    await act(async () => {
        renderer = TestRenderer.create(
            <Provider store={store}>
                <Harness navigation={navigation} queueRef={queueRef} />
            </Provider>
        );
    });
    return {queueRef, renderer};
};

const getDraft = () => ({
    currentTags: [{cloId: 7, quantity: 1, materials: [], brands: []}],
    currentCustomTags: []
});

const editingIds = store =>
    store.getState().photos.editingPhotos.map(p => p.id);

describe('useTaggingQueue — background save', () => {
    let settle;

    beforeEach(() => {
        jest.useFakeTimers();
        api.put.mockReset();
        api.put.mockImplementation(
            () =>
                new Promise((resolve, reject) => {
                    settle = {resolve, reject};
                })
        );
        jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });
    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    const openQueue = async ids => {
        const store = makeStore();
        store.dispatch(loadPhotoForEditing({photos: ids.map(serverPhoto)}));
        const navigation = makeNavigation();
        const tagger = await mountTagger(store, navigation);
        return {store, navigation, tagger};
    };

    const save = tagger =>
        act(async () => {
            tagger.queueRef.current.saveCurrent(getDraft);
        });

    it('moves to the next photo without waiting for the request', async () => {
        const {store, tagger} = await openQueue([1, 2, 3]);

        await save(tagger);

        expect(api.put).toHaveBeenCalledTimes(1);
        expect(api.put.mock.calls[0][1].data.photo_id).toBe(1);
        expect(editingIds(store)).toEqual([2, 3]);
        expect(tagger.queueRef.current.activePhoto.id).toBe(2);
    });

    it('closes the tagger once, straight away, when the last photo is saved', async () => {
        const {store, navigation, tagger} = await openQueue([1]);

        await save(tagger);
        await act(async () => {
            jest.advanceTimersByTime(50);
        });

        expect(editingIds(store)).toEqual([]);
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
        expect(api.put).toHaveBeenCalledTimes(1);
    });

    it('lets several saves run at once', async () => {
        const {store, tagger} = await openQueue([1, 2, 3]);

        await save(tagger);
        await save(tagger);

        expect(api.put.mock.calls.map(call => call[1].data.photo_id)).toEqual([1, 2]);
        expect(editingIds(store)).toEqual([3]);
    });

    it('a successful save changes nothing on screen and raises no alert', async () => {
        const {store, navigation, tagger} = await openQueue([1, 2, 3]);
        await save(tagger);

        await act(async () => {
            settle.resolve({data: {photoTags: []}});
        });

        expect(Alert.alert).not.toHaveBeenCalled();
        expect(editingIds(store)).toEqual([2, 3]);
        expect(tagger.queueRef.current.activePhoto.id).toBe(2);
        expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('a failed save offers Retry, which resends the same tags', async () => {
        const {store, tagger} = await openQueue([1, 2, 3]);
        await save(tagger);
        const firstPayload = api.put.mock.calls[0][1].data;

        await act(async () => {
            settle.reject(new Error('boom'));
        });

        expect(Alert.alert).toHaveBeenCalledTimes(1);
        // The photo the user is on now is untouched by the failure.
        expect(editingIds(store)).toEqual([2, 3]);

        const buttons = Alert.alert.mock.calls[0][2];
        const retry = buttons.find(button => button.text === 'Retry');
        await act(async () => {
            retry.onPress();
        });

        expect(api.put).toHaveBeenCalledTimes(2);
        expect(api.put.mock.calls[1][1].data).toEqual(firstPayload);
    });

    it('still offers Retry when the tagger has been closed', async () => {
        const {tagger} = await openQueue([1]);
        await save(tagger);
        await act(async () => {
            tagger.renderer.unmount();
        });

        await act(async () => {
            settle.reject(new Error('boom'));
        });

        expect(Alert.alert).toHaveBeenCalledTimes(1);
    });

    it('does not offer Retry when the session has expired', async () => {
        const {tagger} = await openQueue([1, 2]);
        await save(tagger);

        await act(async () => {
            settle.reject({response: {status: 401, data: {message: 'Unauthenticated.'}}});
        });

        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('refuses to save a photo with no tags, and stays on it', async () => {
        const {store, tagger} = await openQueue([1, 2]);

        await act(async () => {
            tagger.queueRef.current.saveCurrent(() => ({
                currentTags: [],
                currentCustomTags: []
            }));
        });

        expect(api.put).not.toHaveBeenCalled();
        expect(Alert.alert).toHaveBeenCalledTimes(1);
        expect(editingIds(store)).toEqual([1, 2]);
    });
});
