import {Alert} from 'react-native';
import {createSlice, createAsyncThunk} from '@reduxjs/toolkit';
import api from '../utils/apiClient';
import {classifyError} from '../utils/classifyError';
import {logout} from './auth_reducer';
import {loadPhotoForEditing, selectEditingSessionId} from './photos_reducer';

const initialState = {
    // Server-side untagged photo count (null = not fetched yet)
    untaggedCount: null,
    // Preview photos for the untagged section (up to 10)
    untaggedPreviews: [],
    // Background tag saves that have not succeeded yet, keyed by photo id:
    //   {tags, version, sending, failed}
    // `tags` is always the LATEST edit for that photo. An entry stays here
    // until its save succeeds or the user discards it, so a failed edit is
    // never lost just because its alert went away.
    tagSaves: {},
    // True while the "failed to update tags" alert is on screen, so several
    // failures share one alert instead of replacing each other (Android
    // dismisses the current alert when a new one is shown).
    tagSaveAlertVisible: false
};

/**
 * Fetch untagged count + preview photos for the HomeScreen dashboard.
 * Two lightweight calls instead of downloading all untagged photos.
 */
export const fetchUntaggedCount = createAsyncThunk(
    'serverPhotos/fetchUntaggedCount',
    async (_, {getState, rejectWithValue}) => {
        try {
            const token = getState().auth.token;
            const [statsResult, previewResult] = await Promise.allSettled([
                api.get('/api/v3/user/photos/stats', {token}),
                api.get('/api/v3/user/photos', {
                    token,
                    params: {tagged: false, per_page: 10}
                })
            ]);

            // Stats is required; previews are best-effort
            if (statsResult.status === 'rejected') {
                return rejectWithValue(
                    statsResult.reason?.response?.data?.message || 'Network Error'
                );
            }

            return {
                count: statsResult.value.data?.leftToTag ?? 0,
                previews: previewResult.status === 'fulfilled'
                    ? previewResult.value.data?.photos ?? []
                    : []
            };
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || 'Network Error'
            );
        }
    }
);

/**
 * Fetch untagged photos for the editing queue.
 * Returns array of photo objects.
 */
export const fetchNextUntaggedPhoto = createAsyncThunk(
    'serverPhotos/fetchNextUntaggedPhoto',
    async ({perPage = 2} = {}, {getState, rejectWithValue}) => {
        try {
            const token = getState().auth.token;
            const response = await api.get('/api/v3/user/photos', {
                token,
                params: {tagged: false, per_page: perPage}
            });

            const photos = response.data?.photos;
            if (!photos || photos.length === 0) {
                return rejectWithValue('No untagged photos found');
            }

            return photos;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || 'Network Error'
            );
        }
    }
);

/**
 * Fetch untagged photos and load them into the editing queue.
 * Composes fetchNextUntaggedPhoto + loadPhotoForEditing to avoid
 * repeating this pattern in every UI component.
 */
export const fetchAndLoadUntagged = createAsyncThunk(
    'serverPhotos/fetchAndLoadUntagged',
    async ({perPage = 5} = {}, {dispatch, getState}) => {
        // The editing queue is shared. If the session that asked for these
        // photos has ended by the time they arrive (queue finished, user now
        // tagging something else), loading them would hijack that screen.
        const sessionId = selectEditingSessionId(getState());
        const result = await dispatch(fetchNextUntaggedPhoto({perPage}));
        if (
            result.meta?.requestStatus === 'fulfilled' &&
            selectEditingSessionId(getState()) === sessionId
        ) {
            dispatch(loadPhotoForEditing({photos: result.payload}));
        }
        return result;
    }
);

/**
 * Fetch ALL untagged photo metadata across all pages.
 * Photo metadata is lightweight (~300 bytes each) so loading everything
 * upfront enables smooth swiping through the full queue.
 * Uses per_page=50 and paginates through all pages via Promise.all.
 */
