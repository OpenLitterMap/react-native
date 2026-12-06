import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import {useTranslation} from 'react-i18next';
import {Colors} from '../../components';
import {RECAPTCHA_BASE_URL, RECAPTCHA_SITE_KEY} from '../../../utils/config';
import {
    buildRecaptchaHtml,
    parseRecaptchaMessage
} from '../../../utils/recaptchaHtml';
import {captchaWebviewHeight} from '../../../utils/signupCaptcha';

// If Google's script hasn't rendered the widget by then, treat it as a failure
// (offline, blocked) so the user isn't left staring at a spinner. This covers
// the initial load only — once the widget is up, the user gets as long as they
// need to solve a challenge, and Retry covers a widget that stalls later.
const LOAD_TIMEOUT_MS = 15000;

// Vertical space that isn't the WebView, title or buttons: gap above and below
// the card (2 × 12), card padding (20 + 8) and the WebView's top margin (8).
const BACKDROP_GAP = 12;
const CARD_CHROME = 2 * BACKDROP_GAP + 20 + 8 + 8;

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
    // Bumped by Retry: remounts the WebView and re-arms the load timeout.
    const [attempt, setAttempt] = useState(0);
    // Measured, so translated text and larger font sizes are accounted for.
    const [titleHeight, setTitleHeight] = useState(0);
    const [footerHeight, setFooterHeight] = useState(0);
    const {height: windowHeight} = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const webviewHeight = captchaWebviewHeight({
        windowHeight,
        reservedHeight:
            insets.top + insets.bottom + CARD_CHROME + titleHeight + footerHeight
    });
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
    }, [visible, attempt]);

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
            {/* Scrolls only when the window is too short for the card, so
                Retry and Cancel stay reachable at any size. */}
            <ScrollView
                style={styles.backdrop}
                bounces={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                    styles.backdropContent,
                    {
                        paddingTop: insets.top + BACKDROP_GAP,
                        paddingBottom: insets.bottom + BACKDROP_GAP
                    }
                ]}>
                <View style={styles.card}>
                    <Text
                        style={styles.title}
                        onLayout={e =>
                            setTitleHeight(e.nativeEvent.layout.height)
                        }>
                        {t('Please confirm you are not a robot')}
                    </Text>

                    <View style={[styles.webviewWrap, {height: webviewHeight}]}>
                        {visible && (
                            <WebView
                                key={attempt}
                                nestedScrollEnabled
                                originWhitelist={['*']}
                                source={{html, baseUrl: RECAPTCHA_BASE_URL}}
                                onMessage={handleMessage}
                                onError={() => finish(onError)}
                                javaScriptEnabled
                                domStorageEnabled
                                style={styles.webview}
                                containerStyle={styles.webview}
                            />
                        )}
                        {!loaded && (
                            <View style={styles.loader} pointerEvents="none">
                                <ActivityIndicator color={Colors.accent} />
                            </View>
                        )}
                    </View>

                    <View
                        style={styles.footer}
                        onLayout={e =>
                            setFooterHeight(e.nativeEvent.layout.height)
                        }>
                        <Pressable
                            onPress={() => setAttempt(n => n + 1)}
                            style={({pressed}) => [
                                styles.footerButton,
                                pressed && styles.footerButtonPressed
                            ]}>
                            <Text style={styles.footerText}>{t('Retry')}</Text>
                        </Pressable>
                        <Pressable
                            onPress={() => finish(onCancel)}
                            style={({pressed}) => [
                                styles.footerButton,
                                pressed && styles.footerButtonPressed
                            ]}>
                            <Text style={styles.footerText}>{t('Cancel')}</Text>
                        </Pressable>
                    </View>
                </View>
            </ScrollView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)'
    },
    backdropContent: {
        flexGrow: 1,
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
    // Height is set inline: tall enough for Google's image challenge when the
    // window allows, otherwise shrunk to fit (the WebView then scrolls).
    webviewWrap: {
        marginTop: 8
    },
    webview: {
        flex: 1,
        backgroundColor: 'transparent'
    },
    loader: {
        ...StyleSheet.absoluteFill,
        alignItems: 'center',
        justifyContent: 'center'
    },
    footer: {
        flexDirection: 'row'
    },
    footerButton: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 12
    },
    footerButtonPressed: {
        opacity: 0.6
    },
    footerText: {
        fontSize: 15,
        fontFamily: 'Poppins-Medium',
        color: '#555'
    }
});

export default RecaptchaModal;
