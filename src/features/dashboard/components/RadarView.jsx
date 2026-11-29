import React, { useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, Animated, Easing } from "react-native";
import { useTheme } from "react-native-paper";
import { SHADOWS } from '../../../core/constants/theme';
import UniversalMap from "../../../shared/components/UniversalMap";
import { mapaHtml } from "../../../Web/mapaCode";

export default function RadarView({ ubicacion }) {
    const theme = useTheme();
    const radarWebViewRef = useRef(null);
    const mapSource = useMemo(() => ({ html: mapaHtml }), []);

    // Animación radar (vista de espera)
    const radarAnims = useRef([
        new Animated.Value(0),
        new Animated.Value(0),
        new Animated.Value(0),
        new Animated.Value(0)
    ]).current;
    
    const centerPulse = useRef(new Animated.Value(0)).current;
    const radarLoopsRef = useRef([]);
    const centerPulseLoopRef = useRef(null);

    useEffect(() => {
        // Limpiar animaciones previas
        radarLoopsRef.current.forEach(loop => loop.stop());
        radarLoopsRef.current = [];

        // Crear nuevas animaciones
        const loops = radarAnims.map((anim, idx) =>
            Animated.loop(
                Animated.sequence([
                    Animated.delay(idx * 420),
                    Animated.timing(anim, {
                        toValue: 1,
                        duration: 2000,
                        easing: Easing.out(Easing.quad),
                        useNativeDriver: true
                    }),
                    Animated.timing(anim, {
                        toValue: 0,
                        duration: 0,
                        useNativeDriver: true
                    })
                ])
            )
        );

        loops.forEach((loop) => {
            loop.start();
            radarLoopsRef.current.push(loop);
        });

        // Pulsación central
        const pulse = Animated.loop(
            Animated.sequence([
                Animated.timing(centerPulse, {
                    toValue: 1,
                    duration: 1000,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(centerPulse, {
                    toValue: 0,
                    duration: 1000,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true
                })
            ])
        );
        pulse.start();
        centerPulseLoopRef.current = pulse;

        return () => {
            radarLoopsRef.current.forEach(loop => loop.stop());
            if (centerPulseLoopRef.current) {
                centerPulseLoopRef.current.stop();
            }
        };
    }, []); 

    const radarBg = 'transparent';
    const ringColor = theme.colors.primary;

    // The map only centers on the passenger: no vehicles are drawn here so the
    // waiting view never suggests drivers that do not exist.
    const handleRadarMapLoad = () => {
        if (!radarWebViewRef.current || !ubicacion) return;

        radarWebViewRef.current.injectJavaScript(`
            if (typeof map !== 'undefined') {
                map.setView([${ubicacion.latitude}, ${ubicacion.longitude}], 18);
                map.setZoom(14, { animate: true, duration: 1.2 });
            }
            setTimeout(function() {
                if (typeof placeUserMarker === 'function') {
                    placeUserMarker(${ubicacion.latitude}, ${ubicacion.longitude}, null, false);
                }
            }, 50);
            true;
        `);
    };

    return (
        <View style={styles.radarContainer}>
            <View style={styles.radarMapBackground}>
                <UniversalMap
                    ref={radarWebViewRef}
                    source={mapSource}
                    scrollEnabled={false}
                    onLoadEnd={handleRadarMapLoad}
                />
            </View>

            {radarAnims.map((anim, idx) => (
                <Animated.View
                    key={idx}
                    style={[
                        styles.radarRing,
                        {
                            borderColor: ringColor,
                            backgroundColor: 'transparent',
                            opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0] }),
                            transform: [{
                                scale: anim.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0.35 + idx * 0.12, 2.1 + idx * 0.22]
                                })
                            }]
                        }
                    ]}
                />
            ))}

            <View style={[styles.radarCenter, { borderColor: ringColor }]}>
                <Animated.View
                    style={[
                        styles.radarCenterInner,
                        {
                            backgroundColor: ringColor,
                            opacity: centerPulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
                            transform: [{
                                scale: centerPulse.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0.9, 1.08]
                                })
                            }]
                        }
                    ]}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    radarContainer: {
        width: 220,
        height: 220,
        borderRadius: 110,
        justifyContent: 'center',
        alignItems: 'center',
        marginVertical: 10,
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 3,
        borderColor: '#14498525',
        shadowColor: '#144985',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 6,
    },
    radarMapBackground: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        borderRadius: 110,
        overflow: 'hidden'
    },
    radarRing: {
        position: 'absolute',
        width: 170,
        height: 170,
        borderRadius: 85,
        borderWidth: 1.5,
    },
    radarCenter: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(20, 73, 133, 0.1)',
        zIndex: 10,
        borderColor: '#144985',
        shadowColor: '#144985',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
        elevation: 3,
    },
    radarCenterInner: {
        width: 28,
        height: 28,
        borderRadius: 14,
        shadowColor: '#144985',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.3,
        shadowRadius: 2,
        elevation: 2,
    }
});