export const fetchAllUntaggedPhotos = createAsyncThunk(
    'serverPhotos/fetchAllUntaggedPhotos',
    async (_, {getState, dispatch, rejectWithValue}) => {
        try {
            const token = getState().auth.token;
            const sessionId = selectEditingSessionId(getState());

            // Fetch first page to get pagination info
            const firstPage = await api.get('/api/v3/user/photos', {
                token,
                params: {tagged: false, per_page: 50, page: 1}
            });

            const firstPhotos = firstPage.data?.photos ?? [];
            const pagination = firstPage.data?.pagination;

            if (firstPhotos.length === 0) {
                return rejectWithValue('No untagged photos found');
            }

            let allPhotos = [...firstPhotos];

            // Fetch remaining pages in parallel
            if (pagination?.last_page > 1) {
                const pagePromises = [];
                for (let page = 2; page <= pagination.last_page; page++) {
                    pagePromises.push(
                        api.get('/api/v3/user/photos', {
                            token,
                            params: {tagged: false, per_page: 50, page}
                        }).then(res => res.data?.photos ?? [])
                            .catch(() => [])
                    );
                }
                const pageResults = await Promise.all(pagePromises);
                for (const photos of pageResults) {
                    allPhotos = allPhotos.concat(photos);
                }
            }

            // Load all into the editing queue — unless that session has ended
            // while the pages were loading (see fetchAndLoadUntagged).
            if (selectEditingSessionId(getState()) === sessionId) {
                dispatch(loadPhotoForEditing({photos: allPhotos}));
            }
            return {total: allPhotos.length};
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || 'Network Error'
            );
        }
    }
);

/**
 * Replace ALL tags on a photo using PUT /api/v3/tags (full replace, not merge).
 * The backend deletes existing tags, resets XP, then adds the new set atomically.
 * Send the COMPLETE set of tags — not just changes.
 */
export const editTagsOnPhoto = createAsyncThunk(
    'serverPhotos/editTagsOnPhoto',
    async ({photoId, tags}, {getState, rejectWithValue}) => {
        try {
            const token = getState().auth.token;
            const response = await api.put('/api/v3/tags', {
                token,
                data: {
                    photo_id: photoId,
                    tags
                }
            });

            return {photoId, photoTags: response.data.photoTags};
        } catch (error) {
            return rejectWithValue(classifyError(error, 'edit_tags_v3'));
        }
    }
);

/**
 * Save edited tags without making the user wait. The tagger advances as soon
 * as this is dispatched; the request outlives the screen that started it.
 *
 * PUT /api/v3/tags replaces a photo's whole tag set, so order matters:
 *  - One request per photo at a time. A newer edit made while one is in
 *    flight waits, then goes out with the latest tags (older ones are never
 *    sent after newer ones). Different photos save concurrently.
 *  - A failed edit stays in `tagSaves` until it succeeds or is discarded.
 *    Retry always sends the latest tags for that photo, so it can never
 *    resurrect an edit that a later save replaced.
 *
 * `t` is the caller's translate function.
 */
export const saveTagsInBackground = ({photoId, tags, t}) => dispatch => {
    dispatch(tagSaveQueued({photoId, tags}));
    return dispatch(sendQueuedTagSave({photoId, t}));
};

const sendQueuedTagSave = ({photoId, t}) => async (dispatch, getState) => {
    const queued = () => getState().serverPhotos.tagSaves?.[photoId];

    // Already sending for this photo: that loop picks up the newer tags.
    if (!queued() || queued().sending) {
        return;
    }

    let failed = false;
    for (;;) {
        const {tags, version} = queued();
        dispatch(tagSaveSending({photoId}));
        const result = await dispatch(editTagsOnPhoto({photoId, tags}));

        const latest = queued();
        if (!latest) {
            // Discarded, or the slice was reset by logout.
            return;
        }
        if (latest.version !== version) {
            // A newer edit arrived meanwhile; this result is superseded.
            continue;
        }
        if (result.meta?.requestStatus === 'fulfilled') {
            dispatch(tagSaveSucceeded({photoId}));
            break;
        }
        if (result.payload?.errorType === 'unauthorized') {
            // The global 401 handler logs out, which resets this slice.
            dispatch(tagSaveStopped({photoId}));
            return;
        }
        dispatch(tagSaveFailed({photoId}));
        failed = true;
        break;
    }

    if (failed) {
        dispatch(showFailedTagSavesAlert({t}));
        return;
    }

    // Resync from the server once nothing is in flight — the optimistic
    // decrement only covers photos known to be untagged.
    const anySending = Object.values(getState().serverPhotos.tagSaves).some(
        save => save.sending
    );
    if (!anySending) {
        dispatch(fetchUntaggedCount());
    }
};

const failedPhotoIds = state =>
    Object.entries(state.serverPhotos.tagSaves ?? {})
        .filter(([, save]) => save.failed)
        .map(([photoId]) => Number(photoId));

