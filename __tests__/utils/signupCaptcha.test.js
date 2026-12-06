import {
    CAPTCHA_MAX_HEIGHT,
    CAPTCHA_MIN_HEIGHT,
    captchaWebviewHeight,
    isSignupCaptchaEnabled
} from '../../utils/signupCaptcha';

describe('isSignupCaptchaEnabled', () => {
    it('is on by default', () => {
        expect(isSignupCaptchaEnabled({isProduction: false, skipFlag: undefined})).toBe(true);
    });

    it('can be skipped in a non-production build', () => {
        expect(isSignupCaptchaEnabled({isProduction: false, skipFlag: 'true'})).toBe(false);
    });

    it('can never be skipped in production', () => {
        expect(isSignupCaptchaEnabled({isProduction: true, skipFlag: 'true'})).toBe(true);
    });

    it('only the exact string "true" skips', () => {
        expect(isSignupCaptchaEnabled({isProduction: false, skipFlag: 'false'})).toBe(true);
        expect(isSignupCaptchaEnabled({isProduction: false, skipFlag: '1'})).toBe(true);
    });
});

describe('captchaWebviewHeight', () => {
    it('uses the full challenge height when the window is tall', () => {
        expect(captchaWebviewHeight({windowHeight: 900, reservedHeight: 150})).toBe(CAPTCHA_MAX_HEIGHT);
    });

    it('shrinks to the space left on a small portrait phone', () => {
        expect(captchaWebviewHeight({windowHeight: 640, reservedHeight: 150})).toBe(490);
    });

    it('never drops below the minimum in a very short window', () => {
        expect(captchaWebviewHeight({windowHeight: 200, reservedHeight: 150})).toBe(CAPTCHA_MIN_HEIGHT);
    });
});
