import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View
} from 'react-native';
import {WebView} from 'react-native-webview';
import {useTranslation} from 'react-i18next';
import {Colors} from '../../components';
import {RECAPTCHA_BASE_URL, RECAPTCHA_SITE_KEY} from '../../../utils/config';
import {
    buildRecaptchaHtml,
    parseRecaptchaMessage
} from '../../../utils/recaptchaHtml';

// If Google's script hasn't rendered the widget by then, treat it as a failure
// (offline, blocked) so the user isn't left staring at a spinner.
const LOAD_TIMEOUT_MS = 15000;

/**
 * Full-screen reCAPTCHA v2 checkbox, shown when the user taps Create Account.
 * Mounted only at submit time so the token is fresh (tokens expire in ~2 min).
 *
 * The WebView's origin is RECAPTCHA_BASE_URL so Google reports that hostname,
 * which the backend checks against SIGNUP_CAPTCHA_HOSTNAMES.
 */
const RecaptchaModal = ({visible, onVerify, onCancel, onError}) => {
    const {t, i18n} = useTranslation();
    const [loaded, setLoaded] = useState(false);
    const doneRef = useRef(false);
    const loadedRef = useRef(false);

    const html = useMemo(
        () =>
            buildRecaptchaHtml({
                siteKey: RECAPTCHA_SITE_KEY,
                language: i18n.language
            }),
        [i18n.language]
    );

    useEffect(() => {
        if (!visible) {
            return undefined;
        }
        doneRef.current = false;
        loadedRef.current = false;
        setLoaded(false);
        const timer = setTimeout(() => {
            if (!loadedRef.current && !doneRef.current) {
                doneRef.current = true;
                onError();
            }
        }, LOAD_TIMEOUT_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const finish = fn => {
        if (doneRef.current) {
            return;
        }
        doneRef.current = true;
        fn();
    };

    const handleMessage = event => {
        const msg = parseRecaptchaMessage(event.nativeEvent.data);
        if (!msg) {
            return;
        }
        if (msg.type === 'load') {
            loadedRef.current = true;
            setLoaded(true);
        } else if (msg.type === 'verify') {
            finish(() => onVerify(msg.token));
        } else if (msg.type === 'error') {
            finish(onError);
        }
        // 'expire': the widget resets itself; the user just ticks again.
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onCancel}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Text style={styles.title}>
                        {t('Please confirm you are not a robot')}
                    </Text>

                    <View style={styles.webviewWrap}>
                        {visible && (
                            <WebView
                                originWhitelist={['*']}
                                source={{html, baseUrl: RECAPTCHA_BASE_URL}}
                                onMessage={handleMessage}
                                onError={() => finish(onError)}
                                javaScriptEnabled
                                domStorageEnabled
                                style={styles.webview}
                                containerStyle={styles.webview}
                                scrollEnabled={false}
                            />
                        )}
                        {!loaded && (
                            <View style={styles.loader} pointerEvents="none">
                                <ActivityIndicator color={Colors.accent} />
                            </View>
                        )}
                    </View>

                    <Pressable
                        onPress={() => finish(onCancel)}
                        style={({pressed}) => [
                            styles.cancel,
                            pressed && styles.cancelPressed
                        ]}>
                        <Text style={styles.cancelText}>{t('Cancel')}</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        paddingHorizontal: 12
    },
    card: {
        backgroundColor: Colors.white,
        borderRadius: 16,
        paddingTop: 20,
        paddingBottom: 8,
        overflow: 'hidden'
    },
    title: {
        textAlign: 'center',
        fontSize: 16,
        fontFamily: 'Poppins-SemiBold',
        color: '#222',
        paddingHorizontal: 16
    },
    // Tall enough for Google's image challenge, which opens over the checkbox.
    webviewWrap: {
        height: 560,
        marginTop: 8
    },
    webview: {
        flex: 1,
        backgroundColor: 'transparent'
    },
    loader: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center'
    },
    cancel: {
        alignItems: 'center',
        paddingVertical: 12
    },
    cancelPressed: {
        opacity: 0.6
    },
    cancelText: {
        fontSize: 15,
        fontFamily: 'Poppins-Medium',
        color: '#555'
    }
});

export default RecaptchaModal;
