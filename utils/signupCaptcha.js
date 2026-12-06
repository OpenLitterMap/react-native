/**
 * Pure helpers for the signup reCAPTCHA modal.
 */

// Google's image challenge needs about this much; smaller windows scroll.
export const CAPTCHA_MAX_HEIGHT = 560;
export const CAPTCHA_MIN_HEIGHT = 120;

/**
 * Development override. Lets a developer register against a local backend that
 * has SIGNUP_CAPTCHA disabled without reaching Google. Production builds always
 * show the captcha; the backend enforces its own setting regardless.
 */
export const isSignupCaptchaEnabled = ({isProduction, skipFlag}) =>
    isProduction || skipFlag !== 'true';

/**
 * Height for the captcha WebView so the whole card (title, WebView, buttons)
 * fits the window. `reservedHeight` is everything on screen that isn't the
 * WebView: measured title + buttons, card padding, safe-area insets, margins.
 */
export const captchaWebviewHeight = ({windowHeight, reservedHeight}) =>
    Math.max(
        CAPTCHA_MIN_HEIGHT,
        Math.min(CAPTCHA_MAX_HEIGHT, Math.floor(windowHeight - reservedHeight))
    );
