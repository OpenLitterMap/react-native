import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

const ONBOARDING_PREFIX = '@olm_onboarding_completed_';
const ONBOARDING_STEP_PREFIX = '@olm_onboarding_step_';

/**
 * Get the storage key scoped to a user ID.
 * Falls back to a global key if no userId is provided (shouldn't happen in practice).
 */
const getKey = (userId) => `${ONBOARDING_PREFIX}${userId || 'global'}`;
const getStepKey = (userId) => `${ONBOARDING_STEP_PREFIX}${userId || 'global'}`;

/**
 * Storage failures must never block navigation (callers await these with no catch),
 * so report them to Sentry as warnings and carry on.
 */
const reportStorageError = (error, action) => {
    Sentry.captureException(error, {
        level: 'warning',
        tags: { section: 'onboarding_storage', action },
        extra: { nativeError: error?.userInfo ?? error?.cause ?? null }
    });
};

/**
 * Check if onboarding has been completed for a specific user.
 * @param {string|number} userId
 * @returns {Promise<boolean>}
 */
export const isOnboardingComplete = async (userId) => {
    try {
        const value = await AsyncStorage.getItem(getKey(userId));
        return value !== null;
    } catch (error) {
        reportStorageError(error, 'isOnboardingComplete');
        return false;
    }
};

/**
 * Mark onboarding as complete for a specific user. Stores ISO timestamp.
 * @param {string|number} userId
 */
export const setOnboardingComplete = async (userId) => {
    try {
        await AsyncStorage.setItem(getKey(userId), new Date().toISOString());
    } catch (error) {
        reportStorageError(error, 'setOnboardingComplete');
    }
};

/**
 * Clear onboarding state for a specific user (for testing / re-onboarding).
 * @param {string|number} userId
 */
export const clearOnboardingState = async (userId) => {
    await AsyncStorage.multiRemove([getKey(userId), getStepKey(userId)]);
};

/**
 * Get the current onboarding step for a user (for resume-from-step).
 * @param {string|number} userId
 * @returns {Promise<string|null>}
 */
export const getOnboardingStep = async (userId) => {
    return AsyncStorage.getItem(getStepKey(userId));
};

/**
 * Save current onboarding step for resume-from-step on force-quit.
 * @param {string|number} userId
 * @param {string} step
 */
export const setOnboardingStep = async (userId, step) => {
    try {
        await AsyncStorage.setItem(getStepKey(userId), step);
    } catch (error) {
        reportStorageError(error, 'setOnboardingStep');
    }
};
