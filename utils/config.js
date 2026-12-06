import Config from 'react-native-config';
import {isSignupCaptchaEnabled} from './signupCaptcha';

export const IS_PRODUCTION = Config.IS_PRODUCTION === 'true';

export const URL = IS_PRODUCTION
    ? Config.PRODUCTION_API_URL
    : Config.LOCAL_API_URL;

export const WEB_URL = IS_PRODUCTION
    ? Config.PRODUCTION_WEB_URL
    : Config.LOCAL_WEB_URL;

/**
 * Signup reCAPTCHA (v2 checkbox). Same public site key as the web signup page.
 * The widget runs in a WebView whose origin is RECAPTCHA_BASE_URL: the backend
 * only accepts tokens whose Google-reported hostname is in its
 * SIGNUP_CAPTCHA_HOSTNAMES list, so this must stay the production web host.
 */
export const RECAPTCHA_SITE_KEY =
    Config.RECAPTCHA_SITE_KEY || '6LeGQjwuAAAAAIcwtl9r3SsfGmyXscFWzMOLklA3';

/**
 * Development override: set SKIP_SIGNUP_CAPTCHA=true to register against a
 * local backend that has SIGNUP_CAPTCHA off, without reaching Google. Ignored
 * in production builds. This can drift from the server's setting — if the
 * backend still enforces captcha, signup fails with its usual 422.
 */
export const SIGNUP_CAPTCHA_ENABLED = isSignupCaptchaEnabled({
    isProduction: IS_PRODUCTION,
    skipFlag: Config.SKIP_SIGNUP_CAPTCHA
});

export const RECAPTCHA_BASE_URL =
    Config.RECAPTCHA_BASE_URL || 'https://openlittermap.com';
