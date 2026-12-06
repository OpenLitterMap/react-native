import Config from 'react-native-config';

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

export const RECAPTCHA_BASE_URL =
    Config.RECAPTCHA_BASE_URL || 'https://openlittermap.com';
