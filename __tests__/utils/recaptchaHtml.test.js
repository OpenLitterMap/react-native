import {buildRecaptchaHtml, parseRecaptchaMessage} from '../../utils/recaptchaHtml';

describe('buildRecaptchaHtml', () => {
    it('embeds the site key and language', () => {
        const html = buildRecaptchaHtml({siteKey: 'KEY123', language: 'de'});
        expect(html).toContain('sitekey: "KEY123"');
        expect(html).toContain('hl=de');
        expect(html).toContain('render=explicit');
    });

    it('maps Irish (ie) to English for Google', () => {
        expect(buildRecaptchaHtml({siteKey: 'k', language: 'ie'})).toContain('hl=en');
    });

    it('escapes the site key safely', () => {
        const html = buildRecaptchaHtml({siteKey: '"</script>', language: 'en'});
        expect(html).toContain('sitekey: "\\"\\u003c/script>"');
        expect(html.match(/<\/script>/g)).toHaveLength(2);
    });
});

describe('parseRecaptchaMessage', () => {
    it('parses verify with a token', () => {
        expect(parseRecaptchaMessage('{"type":"verify","token":"abc"}')).toEqual({type: 'verify', token: 'abc'});
    });
    it('treats verify without a token as an error', () => {
        expect(parseRecaptchaMessage('{"type":"verify"}')).toEqual({type: 'error'});
    });
    it('passes through load/expire/error', () => {
        expect(parseRecaptchaMessage('{"type":"load"}')).toEqual({type: 'load'});
        expect(parseRecaptchaMessage('{"type":"expire"}')).toEqual({type: 'expire'});
        expect(parseRecaptchaMessage('{"type":"error"}')).toEqual({type: 'error'});
    });
    it('ignores junk', () => {
        expect(parseRecaptchaMessage('nope')).toBeNull();
        expect(parseRecaptchaMessage('{"type":"other"}')).toBeNull();
        expect(parseRecaptchaMessage('null')).toBeNull();
    });
});
