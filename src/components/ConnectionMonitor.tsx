import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
type Props = {
    onOpenPoints: () => void;
};

export function ConnectionMonitor({ onOpenPoints }: Props) {
    const { isConnected, isInternetReachable } = useNetInfo();
    const [stableOnline, setStableOnline] = useState(false);
    const wasOfflineRef = useRef(false);
    const alertVisibleRef = useRef(false);

    const confirmedOnline = isConnected === true && isInternetReachable === true;
    const confirmedOffline = isConnected === false || isInternetReachable === false;

    useEffect(() => {
        setStableOnline(false);

        if (!confirmedOnline) {
            if (confirmedOffline) wasOfflineRef.current = true;
            return;
        }

        const timer = setTimeout(() => setStableOnline(true), 2500);
        return () => clearTimeout(timer);
    }, [confirmedOnline, confirmedOffline]);

    useEffect(() => {
        if (!stableOnline || !wasOfflineRef.current || alertVisibleRef.current) return;

        wasOfflineRef.current = false;
        alertVisibleRef.current = true;

        Alert.alert(
            'Internet restabelecida',
            'A conexão voltou. Deseja ir para a tela de apontamentos?',
            [
                {
                    text: 'Agora não',
                    style: 'cancel',
                    onPress: () => { alertVisibleRef.current = false; },
                },
                {
                    text: 'Ir para apontamentos',
                    onPress: () => {
                        alertVisibleRef.current = false;
                        onOpenPoints();
                    },
                },
            ],
            { cancelable: false },
        );
    }, [stableOnline, onOpenPoints]);

    return null;
}