/**
 * One alert for all failed saves. Its buttons act on whatever has failed at
 * the moment they are pressed, and it cannot be dismissed any other way — so
 * an edit is only ever lost by an explicit Discard.
 */
const showFailedTagSavesAlert = ({t}) => (dispatch, getState) => {
    const state = getState();
    if (state.serverPhotos.tagSaveAlertVisible || failedPhotoIds(state).length === 0) {
        return;
    }
    dispatch(tagSaveAlertShown());
    Alert.alert(
        t('Error!'),
        t('Failed to update tags. Please try again.'),
        [
            {
                text: t('Discard'),
                style: 'destructive',
                onPress: () => {
                    dispatch(tagSaveAlertClosed());
                    dispatch(failedTagSavesDiscarded());
                }
            },
            {
                text: t('Retry'),
                onPress: () => {
                    dispatch(tagSaveAlertClosed());
                    failedPhotoIds(getState()).forEach(photoId => {
                        dispatch(tagSaveRetried({photoId}));
                        dispatch(sendQueuedTagSave({photoId, t}));
                    });
                }
            }
        ],
        {cancelable: false}
    );
};

const serverPhotosSlice = createSlice({
    name: 'serverPhotos',
    initialState,
    reducers: {
        tagSaveQueued(state, action) {
            const {photoId, tags} = action.payload;
            const previous = state.tagSaves[photoId];
            state.tagSaves[photoId] = {
                tags,
                version: (previous?.version ?? 0) + 1,
                sending: previous?.sending ?? false,
                failed: false
            };
        },
        tagSaveSending(state, action) {
            const save = state.tagSaves[action.payload.photoId];
            if (save) {
                save.sending = true;
                save.failed = false;
            }
        },
        tagSaveSucceeded(state, action) {
            delete state.tagSaves[action.payload.photoId];
        },
        tagSaveFailed(state, action) {
            const save = state.tagSaves[action.payload.photoId];
            if (save) {
                save.sending = false;
                save.failed = true;
            }
        },
        tagSaveStopped(state, action) {
            const save = state.tagSaves[action.payload.photoId];
            if (save) {
                save.sending = false;
            }
        },
        tagSaveRetried(state, action) {
            const save = state.tagSaves[action.payload.photoId];
            if (save) {
                save.failed = false;
            }
        },
        failedTagSavesDiscarded(state) {
            for (const photoId of Object.keys(state.tagSaves)) {
                if (state.tagSaves[photoId].failed) {
                    delete state.tagSaves[photoId];
                }
            }
        },
        tagSaveAlertShown(state) {
            state.tagSaveAlertVisible = true;
        },
        tagSaveAlertClosed(state) {
            state.tagSaveAlertVisible = false;
        }
    },
    extraReducers: builder => {
        builder
            .addCase(fetchUntaggedCount.fulfilled, (state, action) => {
                state.untaggedCount = action.payload.count;
                state.untaggedPreviews = action.payload.previews;
            })
            .addCase(editTagsOnPhoto.fulfilled, (state, action) => {
                // Optimistically drop the count only for a photo known to be
                // untagged. Editing an already-tagged photo (My Uploads) must
                // not change it; the save thunk resyncs from the server after.
                const taggedId = action.payload.photoId;
                const wasUntagged = state.untaggedPreviews.some(p => p.id === taggedId);
                if (wasUntagged && state.untaggedCount > 0) {
                    state.untaggedCount--;
                }
                state.untaggedPreviews = state.untaggedPreviews.filter(
                    p => p.id !== taggedId
                );
            })
            .addCase(logout, () => initialState)
            // addMatcher must come after all addCase calls (RTK requirement)
            .addMatcher(
                action => action.type === 'uploads/deleteUploadPhoto/fulfilled',
                (state, action) => {
                    const deletedId = action.payload;
                    if (state.untaggedCount > 0) {
                        state.untaggedCount--;
                    }
                    state.untaggedPreviews = state.untaggedPreviews.filter(
                        p => p.id !== deletedId
                    );
                }
            );
    }
});

const {
    tagSaveQueued,
    tagSaveSending,
    tagSaveSucceeded,
    tagSaveFailed,
    tagSaveStopped,
    tagSaveRetried,
    failedTagSavesDiscarded,
    tagSaveAlertShown,
    tagSaveAlertClosed
} = serverPhotosSlice.actions;

export default serverPhotosSlice.reducer;
