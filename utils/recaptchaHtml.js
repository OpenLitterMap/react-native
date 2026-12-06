/**
 * Build the HTML page that renders a reCAPTCHA v2 checkbox inside a WebView.
 *
 * The page posts JSON messages back to React Native:
 *   {type: 'load'}               widget rendered
 *   {type: 'verify', token}      user passed; token goes in `g-recaptcha-response`
 *   {type: 'expire'}             token expired before submit
 *   {type: 'error'}              Google script / widget failed
 */

// i18n codes that reCAPTCHA doesn't know; anything unmapped is passed through.
const HL_OVERRIDES = {ie: 'en'};

const toHl = language => {
    const code = String(language || 'en').split('-')[0].toLowerCase();
    return HL_OVERRIDES[code] || code;
};

export const buildRecaptchaHtml = ({siteKey, language}) => {
    const hl = encodeURIComponent(toHl(language));
    // Escape '<' so a key can never close the <script> tag.
    const key = JSON.stringify(String(siteKey)).replace(/</g, '\\u003c');

    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html, body { margin: 0; padding: 0; background: transparent; }
  body { display: flex; align-items: center; justify-content: center; min-height: 100vh; }
</style>
<script>
  function send(type, token) {
    window.ReactNativeWebView.postMessage(JSON.stringify({type: type, token: token}));
  }
  function onRecaptchaLoad() {
    try {
      grecaptcha.render('captcha', {
        sitekey: ${key},
        callback: function (token) { send('verify', token); },
        'expired-callback': function () { send('expire'); },
        'error-callback': function () { send('error'); }
      });
      send('load');
    } catch (e) {
      send('error');
    }
  }
</script>
<script src="https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit&hl=${hl}" async defer onerror="send('error')"></script>
</head>
<body><div id="captcha"></div></body>
</html>`;
};

export const parseRecaptchaMessage = raw => {
    try {
        const msg = JSON.parse(raw);
        if (!msg || typeof msg.type !== 'string') {
            return null;
        }
        if (msg.type === 'verify') {
            return typeof msg.token === 'string' && msg.token !== ''
                ? {type: 'verify', token: msg.token}
                : {type: 'error'};
        }
        if (['load', 'expire', 'error'].includes(msg.type)) {
            return {type: msg.type};
        }
        return null;
    } catch {
        return null;
    }
};
