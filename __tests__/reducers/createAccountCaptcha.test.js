/**
 * Signup sends the reCAPTCHA token as `g-recaptcha-response` and maps the
 * backend's captcha errors to retry messages (not the "sign up on the web" text).
 */
jest.mock('@sentry/react-native', () => ({setUser: jest.fn(), captureException: jest.fn()}));
jest.mock('../../utils/apiClient', () => ({__esModule: true, default: {post: jest.fn(), get: jest.fn()}}));
jest.mock('../../reducers/quick_tags_reducer', () => ({fetchQuickTags: () => ({type: 'quickTags/noop'})}));

import api from '../../utils/apiClient';
import {createAccount} from '../../reducers/auth_reducer';

const run = args => createAccount(args)(jest.fn(), () => ({auth: {}}), undefined);
const httpError = (status, data) => Object.assign(new Error('http'), {response: {status, data}});

beforeEach(() => api.post.mockReset());

describe('createAccount captcha', () => {
    it('posts the token as g-recaptcha-response', async () => {
        api.post.mockRejectedValue(httpError(500, {}));
        await run({email: 'a@b.co', password: 'password1', captchaToken: 'tok'});
        expect(api.post).toHaveBeenCalledWith('/api/auth/register', {
            data: {email: 'a@b.co', password: 'password1', 'g-recaptcha-response': 'tok'}
        });
    });

    it('asks to retry when the captcha is rejected', async () => {
        const msg = 'Create your account at https://openlittermap.com/signup, then sign in to the app.';
        api.post.mockRejectedValue(httpError(422, {message: msg, errors: {'g-recaptcha-response': [msg]}}));
        const result = await run({email: 'a@b.co', password: 'password1', captchaToken: 'old'});
        expect(result.payload).toBe('Verification failed. Please try again.');
    });

    it('maps 503 to a try-again-later message', async () => {
        api.post.mockRejectedValue(httpError(503, {message: 'x', errors: {general: ['x']}}));
        const result = await run({email: 'a@b.co', password: 'password1', captchaToken: 'tok'});
        expect(result.payload).toBe('We could not verify you right now. Please try again in a moment.');
    });

    it('still surfaces field errors first-class', async () => {
        api.post.mockRejectedValue(httpError(422, {errors: {email: ['The email has already been taken.']}}));
        const result = await run({email: 'a@b.co', password: 'password1', captchaToken: 'tok'});
        expect(result.payload).toBe('The email has already been taken.');
    });
});
